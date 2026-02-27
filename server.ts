import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import crypto from "crypto";

import express, { Request, Response, NextFunction } from "express";
import { createServer as createViteServer } from "vite";
import { WebSocketServer, WebSocket } from "ws";
import http from "http";
import mongoose, { Schema, model, Document, Types } from "mongoose";
import path from "path";
import { fileURLToPath } from "url";
import { addHours } from "date-fns";
import {
  sendWhatsAppMessage,
  buildWelcomeMessage,
  buildCheckinMessage,
  buildReminderMessage,
  parsePatientReply,
  toE164,
} from "./src/lib/whatsapp.js";
// Gemini/dischargeExtractor removed — no AI dependency

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

// ════════════════════════════════════════════════════════════════════════════
//  MONGOOSE SCHEMAS
// ════════════════════════════════════════════════════════════════════════════

// ── User (hospital staff) ────────────────────────────────────────────────────
interface IUser extends Document {
  name: string; email: string; password: string;
  role: string; hospital: string; created_at: Date;
}
const UserSchema = new Schema<IUser>({
  name:       { type: String, required: true, trim: true },
  email:      { type: String, required: true, unique: true, lowercase: true, trim: true },
  password:   { type: String, required: true },
  role:       { type: String, required: true, default: "Senior Doctor" },
  hospital:   { type: String, required: true, default: "Kshema General Hospital" },
  created_at: { type: Date, default: Date.now },
});
const User = model<IUser>("User", UserSchema);

// ── Session ───────────────────────────────────────────────────────────────────
interface ISession extends Document {
  token: string; user_id: Types.ObjectId; expires_at: Date;
}
const SessionSchema = new Schema<ISession>({
  token:      { type: String, required: true, unique: true },
  user_id:    { type: Schema.Types.ObjectId, ref: "User", required: true },
  expires_at: { type: Date, required: true },
});
const Session = model<ISession>("Session", SessionSchema);

// ── CheckIn ───────────────────────────────────────────────────────────────────
// One update from a patient via WhatsApp / Phone Call / IVR
interface ICheckin extends Document {
  patient_id:       Types.ObjectId;
  message:          string;
  source:           "WhatsApp" | "Call" | "IVR" | "Manual";
  language:         string;
  analysis: {
    summary: string; symptoms: string[];
    risk_score: number; recommendation: string;
  };
  vitals?: {
    pain_level?: number; temperature?: number;
    bp_systolic?: number; bp_diastolic?: number;
    blood_sugar?: number; oxygen_sats?: number;
  };
  medication_taken: boolean;
  wound_condition:  string;
  mood?:            string;
  created_at:       Date;
}
const CheckinSchema = new Schema<ICheckin>({
  patient_id:  { type: Schema.Types.ObjectId, ref: "Patient", required: true, index: true },
  message:     { type: String, required: true },
  source:      { type: String, enum: ["WhatsApp","Call","IVR","Manual"], default: "WhatsApp" },
  language:    { type: String, default: "en" },
  analysis: {
    summary:        { type: String, default: "" },
    symptoms:       [String],
    risk_score:     { type: Number, default: 1, min: 1, max: 10 },
    recommendation: { type: String, default: "" },
  },
  vitals: {
    pain_level: Number, temperature: Number,
    bp_systolic: Number, bp_diastolic: Number,
    blood_sugar: Number, oxygen_sats: Number,
  },
  medication_taken: { type: Boolean, default: false },
  wound_condition:  { type: String, enum: ["Clean","Redness","Swelling","Discharge","Unknown"], default: "Unknown" },
  mood:             { type: String, enum: ["Good","Fair","Poor"] },
  created_at:       { type: Date, default: Date.now, index: true },
});
const Checkin = model<ICheckin>("Checkin", CheckinSchema);

// ── WhatsApp Session (tracks bot conversation state per patient phone) ────────
interface IWASession extends Document {
  phone:      string;
  patient_id: Types.ObjectId;
  step:       string;   // current bot step: "greeting" | "pain" | "medication" | "wound" | "mood" | "done"
  data:       Record<string, any>;
  expires_at: Date;
}
const WASessionSchema = new Schema<IWASession>({
  phone:      { type: String, required: true, unique: true },
  patient_id: { type: Schema.Types.ObjectId, ref: "Patient", required: true },
  step:       { type: String, default: "greeting" },
  data:       { type: Schema.Types.Mixed, default: {} },
  expires_at: { type: Date, default: () => addHours(new Date(), 24) },
});
const WASession = model<IWASession>("WASession", WASessionSchema);

// DischargeSchedule model removed — no longer used

// ── Reminder — one scheduled WhatsApp message (tablet dose / activity) ────────
interface IReminder extends Document {
  patient_id:   Types.ObjectId;
  type:         "tablet" | "activity" | "checkin" | "surgery_question";
  label:        string;     // e.g. "Amoxicillin 500mg" or "Walk 10 minutes"
  scheduled_at: Date;       // exact datetime to send
  sent:         boolean;
  sent_at?:     Date;
  wa_message_id?: string;
  response?:    "yes" | "no" | "no_response";
  responded_at?: Date;
  // For batched surgery questions
  questions?:   { question: string; key: string }[];
  answers?:     Record<string, boolean>;
}
const ReminderSchema = new Schema<IReminder>({
  patient_id:   { type: Schema.Types.ObjectId, ref: "Patient", required: true, index: true },
  type:         { type: String, enum: ["tablet","activity","checkin","surgery_question"], required: true },
  label:        { type: String, required: true },
  scheduled_at: { type: Date, required: true, index: true },
  sent:         { type: Boolean, default: false },
  sent_at:      Date,
  wa_message_id: String,
  response:     { type: String, enum: ["yes","no","no_response"] },
  responded_at: Date,
  questions:    [{ question: String, key: String }],
  answers:      { type: Schema.Types.Mixed, default: {} },
});
const Reminder = model<IReminder>("Reminder", ReminderSchema);

// ── Patient (full profile + live recovery tracking) ───────────────────────────
interface IPatient extends Document {
  // Demographics
  name: string; age: number; gender: string; phone: string;
  emergency_contact?: { name: string; phone: string; relation: string };
  address?: string; preferred_language: string;
  // Clinical
  surgery_type: string; disease: string; discharge_date: Date;
  doctor_assigned: string; hospital: string; ward?: string;
  blood_group?: string; allergies?: string[]; prescription_notes?: string;
  // Monitoring config
  monitoring_frequency: string; age_tier: string; channel: string;
  checkin_times: string[];   // e.g. ["09:00", "21:00"] for twice daily
  tablet_times: string[];
  activity_times: string[];
  surgery_question_time: string;   // e.g. "09:00" — when to ask daily surgery questions
  surgery_questions: { question: string; key: string }[];  // from SURGERY_CATALOGUE
  // Recovery state (live)
  status: string; risk_level: string; recovery_score: number;
  score_history: { score: number; recorded_at: Date }[];
  // Check-in tracking
  last_checkin_at?: Date; next_checkin_at?: Date;
  total_checkins: number; missed_checkins: number;
  medication_adherence_pct: number;
  // Meta
  registered_by?: Types.ObjectId;
  created_at: Date; updated_at: Date;
}
const PatientSchema = new Schema<IPatient>(
  {
    name:               { type: String, required: true, trim: true },
    age:                { type: Number, required: true },
    gender:             { type: String, enum: ["Male","Female","Other"], default: "Male" },
    phone:              { type: String, required: true, trim: true },
    emergency_contact:  { name: String, phone: String, relation: String },
    address:            String,
    preferred_language: { type: String, enum: ["en","te","hi"], default: "en" },
    surgery_type:       { type: String, required: true },
    disease:            { type: String, required: true },
    discharge_date:     { type: Date, default: Date.now },
    doctor_assigned:    { type: String, required: true },
    hospital:           { type: String, default: "Kshema General Hospital" },
    ward:               String,
    blood_group:        String,
    allergies:          [String],
    prescription_notes: String,
    monitoring_frequency: { type: String, enum: ["Every 6 Hours","Twice Daily","Daily","Weekly"], default: "Daily" },
    // ── Custom scheduled times (HH:MM 24h) for check-ins and reminders ───────
    checkin_times:          { type: [String], default: ["09:00"] },
    tablet_times:           { type: [String], default: ["08:00","14:00","20:00"] },
    activity_times:         { type: [String], default: ["07:00","17:00"] },
    surgery_question_time:  { type: String, default: "09:00" },
    surgery_questions:      { type: [{ question: String, key: String }], default: [] },
    age_tier:   { type: String, enum: ["18-50","51-64","65-74","75+"], default: "18-50" },
    channel:    { type: String, enum: ["WhatsApp","Voice Note","IVR Call"], default: "WhatsApp" },
    status:     { type: String, enum: ["Stable","Monitor","Critical","Discharged"], default: "Stable" },
    risk_level: { type: String, enum: ["Low","Medium","High"], default: "Low" },
    recovery_score: { type: Number, default: 70, min: 0, max: 100 },
    score_history:  [{ score: Number, recorded_at: { type: Date, default: Date.now } }],
    last_checkin_at:  Date,
    next_checkin_at:  Date,
    total_checkins:   { type: Number, default: 0 },
    missed_checkins:  { type: Number, default: 0 },
    medication_adherence_pct: { type: Number, default: 100 },
    registered_by: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);
const Patient = model<IPatient>("Patient", PatientSchema);

// ════════════════════════════════════════════════════════════════════════════
//  REMINDER HELPERS
// ════════════════════════════════════════════════════════════════════════════

// ── Schedule simple morning/evening tablet reminders (no Gemini needed) ────────
async function scheduleTabletReminders(
  patientId: Types.ObjectId,
  tabletNames: string[],   // e.g. ["Amoxicillin 500mg", "Paracetamol 650mg"]
  tabletTimes: string[],   // e.g. ["08:00", "20:00"]
  dischargeDate: Date,
  daysAhead = 7
) {
  await Reminder.deleteMany({ patient_id: patientId, type: "tablet", sent: false });

  const reminders: any[] = [];
  const now = new Date();
  const labels = tabletNames.length ? tabletNames : ["Prescribed Medicines"];

  for (let day = 0; day < daysAhead; day++) {
    const baseDate = new Date(dischargeDate);
    baseDate.setDate(baseDate.getDate() + day);

    for (const timeStr of tabletTimes) {
      const [hh, mm] = timeStr.split(":").map(Number);
      const scheduledAt = new Date(baseDate);
      scheduledAt.setHours(hh, mm, 0, 0);
      if (scheduledAt > now) {
        // One combined reminder per time slot listing all tablets
        reminders.push({
          patient_id:   patientId,
          type:         "tablet",
          label:        labels.join(", "),
          scheduled_at: scheduledAt,
          sent:         false,
        });
      }
    }
  }

  if (reminders.length > 0) await Reminder.insertMany(reminders);
  console.log(`[Tablets] Scheduled ${reminders.length} tablet reminders for patient ${patientId}`);
  return reminders.length;
}

// ── Schedule surgery-specific YES/NO questions at a fixed daily time ──────────
async function scheduleSurgeryQuestions(
  patientId: Types.ObjectId,
  questions: { question: string; key: string }[],
  dischargeDate: Date,
  timeHHMM: string,    // e.g. "09:00"
  daysAhead = 7
) {
  // Remove any existing unsent surgery_question reminders
  await Reminder.deleteMany({ patient_id: patientId, type: "surgery_question", sent: false });

  const [hh, mm] = timeHHMM.split(":").map(Number);
  const now = new Date();
  const reminders: any[] = [];

  for (let day = 0; day < daysAhead; day++) {
    const scheduledAt = new Date(dischargeDate);
    scheduledAt.setDate(scheduledAt.getDate() + day);
    scheduledAt.setHours(hh, mm, 0, 0);
    if (scheduledAt > now) {
      reminders.push({
        patient_id:   patientId,
        type:         "surgery_question",
        label:        "Daily Recovery Check",
        scheduled_at: scheduledAt,
        questions,
        sent:         false,
      });
    }
  }

  if (reminders.length > 0) await Reminder.insertMany(reminders);
  console.log(`[SurgeryQ] Scheduled ${reminders.length} daily question reminders at ${timeHHMM} for patient ${patientId}`);
  return reminders.length;
}

// ── Build WhatsApp message for a reminder ─────────────────────────────────────
function buildReminderWAMessage(
  reminder: IReminder,
  patient: { name: string; preferred_language: string },
  reminderId: string
): string {
  const lang = patient.preferred_language || "en";
  const time = new Date(reminder.scheduled_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

  if (reminder.type === "tablet") {
    if (lang === "te") return `💊 ${patient.name} గారు, ${time} సమయానికి *${reminder.label}* తీసుకోవాల్సిన సమయం!\n\nమందు తీసుకున్నారా?\n*YES* ✅ లేదా *NO* ❌\n_(Ref: ${reminderId})_`;
    if (lang === "hi") return `💊 ${patient.name} जी, ${time} बजे *${reminder.label}* लेने का समय!\n\nदवा ली?\n*YES* ✅ या *NO* ❌\n_(Ref: ${reminderId})_`;
    return `💊 Hi ${patient.name}! Time for *${reminder.label}* at ${time}.\n\nDid you take it?\nReply *YES* ✅ or *NO* ❌\n_(Ref: ${reminderId})_`;
  }

  if (reminder.type === "activity") {
    if (lang === "te") return `🏃 ${patient.name} గారు, ${time} కి *${reminder.label}* వ్యాయామం!\n\nచేశారా?\n*YES* ✅ లేదా *NO* ❌\n_(Ref: ${reminderId})_`;
    if (lang === "hi") return `🏃 ${patient.name} जी, ${time} बजे *${reminder.label}*!\n\nकिया?\n*YES* ✅ या *NO* ❌\n_(Ref: ${reminderId})_`;
    return `🏃 Hi ${patient.name}! Time for *${reminder.label}* at ${time}.\n\nDid you complete it?\nReply *YES* ✅ or *NO* ❌\n_(Ref: ${reminderId})_`;
  }

  if (reminder.type === "surgery_question" && reminder.questions?.length) {
    const qs = reminder.questions.map((q, i) => `${i + 1}. ${q.question}`).join("\n");
    const exampleReply = reminder.questions.map((_q, i) => `${i+1}:yes`).slice(0,3).join(" ") + "...";
    if (lang === "te") return `🏥 *${patient.name} గారు, రోజువారీ రికవరీ చెక్!*\n\nదయచేసి ప్రతి ప్రశ్నకు YES లేదా NO తో జవాబివ్వండి:\n\n${qs}\n\n✏️ ఇలా రిప్లై చేయండి:\n*${exampleReply}*\n\n_(Ref: ${reminderId})_`;
    if (lang === "hi") return `🏥 *${patient.name} जी, दैनिक रिकवरी जांच!*\n\nकृपया हर सवाल का YES या NO से जवाब दें:\n\n${qs}\n\n✏️ इस तरह जवाब दें:\n*${exampleReply}*\n\n_(Ref: ${reminderId})_`;
    return `🏥 *Hi ${patient.name}! Daily Recovery Check*\n\nPlease answer each question with YES or NO:\n\n${qs}\n\n✏️ *Reply like this:*\n*${exampleReply}*\n\n_(Ref: ${reminderId})_`;
  }

  return `⏰ Reminder from Kshema Hospital for ${patient.name}.\n_(Ref: ${reminderId})_`;
}

// ════════════════════════════════════════════════════════════════════════════
//  HELPERS
// ════════════════════════════════════════════════════════════════════════════
function hashPassword(pw: string) {
  return crypto.createHash("sha256").update(pw).digest("hex");
}
function calculateNextCheckin(frequency: string, base: Date = new Date()): Date {
  const h: Record<string, number> = {
    "Every 6 Hours": 6, "Twice Daily": 12, "Daily": 24, "Weekly": 168,
  };
  return addHours(base, h[frequency] ?? 24);
}
function deriveAgeTier(age: number): string {
  if (age >= 75) return "75+";
  if (age >= 65) return "65-74";
  if (age >= 51) return "51-64";
  return "18-50";
}
function deriveChannel(tier: string): string {
  if (tier === "75+")   return "IVR Call";
  if (tier === "65-74") return "Voice Note";
  return "WhatsApp";
}
function computeRecoveryScore(riskScore: number, medicationTaken: boolean, mood?: string): number {
  const pain      = ((10 - riskScore) / 9) * 35;
  const adherence = medicationTaken ? 25 : 10;
  const moodScore = mood === "Good" ? 15 : mood === "Fair" ? 9 : 4;
  const warning   = riskScore >= 7 ? 0 : riskScore >= 5 ? 5 : 10;
  return Math.min(100, Math.round(pain + adherence + moodScore + warning + 15));
}

// ── Auth middleware ───────────────────────────────────────────────────────────
async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) { res.status(401).json({ error: "Unauthorized" }); return; }
  const token = auth.slice(7);
  const session = await Session.findOne({ token, expires_at: { $gt: new Date() } }).populate<{ user_id: IUser }>("user_id");
  if (!session) { res.status(401).json({ error: "Session expired. Please log in again." }); return; }
  const u = session.user_id as IUser;
  (req as any).user = { id: u._id, name: u.name, role: u.role, hospital: u.hospital };
  next();
}

// ── WebSocket broadcast ───────────────────────────────────────────────────────
const clients = new Set<WebSocket>();
const broadcast = (data: any) => {
  const msg = JSON.stringify(data);
  clients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(msg); });
};

// ════════════════════════════════════════════════════════════════════════════
//  SERVER
// ════════════════════════════════════════════════════════════════════════════
async function startServer() {
  const MONGO_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/kshema";
  try {
    await mongoose.connect(MONGO_URI);
    console.log("✅ MongoDB connected →", MONGO_URI);
  } catch (err) {
    console.error("❌ MongoDB connection failed:", err);
    console.error("   Ensure MongoDB is running, or set MONGODB_URI in .env.local");
    process.exit(1);
  }

  // Seed users
  if ((await User.countDocuments()) === 0) {
    await User.insertMany([
      { name: "Dr. Admin",       email: "admin@kshema.health",  password: hashPassword("Admin@123"),  role: "Hospital Admin", hospital: "Kshema General Hospital" },
      { name: "Dr. Sarah Smith", email: "doctor@kshema.health", password: hashPassword("Doctor@123"), role: "Senior Doctor",  hospital: "Kshema General Hospital" },
      { name: "Nurse Priya",     email: "nurse@kshema.health",  password: hashPassword("Nurse@123"),  role: "Head Nurse",     hospital: "Kshema General Hospital" },
    ]);
    console.log("✅ Default users seeded");
  }

  // Seed demo patients
  if ((await Patient.countDocuments()) === 0) {
    const admin = await User.findOne({ email: "admin@kshema.health" });
    const seeds = [
      { name: "Ravi Kumar",   age: 52, gender: "Male",   phone: "+91 98765 43210", surgery_type: "Knee Replacement", disease: "Osteoarthritis",          doctor_assigned: "Dr. Sarah Smith", risk_level: "Low",    monitoring_frequency: "Daily",       status: "Stable",  recovery_score: 82, preferred_language: "te" },
      { name: "Priya Sharma", age: 45, gender: "Female", phone: "+91 87654 32109", surgery_type: "Heart Bypass",     disease: "Coronary Artery Disease", doctor_assigned: "Dr. Sarah Smith", risk_level: "High",   monitoring_frequency: "Twice Daily", status: "Monitor", recovery_score: 55, preferred_language: "hi" },
      { name: "Arjun Reddy",  age: 38, gender: "Male",   phone: "+91 76543 21098", surgery_type: "Appendectomy",     disease: "Acute Appendicitis",      doctor_assigned: "Dr. Sarah Smith", risk_level: "Medium", monitoring_frequency: "Daily",       status: "Stable",  recovery_score: 74, preferred_language: "en" },
      { name: "Anita Desai",  age: 64, gender: "Female", phone: "+91 65432 10987", surgery_type: "Hip Replacement",  disease: "Rheumatoid Arthritis",    doctor_assigned: "Dr. Sarah Smith", risk_level: "Low",    monitoring_frequency: "Daily",       status: "Stable",  recovery_score: 88, preferred_language: "te" },
    ];
    for (const s of seeds) {
      const tier = deriveAgeTier(s.age);
      await Patient.create({
        ...s, age_tier: tier, channel: deriveChannel(tier),
        discharge_date: new Date(),
        next_checkin_at: calculateNextCheckin(s.monitoring_frequency),
        score_history: [{ score: s.recovery_score, recorded_at: new Date() }],
        registered_by: admin?._id,
      });
    }
    console.log("✅ Demo patients seeded");
  }



  const app    = express();
  const server = http.createServer(app);
  const wss    = new WebSocketServer({ server });

  app.use(express.json());
  app.use((req, _res, next) => { console.log(`${req.method} ${req.url}`); next(); });

  const api = express.Router();

  // ── AUTH ──────────────────────────────────────────────────────────────────
  api.post("/auth/login", async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) { res.status(400).json({ error: "Email and password are required." }); return; }
      const user = await User.findOne({ email: email.toLowerCase().trim() });
      if (!user || user.password !== hashPassword(password)) { res.status(401).json({ error: "Invalid email or password." }); return; }
      const token = crypto.randomBytes(32).toString("hex");
      await Session.create({ token, user_id: user._id, expires_at: addHours(new Date(), 8) });
      res.json({ token, user: { name: user.name, role: user.role, hospital: user.hospital } });
    } catch (err) { console.error(err); res.status(500).json({ error: "Internal Server Error" }); }
  });

  api.post("/auth/register", async (req, res) => {
    try {
      const { name, email, password, role, hospital } = req.body;
      if (!name || !email || !password || !role || !hospital) { res.status(400).json({ error: "All fields are required." }); return; }
      if (password.length < 8) { res.status(400).json({ error: "Password must be at least 8 characters." }); return; }
      if (await User.findOne({ email: email.toLowerCase().trim() })) { res.status(409).json({ error: "An account with this email already exists." }); return; }
      const user = await User.create({ name: name.trim(), email: email.toLowerCase().trim(), password: hashPassword(password), role, hospital: hospital.trim() });
      const token = crypto.randomBytes(32).toString("hex");
      await Session.create({ token, user_id: user._id, expires_at: addHours(new Date(), 8) });
      res.status(201).json({ token, user: { name: user.name, role: user.role, hospital: user.hospital } });
    } catch (err) { console.error(err); res.status(500).json({ error: "Internal Server Error" }); }
  });

  api.post("/auth/logout", requireAuth, async (req, res) => {
    await Session.deleteOne({ token: req.headers.authorization!.slice(7) });
    res.json({ success: true });
  });

  api.get("/auth/me", requireAuth, (req, res) => res.json({ user: (req as any).user }));

  // ── PATIENTS ──────────────────────────────────────────────────────────────
  api.get("/patients", requireAuth, async (_req, res) => {
    try {
      res.json(await Patient.find().select("-score_history").sort({ created_at: -1 }).lean());
    } catch { res.status(500).json({ error: "Internal Server Error" }); }
  });

  api.get("/patients/:id", requireAuth, async (req, res) => {
    try {
      const p = await Patient.findById(req.params.id).lean();
      if (!p) { res.status(404).json({ error: "Patient not found" }); return; }
      res.json(p);
    } catch { res.status(500).json({ error: "Internal Server Error" }); }
  });

  api.post("/patients", requireAuth, async (req, res) => {
    try {
      const { name, age, gender, phone, surgery_type, disease, discharge_date,
              doctor_assigned, hospital, ward, blood_group, allergies,
              prescription_notes, monitoring_frequency, preferred_language,
              emergency_contact, address,
              checkin_times, tablet_times, activity_times,
              surgery_question_time, surgery_questions } = req.body;
      const tier = deriveAgeTier(Number(age));

      // Build default check-in times based on monitoring frequency if not provided
      const defaultCheckinTimes: Record<string, string[]> = {
        "Every 6 Hours": ["06:00","12:00","18:00","00:00"],
        "Twice Daily":   ["09:00","21:00"],
        "Daily":         ["09:00"],
        "Weekly":        ["09:00"],
      };
      const finalCheckinTimes  = checkin_times  || defaultCheckinTimes[monitoring_frequency] || ["09:00"];
      const finalTabletTimes   = tablet_times   || ["08:00","14:00","20:00"];
      const finalActivityTimes = activity_times || ["07:00","17:00"];
      const finalSurgeryQTime  = surgery_question_time || "09:00";
      const finalSurgeryQs     = Array.isArray(surgery_questions) ? surgery_questions : [];

      const patient = await Patient.create({
        name, age: Number(age), gender, phone, surgery_type, disease,
        discharge_date: discharge_date ? new Date(discharge_date) : new Date(),
        doctor_assigned, hospital, ward, blood_group, prescription_notes,
        allergies: allergies ? (Array.isArray(allergies) ? allergies : String(allergies).split(",").map((s: string) => s.trim())) : [],
        monitoring_frequency, preferred_language, emergency_contact, address,
        age_tier: tier, channel: deriveChannel(tier),
        checkin_times:         finalCheckinTimes,
        tablet_times:          finalTabletTimes,
        activity_times:        finalActivityTimes,
        surgery_question_time: finalSurgeryQTime,
        surgery_questions:     finalSurgeryQs,
        next_checkin_at: calculateNextCheckin(monitoring_frequency),
        score_history: [{ score: 70, recorded_at: new Date() }],
        registered_by: (req as any).user.id,
      });
      broadcast({ type: "PATIENT_ADDED", patient });

      // ── Schedule tablet reminders (morning/evening) ─────────────────────────
      const tabletNames = (prescription_notes || "")
        .split(/[,\n;]+/).map((t: string) => t.trim()).filter((t: string) => t.length > 2 && t.length < 60);
      await scheduleTabletReminders(
        patient._id as Types.ObjectId,
        tabletNames,
        finalTabletTimes,
        patient.discharge_date || new Date(),
        7
      );

      // ── Schedule surgery questions immediately if we have them ─────────────
      if (finalSurgeryQs.length > 0) {
        await scheduleSurgeryQuestions(
          patient._id as Types.ObjectId,
          finalSurgeryQs,
          patient.discharge_date || new Date(),
          finalSurgeryQTime,
          7
        );
      }

      // ── Send real WhatsApp welcome + thank-you messages ───────────────────
      try {
        const welcomeMsg = buildWelcomeMessage({
          name:                 patient.name,
          surgery_type:         patient.surgery_type,
          doctor_assigned:      patient.doctor_assigned,
          monitoring_frequency: patient.monitoring_frequency,
          preferred_language:   patient.preferred_language,
        });
        const waResult = await sendWhatsAppMessage(patient.phone, welcomeMsg);
        if (waResult.success) {
          console.log(`[WA] Welcome sent to ${patient.name} (${patient.phone}) — msgId: ${waResult.messageId}`);

          // ── Send a separate Thank You / onboarding message 2 seconds later ─
          setTimeout(async () => {
            const lang = patient.preferred_language;
            const sqCount = patient.surgery_questions?.length ?? 0;
            const sqInfo = sqCount > 0
              ? (lang === "te"
                  ? `\n🏥 రికవరీ ప్రశ్నలు (${sqCount}): *${patient.surgery_question_time}*`
                  : lang === "hi"
                  ? `\n🏥 रिकवरी प्रश्न (${sqCount}): *${patient.surgery_question_time}*`
                  : `\n🏥 Recovery Questions (${sqCount}): *${patient.surgery_question_time}*`)
              : "";
            const thankyouMsg = lang === "te"
              ? `🙏 *${patient.name} గారు, మీకు ధన్యవాదాలు!*\n\n✅ మీరు క్షేమ హాస్పిటల్ రికవరీ ప్రోగ్రామ్‌లో విజయవంతంగా నమోదు అయ్యారు.\n\n📅 చెక్-ఇన్ సమయాలు: *${patient.checkin_times.join(", ")}*\n💊 మందుల రిమైండర్లు: *${patient.tablet_times.join(", ")}*\n🏃 వ్యాయామ రిమైండర్లు: *${patient.activity_times.join(", ")}*${sqInfo}\n\n_మీకు ఏదైనా సమస్య ఉంటే వెంటనే మాకు తెలియజేయండి. త్వరగా కోలుకోండి! 💚_`
              : lang === "hi"
              ? `🙏 *${patient.name} जी, आपका धन्यवाद!*\n\n✅ आप क्षेमा हॉस्पिटल रिकवरी प्रोग्राम में सफलतापूर्वक पंजीकृत हो गए हैं।\n\n📅 चेक-इन समय: *${patient.checkin_times.join(", ")}*\n💊 दवाई अनुस्मारक: *${patient.tablet_times.join(", ")}*\n🏃 व्यायाम अनुस्मारक: *${patient.activity_times.join(", ")}*${sqInfo}\n\n_किसी भी समस्या के लिए तुरंत हमें बताएं। जल्दी स्वस्थ हों! 💚_`
              : `🙏 *Thank you, ${patient.name}!*\n\n✅ You have been successfully registered in the Kshema Hospital Recovery Program.\n\n📅 Check-in times: *${patient.checkin_times.join(", ")}*\n💊 Tablet reminders: *${patient.tablet_times.join(", ")}*\n🏃 Activity reminders: *${patient.activity_times.join(", ")}*${sqInfo}\n\n_We'll reach out at these times every day. Reply YES/NO to any question to update your health status. Get well soon! 💚_`;
            const ty = await sendWhatsAppMessage(patient.phone, thankyouMsg);
            console.log(`[WA] Thank-you sent to ${patient.name}: ${ty.success ? "✅" : "❌ " + ty.error}`);
          }, 2000);

          // Create a bot session so we can track their replies
          await WASession.findOneAndUpdate(
            { phone: toE164(patient.phone) },
            { patient_id: patient._id, step: "greeting", data: {}, expires_at: addHours(new Date(), 24) },
            { upsert: true, new: true }
          );
        } else {
          console.warn(`[WA] Failed to send welcome to ${patient.phone}: ${waResult.error}`);
        }
        res.status(201).json({ ...patient.toObject(), wa_sent: waResult.success });
      } catch (waErr) {
        console.error("[WA] Welcome send exception:", waErr);
        res.status(201).json({ ...patient.toObject(), wa_sent: false });
      }
    } catch (err: any) {
      console.error("Create patient error:", err);
      // Mongoose validation error → return readable message
      if (err.name === "ValidationError") {
        const messages = Object.values(err.errors).map((e: any) => e.message).join(", ");
        res.status(400).json({ error: `Validation failed: ${messages}` });
      } else {
        res.status(500).json({ error: "Failed to save patient. Check server logs." });
      }
    }
  });

  api.patch("/patients/:id", requireAuth, async (req, res) => {
    try {
      const updated = await Patient.findByIdAndUpdate(req.params.id, req.body, { new: true });
      if (!updated) { res.status(404).json({ error: "Patient not found" }); return; }
      broadcast({ type: "PATIENT_UPDATED", patient: updated });
      res.json(updated);
    } catch { res.status(500).json({ error: "Internal Server Error" }); }
  });

  // ── CHECK-INS  ────────────────────────────────────────────────────────────
  api.get("/patients/:id/checkins", requireAuth, async (req, res) => {
    try {
      res.json(await Checkin.find({ patient_id: req.params.id }).sort({ created_at: -1 }).lean());
    } catch { res.status(500).json({ error: "Internal Server Error" }); }
  });

  // Primary endpoint: receive patient update from WhatsApp / Call
  api.post("/checkins", requireAuth, async (req, res) => {
    try {
      const { patient_id, message, source, language, analysis,
              vitals, medication_taken, wound_condition, mood } = req.body;

      // 1. Save check-in
      const checkin = await Checkin.create({
        patient_id, message, source, language: language ?? "en",
        analysis, vitals: vitals ?? {}, medication_taken: medication_taken ?? false,
        wound_condition: wound_condition ?? "Unknown", mood,
      });

      // 2. Compute new recovery score
      const newScore = computeRecoveryScore(analysis.risk_score, medication_taken ?? false, mood);

      // 3. Status & risk level
      let status = "Stable", risk_level = "Low";
      if      (analysis.risk_score >= 8) { status = "Critical"; risk_level = "High";   }
      else if (analysis.risk_score >= 5) { status = "Monitor";  risk_level = "Medium"; }

      // 4. Rolling 10-checkin medication adherence
      const recent10 = await Checkin.find({ patient_id }).sort({ created_at: -1 }).limit(10).lean();
      const adherence = recent10.length ? Math.round((recent10.filter(c => c.medication_taken).length / recent10.length) * 100) : 100;

      // 5. 48h trend check
      const patient = await Patient.findById(patient_id);
      if (!patient) { res.status(404).json({ error: "Patient not found" }); return; }
      const since = new Date(Date.now() - 48 * 3600 * 1000);
      const maxRecent = patient.score_history.filter(s => s.recorded_at >= since);
      const trendDrop = maxRecent.length ? Math.max(...maxRecent.map(s => s.score)) - newScore : 0;
      if (trendDrop >= 15 && status !== "Critical") status = "Monitor";

      // 6. Update patient
      patient.status                   = status;
      patient.risk_level               = risk_level;
      patient.recovery_score           = newScore;
      patient.last_checkin_at          = new Date();
      patient.next_checkin_at          = calculateNextCheckin(patient.monitoring_frequency);
      patient.total_checkins           = (patient.total_checkins ?? 0) + 1;
      patient.medication_adherence_pct = adherence;
      patient.score_history.push({ score: newScore, recorded_at: new Date() });
      if (patient.score_history.length > 60) patient.score_history = patient.score_history.slice(-60);
      await patient.save();

      // 7. Broadcast
      broadcast({
        type: "CHECKIN_RECEIVED", checkin, patient: patient.toObject(),
        alert: trendDrop >= 15 ? `⚠️ ${patient.name}: score dropped ${trendDrop} pts in 48h` : null,
      });

      res.status(201).json({ checkin, patient });
    } catch (err) { console.error(err); res.status(500).json({ error: "Internal Server Error" }); }
  });

  // Keep backward-compat with old /api/responses endpoint
  api.post("/responses", requireAuth, async (req, res) => {
    const { patient_id, message, source, analysis, risk_score } = req.body;
    req.body = {
      patient_id, message, source: source ?? "WhatsApp", language: "en",
      analysis: typeof analysis === "string" ? JSON.parse(analysis) : analysis,
      medication_taken: false, wound_condition: "Unknown",
    };
    return api.handle(
      Object.assign(req, { url: "/checkins", method: "POST" }),
      res,
      () => res.status(500).json({ error: "Internal forward failed" })
    );
  });

  // ── RESCHEDULE REMINDERS ─────────────────────────────────────────────────
  // POST /api/patients/:id/discharge-summary  (kept same URL for compatibility)
  // No longer uses Gemini — reschedules from patient's stored data only
  api.post("/patients/:id/discharge-summary", requireAuth, async (req, res) => {
    try {
      const patient = await Patient.findById(req.params.id);
      if (!patient) { res.status(404).json({ error: "Patient not found" }); return; }

      // Re-schedule tablet reminders from prescription_notes
      const tabletNames = (patient.prescription_notes || "")
        .split(/[,\n;]+/).map((t: string) => t.trim()).filter((t: string) => t.length > 2 && t.length < 60);
      const tabCount = await scheduleTabletReminders(
        patient._id as Types.ObjectId,
        tabletNames,
        patient.tablet_times?.length ? patient.tablet_times : ["08:00","20:00"],
        patient.discharge_date || new Date(),
        7
      );

      // Re-schedule surgery questions
      const sqCount = patient.surgery_questions?.length
        ? await scheduleSurgeryQuestions(
            patient._id as Types.ObjectId,
            patient.surgery_questions,
            patient.discharge_date || new Date(),
            patient.surgery_question_time || "09:00",
            7
          )
        : 0;

      broadcast({ type: "SCHEDULE_UPDATED", patient_id: patient._id, reminder_count: tabCount + sqCount });
      res.json({ ok: true, reminder_count: tabCount + sqCount });
    } catch (err: any) {
      console.error("Schedule error:", err);
      res.status(500).json({ error: err.message || "Scheduling failed" });
    }
  });

  // GET /api/patients/:id/schedule — upcoming + past reminders
  api.get("/patients/:id/schedule", requireAuth, async (req, res) => {
    try {
      const upcoming = await Reminder.find({
        patient_id:   req.params.id,
        scheduled_at: { $gte: new Date() },
      }).sort({ scheduled_at: 1 }).limit(50).lean();
      const past = await Reminder.find({
        patient_id: req.params.id,
        sent: true,
      }).sort({ scheduled_at: -1 }).limit(30).lean();
      res.json({ upcoming, past });
    } catch { res.status(500).json({ error: "Internal Server Error" }); }
  });

  // GET /api/patients/:id/adherence — medication + activity adherence stats
  api.get("/patients/:id/adherence", requireAuth, async (req, res) => {
    try {
      const all  = await Reminder.find({ patient_id: req.params.id, sent: true }).lean();
      const tabs = all.filter(r => r.type === "tablet");
      const acts = all.filter(r => r.type === "activity");
      const qs   = all.filter(r => r.type === "surgery_question");

      const tabAdherence  = tabs.length  ? Math.round((tabs.filter(r => r.response === "yes").length  / tabs.length)  * 100) : null;
      const actAdherence  = acts.length  ? Math.round((acts.filter(r => r.response === "yes").length  / acts.length)  * 100) : null;
      const qsAnswered    = qs.length    ? Math.round((qs.filter(r => r.response !== "no_response").length / qs.length) * 100) : null;

      res.json({
        tablet_adherence_pct:   tabAdherence,
        activity_adherence_pct: actAdherence,
        question_response_pct:  qsAnswered,
        total_reminders_sent:   all.length,
        recent: all.slice(0, 10),
      });
    } catch { res.status(500).json({ error: "Internal Server Error" }); }
  });

  // GET /api/patients/:id/surgery-answers — latest answers to surgery-specific questions
  api.get("/patients/:id/surgery-answers", requireAuth, async (req, res) => {
    try {
      const patient = await Patient.findById(req.params.id).lean();
      if (!patient || !patient.surgery_questions?.length) { res.json([]); return; }

      // Find the most recently sent surgery_question reminder that has answers
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const latestReminder = await Reminder.findOne({
        patient_id: req.params.id,
        type: "surgery_question",
        sent: true,
        scheduled_at: { $gte: todayStart },
      }).sort({ scheduled_at: -1 }).lean();

      // Map patient's questions against any stored answers
      const answers = latestReminder?.answers ?? {};
      const result = patient.surgery_questions.map(q => ({
        question:    q.question,
        key:         q.key,
        answer:      q.key in answers ? answers[q.key] : null,
        answered_at: latestReminder?.responded_at?.toISOString?.() ?? null,
      }));

      res.json(result);
    } catch { res.status(500).json({ error: "Internal Server Error" }); }
  });

  // ── WHATSAPP INBOUND WEBHOOK (Twilio / Meta / 360dialog) ─────────────────
  // Twilio sends POST to this URL when patient replies on WhatsApp
  // Set your webhook URL in Twilio/Meta console to: https://yourdomain.com/api/whatsapp/webhook
  api.get("/whatsapp/webhook", (req, res) => {
    // Meta webhook verification
    const mode      = req.query["hub.mode"];
    const token     = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];
    if (mode === "subscribe" && token === process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) {
      res.status(200).send(challenge);
    } else {
      res.sendStatus(403);
    }
  });

  api.post("/whatsapp/webhook", express.json(), async (req, res) => {
    res.sendStatus(200); // acknowledge immediately

    try {
      let fromPhone = "";
      let messageBody = "";
      const provider = process.env.WHATSAPP_PROVIDER || "twilio";

      // ── Parse inbound by provider ──────────────────────────────────────────
      if (provider === "twilio") {
        // Twilio sends form-encoded body
        fromPhone   = (req.body.From || "").replace("whatsapp:", "").trim();
        messageBody = (req.body.Body || "").trim();
      } else if (provider === "meta" || provider === "360dialog") {
        // Meta Cloud API format
        const entry = req.body?.entry?.[0];
        const change = entry?.changes?.[0];
        const msg = change?.value?.messages?.[0];
        if (!msg) return;
        fromPhone   = `+${msg.from}`;
        messageBody = msg.text?.body || "";
      }

      if (!fromPhone || !messageBody) return;
      console.log(`[WA] Inbound from ${fromPhone}: "${messageBody}"`);

      // ── Find patient by phone ──────────────────────────────────────────────
      const patient = await Patient.findOne({ phone: { $regex: fromPhone.replace("+", "\\+?").replace(/^(\+91|91)/, "(\\+91|91)?"), $options: "i" } })
        ?? await Patient.findOne({ phone: fromPhone.slice(-10) });

      if (!patient) {
        console.warn(`[WA] No patient found for phone ${fromPhone}`);
        return;
      }

      // ── Get or create bot session ─────────────────────────────────────────
      let session = await WASession.findOne({ phone: toE164(patient.phone) });
      if (!session) {
        session = await WASession.create({
          phone: toE164(patient.phone), patient_id: patient._id, step: "greeting", data: {},
          expires_at: addHours(new Date(), 24),
        });
      }

      const lang = patient.preferred_language || "en";
      const parsed = parsePatientReply(messageBody);
      // treat "idle" and "done" the same as "greeting" so patient can always reply
      const step = (session.step === "idle" || session.step === "done") ? "greeting" : session.step;
      const data = session.data || {};

      // ── Check if this is a REMINDER RESPONSE ────────────────────────────────
      const YES_WORD = /\b(yes|y|haan|ha|avunu|ok|took|done|completed)\b/i.test(messageBody);
      const NO_WORD  = /\b(no|n|nahi|nai|ledu|not|missed|skip|didn't)\b/i.test(messageBody);

      // Check if Ref ID is embedded in the reply
      const refMatch = messageBody.match(/\(Ref:\s*([a-f0-9]{24})\)/i);

      // Detect surgery question format: "1:yes 2:no 3:yes" OR plain numbered answers "1. yes 2. no"
      const hasSurgeryAnswers = /\d+\s*[:.)\s]\s*(yes|no|y|n)/i.test(messageBody);

      let replyMsg = "";
      let handledAsReminder = false;

      // Trigger reminder handler if:
      // - Ref ID present, OR
      // - Surgery answer format detected, OR
      // - YES/NO while waiting for reminder reply
      if (refMatch || hasSurgeryAnswers || ((YES_WORD || NO_WORD) && step === "awaiting_reminder")) {
        const reminderId = refMatch?.[1];
        // Find most recent UNANSWERED sent reminder (response field null/missing)
        const reminder = reminderId
          ? await Reminder.findById(reminderId)
          : await Reminder.findOne({
              patient_id: patient._id,
              sent: true,
              $or: [{ response: { $exists: false } }, { response: null }]
            }).sort({ sent_at: -1 });

        if (reminder) {
          handledAsReminder = true;

          if (reminder.type === "surgery_question" && reminder.questions?.length) {
            // ── Parse answers: supports "1:yes 2:no", "1. yes 2. no", "yes no yes no" ──
            const answers: Record<string, boolean> = {};

            // Try structured "N:yes/no" or "N. yes/no" or "N) yes/no" format
            const structuredPairs = [...messageBody.matchAll(/(\d+)\s*[:.)\s]\s*(yes|no|y|n)\b/gi)];
            if (structuredPairs.length > 0) {
              for (const pair of structuredPairs) {
                const idx = parseInt(pair[1]) - 1;
                const q = reminder.questions[idx];
                if (q) answers[q.key] = /^(yes|y)$/i.test(pair[2].trim());
              }
            } else {
              // Try plain space-separated yes/no list: "yes no yes yes no"
              const words = messageBody.trim().split(/\s+/);
              const yesNoWords = words.filter(w => /^(yes|no|y|n|haan|nahi|avunu|ledu)$/i.test(w));
              if (yesNoWords.length > 0) {
                reminder.questions.forEach((q, i) => {
                  if (i < yesNoWords.length) {
                    answers[q.key] = /^(yes|y|haan|avunu)$/i.test(yesNoWords[i]);
                  }
                });
              } else if (YES_WORD || NO_WORD) {
                // Single YES/NO — apply to all questions
                reminder.questions.forEach(q => { answers[q.key] = YES_WORD; });
              }
            }

            // Persist answers
            await Reminder.findByIdAndUpdate(reminder._id, {
              response: "yes",
              answers,
              responded_at: new Date(),
            });

            console.log(`[SurgeryQ] Answers saved for ${patient.name}:`, answers);

            // ── Local recovery scoring ───────────────────────────────────────
            const totalQs  = reminder.questions.length;
            const answered = Object.keys(answers).length;
            const yesCount = Object.values(answers).filter(Boolean).length;
            const noCount  = answered - yesCount;

            // Today's tablet adherence
            const todayStart = new Date(); todayStart.setHours(0,0,0,0);
            const todayTabs = await Reminder.find({ patient_id: patient._id, type: "tablet", sent: true, scheduled_at: { $gte: todayStart } }).lean();
            const tabsTaken = todayTabs.filter(r => r.response === "yes").length;
            const tabsTotal = todayTabs.length || 1;

            // Score formula: weighted mix of Q answers + tablet compliance
            const qPct    = answered > 0 ? yesCount / answered : 0.5;
            const tabPct  = tabsTaken / tabsTotal;
            const newScore = Math.min(100, Math.max(0,
              Math.round(qPct * 60 + tabPct * 25 + 15)
            ));

            // Status based on score
            let status: string = newScore < 40 ? "Critical" : newScore < 60 ? "Monitor" : "Stable";
            const riskLevel    = newScore < 40 ? "High"     : newScore < 60 ? "Medium"  : "Low";

            patient.recovery_score  = newScore;
            patient.status          = status;
            patient.risk_level      = riskLevel;
            patient.last_checkin_at = new Date();
            patient.score_history.push({ score: newScore, recorded_at: new Date() });
            if (patient.score_history.length > 60) patient.score_history = patient.score_history.slice(-60);
            await patient.save();

            broadcast({ type: "RECOVERY_UPDATED", patient: patient.toObject() });

            // Build per-question summary for the reply
            const qSummary = reminder.questions.map((q, i) => {
              const ans = answers[q.key];
              return `${i+1}. ${ans === true ? "✅" : ans === false ? "❌" : "⏳"} ${q.question.substring(0,40)}`;
            }).join("\n");

            const emoji = status === "Critical" ? "🚨" : status === "Monitor" ? "⚠️" : "✅";
            replyMsg = lang === "te"
              ? `${emoji} ధన్యవాదాలు ${patient.name} గారు!\n\n${qSummary}\n\n📊 స్కోర్: ${newScore}/100 · ${status}\nత్వరగా కోలుకోండి! 💚`
              : lang === "hi"
              ? `${emoji} धन्यवाद ${patient.name} जी!\n\n${qSummary}\n\n📊 स्कोर: ${newScore}/100 · ${status}\nजल्दी स्वस्थ हों! 💚`
              : `${emoji} Thanks ${patient.name}!\n\n${qSummary}\n\n📊 Score: ${newScore}/100 · ${status}\nGet well soon! 💚`;

          } else {
            // Simple YES/NO for tablet/activity
            const response = YES_WORD ? "yes" : "no";
            await Reminder.findByIdAndUpdate(reminder._id, { response, responded_at: new Date() });

            // Recompute tablet adherence
            const allSent = await Reminder.find({ patient_id: patient._id, sent: true, type: "tablet" }).lean();
            const adherence = allSent.length ? Math.round((allSent.filter(r => r.response === "yes").length / allSent.length) * 100) : 100;
            patient.medication_adherence_pct = adherence;
            await patient.save();

            broadcast({ type: "REMINDER_RESPONDED", patient_id: patient._id, reminder_id: reminder._id, response, adherence });

            if (response === "yes") {
              replyMsg = lang === "te" ? `✅ ${patient.name} గారు, ${reminder.type === "tablet" ? "మందు తీసుకున్నందుకు" : "వ్యాయామం చేసినందుకు"} ధన్యవాదాలు! 💚`
                       : lang === "hi" ? `✅ ${patient.name} जी, ${reminder.type === "tablet" ? "दवा लेने के लिए" : "व्यायाम करने के लिए"} धन्यवाद! 💚`
                       : `✅ Great, ${patient.name}! ${reminder.type === "tablet" ? "Medicine taken" : "Activity completed"} noted. Keep it up! 💚`;
            } else {
              replyMsg = lang === "te" ? `⚠️ ${patient.name} గారు, ${reminder.type === "tablet" ? "మందు వేసుకోవడం" : "వ్యాయామం"} మర్చిపోవద్దు. మీ ఆరోగ్యానికి ముఖ్యం!`
                       : lang === "hi" ? `⚠️ ${patient.name} जी, ${reminder.type === "tablet" ? "दवा" : "व्यायाम"} न भूलें। आपकी सेहत के लिए जरूरी है!`
                       : `⚠️ No worries ${patient.name}. Please try to ${reminder.type === "tablet" ? "take your medicine" : "complete your activity"} soon. Your health matters!`;
            }
          }
        }
      }

      if (handledAsReminder && replyMsg) {
        const result = await sendWhatsAppMessage(patient.phone, replyMsg);
        console.log(`[WA] Reminder reply sent: ${result.success ? "✅" : "❌ " + result.error}`);
        return;
      }

      // ── Drive bot state machine ───────────────────────────────────────────
      const YES = /\b(yes|y|haan|ha|avunu|ok|sure|start)\b/i.test(messageBody);
      const NO  = /\b(no|n|nahi|nai|ledu|skip|not now)\b/i.test(messageBody);

      let nextStep = step;

      if (step === "greeting") {
        if (YES) {
          const q = lang === "te" ? "నొప్పి స్థాయి 1-10 మధ్య చెప్పండి (1=తక్కువ, 10=తీవ్రమైన):"
                  : lang === "hi" ? "1 से 10 के बीच दर्द का स्तर बताएं (1=कम, 10=बहुत तेज़):"
                  : "Please rate your pain level from 1 to 10 (1 = no pain, 10 = worst pain):";
          replyMsg = `✅ Great! Let's start.\n\n1️⃣ ${q}`;
          nextStep = "pain";
        } else {
          replyMsg = lang === "te" ? "ठीक है! जब भी ज़रूरत हो, हम यहाँ हैं। 💚"
                   : lang === "hi" ? "ठीक है! जब भी ज़रूरत हो हम यहाँ हैं। 💚"
                   : "No problem! We'll check in again later. Take care! 💚";
          nextStep = "done";
        }
      } else if (step === "pain") {
        data.pain_level = parsed.pain_level ?? parseInt(messageBody) ?? 5;
        const q = lang === "te" ? "మీరు నేడు మీ మందులు తీసుకున్నారా? (అవును/కాదు)"
                : lang === "hi" ? "क्या आपने आज अपनी दवाइयाँ लीं? (हाँ/नहीं)"
                : "Have you taken your medicines today? (yes/no)";
        replyMsg = `2️⃣ ${q}`;
        nextStep = "medication";
      } else if (step === "medication") {
        data.medication_taken = parsed.medication_taken ?? YES;
        const q = lang === "te" ? "మీ గాయం ఎలా ఉంది?\n• Clean\n• Redness\n• Swelling\n• Discharge"
                : lang === "hi" ? "घाव कैसा है?\n• Clean\n• Redness\n• Swelling\n• Discharge"
                : "How does your wound look?\n• Clean ✅\n• Redness 🟡\n• Swelling 🟠\n• Discharge 🔴";
        replyMsg = `3️⃣ ${q}`;
        nextStep = "wound";
      } else if (step === "wound") {
        data.wound_condition = parsed.wound_condition ?? "Unknown";
        const q = lang === "te" ? "మీరు మొత్తంగా ఎలా అనుభవిస్తున్నారు?\n• Good\n• Fair\n• Poor"
                : lang === "hi" ? "आप कुल मिलाकर कैसा महसूस कर रहे हैं?\n• Good\n• Fair\n• Poor"
                : "How are you feeling overall?\n• Good 😊\n• Fair 😐\n• Poor 😔";
        replyMsg = `4️⃣ ${q}`;
        nextStep = "mood";
      } else if (step === "mood") {
        data.mood = parsed.mood ?? "Fair";
        nextStep = "done";

        // ── BUILD ANALYSIS using pain & mood ──────────────────────────────
        const painLevel  = data.pain_level ?? 5;
        const riskScore  = Math.min(10, Math.max(1, Math.round(painLevel * 0.7 + (data.mood === "Poor" ? 2 : data.mood === "Fair" ? 1 : 0))));
        const recScore   = Math.max(0, Math.min(100, 100 - riskScore * 8 + (data.medication_taken ? 10 : 0)));

        const analysis = {
          summary:        `Patient reported pain ${painLevel}/10, wound: ${data.wound_condition}, mood: ${data.mood}. Medication: ${data.medication_taken ? "taken" : "not taken"}.`,
          symptoms:       painLevel > 6 ? ["high pain", "monitoring required"] : [],
          risk_score:     riskScore,
          recommendation: riskScore >= 8 ? "Contact doctor immediately" : riskScore >= 5 ? "Monitor closely" : "Continue current care plan",
        };

        // ── SAVE CHECKIN ───────────────────────────────────────────────────
        const newScore  = Math.max(0, Math.min(100, recScore));
        let status      = "Stable", risk_level = "Low";
        if (riskScore >= 8) { status = "Critical"; risk_level = "High";   }
        else if (riskScore >= 5) { status = "Monitor"; risk_level = "Medium"; }

        const checkin = await Checkin.create({
          patient_id:       patient._id,
          message:          messageBody,
          source:           "WhatsApp",
          language:         lang,
          analysis,
          vitals:           { pain_level: painLevel },
          medication_taken: data.medication_taken ?? false,
          wound_condition:  data.wound_condition ?? "Unknown",
          mood:             data.mood,
        });

        const recent10   = await Checkin.find({ patient_id: patient._id }).sort({ created_at: -1 }).limit(10).lean();
        const adherence  = Math.round((recent10.filter(c => c.medication_taken).length / recent10.length) * 100);

        patient.status                   = status;
        patient.risk_level               = risk_level;
        patient.recovery_score           = newScore;
        patient.last_checkin_at          = new Date();
        patient.next_checkin_at          = calculateNextCheckin(patient.monitoring_frequency);
        patient.total_checkins           = (patient.total_checkins ?? 0) + 1;
        patient.medication_adherence_pct = adherence;
        patient.score_history.push({ score: newScore, recorded_at: new Date() });
        if (patient.score_history.length > 60) patient.score_history = patient.score_history.slice(-60);
        await patient.save();

        // ── BROADCAST to dashboard (live WebSocket update) ─────────────────
        broadcast({
          type:    "CHECKIN_RECEIVED",
          checkin,
          patient: patient.toObject(),
          alert:   riskScore >= 8 ? `🚨 ${patient.name} is in CRITICAL condition! Risk score: ${riskScore}/10` : null,
        });

        console.log(`[WA] Checkin saved for ${patient.name} — risk: ${riskScore}, status: ${status}`);

        // ── SEND SUMMARY BACK TO PATIENT ───────────────────────────────────
        const emoji = status === "Critical" ? "🚨" : status === "Monitor" ? "⚠️" : "✅";
        replyMsg = lang === "te"
          ? `${emoji} ధన్యవాదాలు ${patient.name} గారు!\n\nమీ చెక్-ఇన్ సేవ్ అయింది:\n📊 రికవరీ స్కోర్: ${newScore}/100\n🏥 స్థితి: ${status}\n\nతదుపరి చెక్-ఇన్: ${patient.monitoring_frequency}\n\nత్వరగా కోలుకోండి! 💚`
          : lang === "hi"
          ? `${emoji} धन्यवाद ${patient.name} जी!\n\nआपका चेक-इन सेव हो गया:\n📊 रिकवरी स्कोर: ${newScore}/100\n🏥 स्थिति: ${status}\n\nअगला चेक-इन: ${patient.monitoring_frequency}\n\nजल्दी स्वस्थ हों! 💚`
          : `${emoji} Thank you, ${patient.name}!\n\nYour check-in has been recorded:\n📊 Recovery Score: ${newScore}/100\n🏥 Status: ${status}\n💊 Medication: ${data.medication_taken ? "✅ Taken" : "❌ Not taken"}\n\nNext check-in: ${patient.monitoring_frequency}\n\nGet well soon! 💚`;

        if (riskScore >= 8) {
          replyMsg += `\n\n🚨 *Your symptoms suggest you need urgent attention. Please contact Dr. ${patient.doctor_assigned} or visit the hospital immediately.*`;
        }
      }

      // ── Update session ───────────────────────────────────────────────────
      // Reset to "idle" when done so next scheduled check-in starts fresh
      const finalStep = nextStep === "done" ? "idle" : nextStep;
      await WASession.findOneAndUpdate(
        { phone: toE164(patient.phone) },
        { step: finalStep, data, expires_at: addHours(new Date(), 24) },
        { upsert: true }
      );

      // ── Send reply to patient ─────────────────────────────────────────────
      if (replyMsg) {
        const result = await sendWhatsAppMessage(patient.phone, replyMsg);
        console.log(`[WA] Reply sent: ${result.success ? "✅" : "❌ " + result.error}`);
      }
    } catch (err) {
      console.error("[WA] Webhook error:", err);
    }
  });

  // Simulate check-in
  api.post("/simulate/check-in", requireAuth, async (_req, res) => {
    try {
      const patients = await Patient.find({ status: { $ne: "Discharged" } }).lean();
      if (!patients.length) { res.status(400).json({ error: "No patients to simulate" }); return; }
      const patient = patients[Math.floor(Math.random() * patients.length)];
      const picks = [
        { msg: "I feel great today, no pain at all.",           source: "WhatsApp", med: true,  mood: "Good" },
        { msg: "My incision is a bit red and itchy.",           source: "WhatsApp", med: true,  mood: "Fair" },
        { msg: "I have sharp pain in my leg and feel dizzy.",   source: "Call",     med: false, mood: "Poor" },
        { msg: "Feeling much better, medicines taken on time.", source: "WhatsApp", med: true,  mood: "Good" },
        { msg: "I have a slight fever of 100.2 F.",             source: "Call",     med: true,  mood: "Fair" },
        { msg: "The pain is around 7 out of 10 today.",         source: "WhatsApp", med: false, mood: "Poor" },
      ];
      const pick = picks[Math.floor(Math.random() * picks.length)];
      broadcast({ type: "SIMULATED_CHECKIN", patient_id: patient._id, message: pick.msg, source: pick.source, medication_taken: pick.med, mood: pick.mood });
      res.json({ success: true, patient_name: patient.name, message: pick.msg });
    } catch { res.status(500).json({ error: "Internal Server Error" }); }
  });

  // Stats
  api.get("/stats", requireAuth, async (_req, res) => {
    try {
      const [total, critical, monitor, stable, avgArr] = await Promise.all([
        Patient.countDocuments(),
        Patient.countDocuments({ status: "Critical" }),
        Patient.countDocuments({ status: "Monitor" }),
        Patient.countDocuments({ status: "Stable" }),
        Patient.aggregate([{ $group: { _id: null, avg: { $avg: "$recovery_score" } } }]),
      ]);
      res.json({ total, critical, monitor, stable, avg_recovery_score: Math.round(avgArr[0]?.avg ?? 0) });
    } catch { res.status(500).json({ error: "Internal Server Error" }); }
  });

  app.use("/api", api);

  // ── Check-in Scheduler ─────────────────────────────────────────────────────
  // Runs every 60 seconds — sends check-in to patients whose scheduled time has arrived
  setInterval(async () => {
    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}`;

    // Find all active patients
    const activePats = await Patient.find({ status: { $ne: "Discharged" } });

    for (const p of activePats) {
      const times = p.checkin_times?.length ? p.checkin_times : ["09:00"];

      // Check if current time matches any of this patient's check-in times (within same minute)
      const isDue = times.includes(nowHHMM);
      if (!isDue) continue;

      // Check if we already sent a check-in in the last 30 minutes (avoid duplicates)
      const thirtyMinsAgo = new Date(now.getTime() - 30 * 60 * 1000);
      if (p.last_checkin_at && p.last_checkin_at > thirtyMinsAgo) continue;

      const checkinMsg = buildCheckinMessage({ name: p.name, preferred_language: p.preferred_language });
      const waResult = await sendWhatsAppMessage(p.phone, checkinMsg);

      // Reset bot session so patient can answer fresh
      await WASession.findOneAndUpdate(
        { phone: toE164(p.phone) },
        { patient_id: p._id, step: "greeting", data: {}, expires_at: addHours(new Date(), 24) },
        { upsert: true }
      );

      await Patient.findByIdAndUpdate(p._id, {
        next_checkin_at: calculateNextCheckin(p.monitoring_frequency),
      });

      broadcast({
        type: "CHECKIN_DUE",
        patient: p.toObject(),
        message: checkinMsg,
        wa_sent: waResult.success,
      });

      console.log(`[Scheduler] Check-in sent to ${p.name} at ${nowHHMM}: ${waResult.success ? "✅" : "❌ " + waResult.error}`);
    }
  }, 60_000);

  // Reminder Scheduler — runs every 60 seconds, sends due tablet/activity/question reminders
  setInterval(async () => {
    const now  = new Date();
    const soon = new Date(now.getTime() + 60_000);
    const due  = await Reminder.find({ sent: false, scheduled_at: { $lte: soon } }).lean();

    for (const reminder of due) {
      const patient = await Patient.findById(reminder.patient_id).lean();
      if (!patient?.phone) continue;

      const msg    = buildReminderWAMessage(reminder as any, { name: patient.name, preferred_language: patient.preferred_language }, reminder._id.toString());
      const result = await sendWhatsAppMessage(patient.phone, msg);

      await Reminder.findByIdAndUpdate(reminder._id, { sent: true, sent_at: new Date(), wa_message_id: result.messageId });

      // Set session so next reply is treated as reminder response
      await WASession.findOneAndUpdate(
        { phone: toE164(patient.phone) },
        { patient_id: patient._id, step: "awaiting_reminder", data: {}, expires_at: addHours(new Date(), 2) },
        { upsert: true }
      );

      broadcast({ type: "REMINDER_SENT", patient_id: patient._id, reminder: { _id: reminder._id, type: reminder.type, label: reminder.label, scheduled_at: reminder.scheduled_at }, wa_sent: result.success });
      console.log(`[Reminder] ${reminder.type} "${reminder.label}" → ${patient.name}: ${result.success ? "✅" : "❌ " + result.error}`);
    }
  }, 60_000);

  wss.on("connection", ws => { clients.add(ws); ws.on("close", () => clients.delete(ws)); });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "dist", "index.html")));
  }

  const PORT = Number(process.env.PORT) || 3001;
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`\n✅  Kshema running  →  http://localhost:${PORT}`);
    console.log(`📦  MongoDB         →  ${MONGO_URI}`);
    console.log(`\n   Demo logins:`);
    console.log(`   admin@kshema.health   /  Admin@123`);
    console.log(`   doctor@kshema.health  /  Doctor@123`);
    console.log(`   nurse@kshema.health   /  Nurse@123\n`);
  });
}

startServer();
