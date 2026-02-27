// ════════════════════════════════════════════════════════════════════════════
//  WHATSAPP SENDER — supports Twilio, Meta Cloud API, 360dialog / Wati
//  Set WHATSAPP_PROVIDER in .env.local to: "twilio" | "meta" | "360dialog"
// ════════════════════════════════════════════════════════════════════════════

export type WAProvider = "twilio" | "meta" | "360dialog";

interface SendResult { success: boolean; messageId?: string; error?: string }

// ── normalise phone to E.164 ──────────────────────────────────────────────────
export function toE164(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) return `+91${digits.slice(1)}`;
  if (!digits.startsWith("91") && digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
}

// ── build multilingual message texts ─────────────────────────────────────────
export function buildWelcomeMessage(patient: {
  name: string; surgery_type: string; doctor_assigned: string;
  monitoring_frequency: string; preferred_language: string;
}): string {
  const { name, surgery_type, doctor_assigned, monitoring_frequency, preferred_language } = patient;
  if (preferred_language === "te") {
    return `నమస్కారం ${name} గారు! 👋\n\n*క్షేమ హాస్పిటల్* నుండి స్వాగతం.\n\nమీ *${surgery_type}* శస్త్రచికిత్స తర్వాత మీరు చేరారు. డాక్టర్ *${doctor_assigned}* మీ కోసం ${monitoring_frequency} చెక్-ఇన్‌లు నిర్ణయించారు.\n\nమీ కోలుకోవడాన్ని ట్రాక్ చేయడానికి మేము కొన్ని ప్రశ్నలు అడగాలనుకుంటున్నాం.\n\n*అర్థమైందా?* దయచేసి అవును లేదా కాదు అని టైప్ చేయండి.`;
  }
  if (preferred_language === "hi") {
    return `नमस्ते ${name} जी! 👋\n\n*क्षेमा हॉस्पिटल* से आपका स्वागत है।\n\nआपकी *${surgery_type}* सर्जरी के बाद आप यहाँ हैं। डॉ. *${doctor_assigned}* ने आपके लिए ${monitoring_frequency} चेक-इन तय किए हैं।\n\nआपकी रिकवरी ट्रैक करने के लिए हम कुछ सवाल पूछना चाहते हैं।\n\n*समझ आया?* कृपया हाँ या नहीं टाइप करें।`;
  }
  return `Hello ${name}! 👋\n\nWelcome from *Kshema Hospital*.\n\nFollowing your *${surgery_type}*, Dr. *${doctor_assigned}* has set up ${monitoring_frequency} check-ins for your recovery.\n\nWe'd like to ask you a few quick questions to track your recovery.\n\n*Reply YES to begin or NO to skip.*`;
}

export function buildCheckinMessage(patient: { name: string; preferred_language: string }): string {
  const { name, preferred_language } = patient;
  if (preferred_language === "te") {
    return `నమస్కారం ${name} గారు! 🏥\n\nమీ రోజువారీ చెక్-ఇన్ సమయం. దయచేసి ఈ ప్రశ్నలకు సమాధానం ఇవ్వండి:\n\n1️⃣ నొప్పి స్థాయి (1-10)?\n2️⃣ మందులు తీసుకున్నారా? (అవును/కాదు)\n3️⃣ గాయం ఎలా ఉంది? (Clean/Redness/Swelling)\n4️⃣ మీరు ఎలా అనుభవిస్తున్నారు? (Good/Fair/Poor)`;
  }
  if (preferred_language === "hi") {
    return `नमस्ते ${name} जी! 🏥\n\nआपके दैनिक चेक-इन का समय है। कृपया इन सवालों का जवाब दें:\n\n1️⃣ दर्द का स्तर (1-10)?\n2️⃣ दवाइयाँ लीं? (हाँ/नहीं)\n3️⃣ घाव कैसा है? (Clean/Redness/Swelling)\n4️⃣ आप कैसा महसूस कर रहे हैं? (Good/Fair/Poor)`;
  }
  return `Hello ${name}! 🏥\n\nTime for your daily check-in from Kshema Hospital.\n\nPlease reply with:\n1️⃣ Pain level (1-10)?\n2️⃣ Medicines taken? (yes/no)\n3️⃣ Wound condition? (clean/red/swollen)\n4️⃣ How are you feeling? (good/fair/poor)`;
}

export function buildReminderMessage(patient: { name: string; preferred_language: string; prescription_notes?: string }): string {
  const { name, preferred_language, prescription_notes } = patient;
  const notes = prescription_notes ? `\n\n📋 *Reminder:* ${prescription_notes}` : "";
  if (preferred_language === "te") {
    return `⏰ ${name} గారు, మీ మందులు సమయానికి తీసుకోవాలని గుర్తుచేస్తున్నాం!${notes}`;
  }
  if (preferred_language === "hi") {
    return `⏰ ${name} जी, समय पर दवाई लेने की याद दिला रहे हैं!${notes}`;
  }
  return `⏰ Hi ${name}! This is your medication reminder from Kshema Hospital. Please take your medicines on time.${notes}`;
}

// ════════════════════════════════════════════════════════════════════════════
//  TWILIO sender
// ════════════════════════════════════════════════════════════════════════════
async function sendViaTwilio(to: string, body: string): Promise<SendResult> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID!;
  const authToken  = process.env.TWILIO_AUTH_TOKEN!;
  const from       = process.env.TWILIO_WHATSAPP_FROM!; // e.g. whatsapp:+14155238886

  const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
  const params = new URLSearchParams({
    From: from.startsWith("whatsapp:") ? from : `whatsapp:${from}`,
    To:   `whatsapp:${to}`,
    Body: body,
  });

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type":  "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
    },
    body: params.toString(),
  });

  const data = await res.json() as any;
  if (res.ok) return { success: true, messageId: data.sid };
  return { success: false, error: data.message || JSON.stringify(data) };
}

// ════════════════════════════════════════════════════════════════════════════
//  META CLOUD API sender
// ════════════════════════════════════════════════════════════════════════════
async function sendViaMeta(to: string, body: string): Promise<SendResult> {
  const token   = process.env.META_ACCESS_TOKEN!;
  const phoneId = process.env.META_PHONE_NUMBER_ID!;

  const res = await fetch(`https://graph.facebook.com/v18.0/${phoneId}/messages`, {
    method: "POST",
    headers: {
      "Content-Type":  "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body },
    }),
  });

  const data = await res.json() as any;
  if (res.ok && data.messages?.[0]?.id) return { success: true, messageId: data.messages[0].id };
  return { success: false, error: data.error?.message || JSON.stringify(data) };
}

// ════════════════════════════════════════════════════════════════════════════
//  360DIALOG / WATI / AISENSY sender (same Cloud API wrapper)
// ════════════════════════════════════════════════════════════════════════════
async function sendVia360(to: string, body: string): Promise<SendResult> {
  const apiKey   = process.env.DIALOG360_API_KEY!;
  const endpoint = process.env.DIALOG360_ENDPOINT || "https://waba.360dialog.io/v1/messages";

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "D360-API-KEY": apiKey,
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body },
    }),
  });

  const data = await res.json() as any;
  if (res.ok) return { success: true, messageId: data.messages?.[0]?.id };
  return { success: false, error: data.meta?.developer_message || JSON.stringify(data) };
}

// ════════════════════════════════════════════════════════════════════════════
//  MAIN SEND FUNCTION — auto-selects provider from env
// ════════════════════════════════════════════════════════════════════════════
export async function sendWhatsAppMessage(phone: string, message: string): Promise<SendResult> {
  const provider = (process.env.WHATSAPP_PROVIDER || "twilio") as WAProvider;
  const e164     = toE164(phone);

  console.log(`[WA] Sending via ${provider} to ${e164}`);

  try {
    switch (provider) {
      case "meta":      return await sendViaMeta(e164, message);
      case "360dialog": return await sendVia360(e164, message);
      case "twilio":
      default:          return await sendViaTwilio(e164, message);
    }
  } catch (err: any) {
    console.error("[WA] Send error:", err.message);
    return { success: false, error: err.message };
  }
}

// ════════════════════════════════════════════════════════════════════════════
//  PARSE INBOUND PATIENT REPLY → structured checkin data
// ════════════════════════════════════════════════════════════════════════════
export function parsePatientReply(message: string): {
  pain_level?: number;
  medication_taken?: boolean;
  wound_condition?: string;
  mood?: string;
  raw: string;
} {
  const msg = message.toLowerCase().trim();
  const result: ReturnType<typeof parsePatientReply> = { raw: message };

  // Pain level: look for a number 1-10
  const painMatch = msg.match(/\b([1-9]|10)\b/);
  if (painMatch) result.pain_level = parseInt(painMatch[1]);

  // Medication
  if (/\b(yes|haan|ha|avunu|took|taken|liya|leya)\b/.test(msg)) result.medication_taken = true;
  if (/\b(no|nahi|nai|ledu|not taken|haven't)\b/.test(msg)) result.medication_taken = false;

  // Wound
  if (/clean|normal|fine|theek|clean/.test(msg)) result.wound_condition = "Clean";
  else if (/red|redness|lali/.test(msg)) result.wound_condition = "Redness";
  else if (/swoll|swell|sujan/.test(msg)) result.wound_condition = "Swelling";
  else if (/pus|discharge|oozing/.test(msg)) result.wound_condition = "Discharge";

  // Mood
  if (/great|good|better|well|theek|badhiya|bagundi/.test(msg)) result.mood = "Good";
  else if (/fair|okay|ok|thoda|kuchh|maa-maa/.test(msg)) result.mood = "Fair";
  else if (/bad|poor|worse|bura|chinda|bust/.test(msg)) result.mood = "Poor";

  return result;
}
