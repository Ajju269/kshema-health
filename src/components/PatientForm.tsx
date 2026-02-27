import React, { useState } from 'react';
import {
  X, User, Phone, Stethoscope, Activity, Calendar, Building2,
  Droplets, AlertCircle, Globe, MapPin, Users, FileText,
  CheckCircle2, Loader2, ChevronRight, ChevronLeft, MessageCircle,
  ClipboardList, Clock,
} from 'lucide-react';

interface PatientFormProps {
  onClose:  () => void;
  onSubmit: (data: any) => Promise<{ ok: boolean; error?: string; patient?: any; wa_sent?: boolean }>;
}

const LANGUAGES    = [{ value: 'en', label: '🇬🇧 English' }, { value: 'te', label: '🇮🇳 Telugu' }, { value: 'hi', label: '🇮🇳 Hindi' }];
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const RELATIONS    = ['Spouse', 'Parent', 'Child', 'Sibling', 'Friend', 'Other'];

// ── Surgery catalogue with post-op questions ─────────────────────────────────
const SURGERY_CATALOGUE = [
  {
    name: "Total Knee Replacement",
    questions: [
      "Are you experiencing severe knee pain today?",
      "Is there swelling around the operated knee?",
      "Do you have fever above 100°F?",
      "Is there redness or warmth near the surgical site?",
      "Are you able to walk with walker support?",
      "Are you doing physiotherapy exercises daily?",
      "Is there any discharge from the wound?",
      "Are you taking medications as prescribed?",
    ],
  },
  {
    name: "Hip Replacement",
    questions: [
      "Are you experiencing hip pain while walking?",
      "Do you have swelling around the hip area?",
      "Are you able to stand without support?",
      "Do you feel instability in the hip joint?",
      "Are you avoiding bending beyond 90 degrees?",
      "Do you have fever or chills?",
      "Are you taking blood thinners regularly?",
    ],
  },
  {
    name: "Appendectomy",
    questions: [
      "Do you have abdominal pain today?",
      "Is there swelling near the incision site?",
      "Do you have nausea or vomiting?",
      "Are you passing stools normally?",
      "Do you have fever?",
      "Is the wound dry and clean?",
    ],
  },
  {
    name: "Gallbladder Removal (Cholecystectomy)",
    questions: [
      "Do you have abdominal pain after eating?",
      "Are you experiencing nausea?",
      "Do you have fever?",
      "Is there swelling at the incision site?",
      "Are you tolerating normal diet?",
      "Do you feel bloating or indigestion?",
    ],
  },
  {
    name: "C-Section (Cesarean Delivery)",
    questions: [
      "Is there pain at the incision site?",
      "Do you have excessive bleeding?",
      "Is the wound clean and dry?",
      "Do you have fever?",
      "Are you able to walk slowly?",
      "Are you breastfeeding comfortably?",
      "Do you feel dizziness or weakness?",
    ],
  },
  {
    name: "Cardiac Bypass Surgery",
    questions: [
      "Do you have chest pain?",
      "Are you experiencing shortness of breath?",
      "Is there swelling in legs?",
      "Are you monitoring blood pressure daily?",
      "Do you have fever?",
      "Is the chest incision healing properly?",
      "Are you taking heart medications regularly?",
    ],
  },
  {
    name: "Spinal Surgery",
    questions: [
      "Do you have back pain today?",
      "Is there numbness in legs?",
      "Are you able to walk without difficulty?",
      "Do you feel weakness in lower limbs?",
      "Is the surgical wound clean?",
      "Are you wearing support brace if advised?",
    ],
  },
  {
    name: "Hernia Repair",
    questions: [
      "Do you feel pain at the surgical site?",
      "Is there swelling or bulging?",
      "Do you have fever?",
      "Are you avoiding heavy lifting?",
      "Is the wound clean and dry?",
      "Are you passing urine and stools normally?",
    ],
  },
];
const TABS = [
  { key: 'personal',   label: 'Personal',   icon: '👤' },
  { key: 'clinical',   label: 'Clinical',   icon: '🏥' },
  { key: 'monitoring', label: 'Monitoring', icon: '📊' },
  { key: 'emergency',  label: 'Emergency',  icon: '🚨' },
] as const;
type TabKey = typeof TABS[number]['key'];

// ── Reusable field wrapper ────────────────────────────────────────────────────
function Field({ label, icon: Icon, required, children }: {
  label: string; icon?: any; required?: boolean; children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
        {Icon && <Icon size={13} className="text-blue-500" />}
        {label}
        {required && <span className="text-rose-400">*</span>}
      </label>
      {children}
    </div>
  );
}

const inp = "w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all";
const sel = inp + " appearance-none cursor-pointer";

// ── Validation per tab ────────────────────────────────────────────────────────
function validateTab(tab: TabKey, form: any): string | null {
  if (tab === 'personal') {
    if (!form.name.trim())  return 'Full Name is required.';
    if (!form.age || isNaN(parseInt(form.age))) return 'Age is required.';
    if (!form.phone.trim()) return 'Phone number is required.';
  }
  if (tab === 'clinical') {
    if (!form.surgery_type.trim()) return 'Surgery type is required.';
    if (!form.disease.trim())      return 'Diagnosis / disease is required.';
    if (!form.doctor_assigned.trim()) return 'Doctor name is required.';
  }
  return null;
}

export default function PatientForm({ onClose, onSubmit }: PatientFormProps) {
  const [tab,     setTab]     = useState<TabKey>('personal');
  const [saving,  setSaving]  = useState(false);
  const [saved,   setSaved]   = useState(false);
  const [waSent,  setWaSent]  = useState<boolean | null>(null);
  const [reminderCount, setReminderCount] = useState(0);
  const [error,   setError]   = useState('');
  const [tabError, setTabError] = useState('');

  const [form, setForm] = useState({
    name: '', age: '', gender: 'Male', phone: '', address: '', preferred_language: 'en',
    surgery_type: '', disease: '',
    discharge_date: new Date().toISOString().split('T')[0],
    doctor_assigned: '', hospital: 'Kshema General Hospital',
    ward: '', blood_group: '', allergies: '', prescription_notes: '',
    monitoring_frequency: 'Daily', risk_level: 'Low',
    checkin_times: '09:00',
    tablet_times: '08:00,14:00,20:00',
    activity_times: '07:00,17:00',
    surgery_question_time: '09:00',
    ec_name: '', ec_phone: '', ec_relation: 'Spouse',
  });

  const set = (k: string) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm(f => ({ ...f, [k]: e.target.value }));

  // ── Navigate between tabs with validation ─────────────────────────────────
  const goNext = () => {
    const err = validateTab(tab, form);
    if (err) { setTabError(err); return; }
    setTabError('');
    const idx = TABS.findIndex(t => t.key === tab);
    if (idx < TABS.length - 1) setTab(TABS[idx + 1].key);
  };
  const goBack = () => {
    setTabError('');
    const idx = TABS.findIndex(t => t.key === tab);
    if (idx > 0) setTab(TABS[idx - 1].key);
  };

  // ── Final submit → POST to /api/patients → MongoDB ────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setTabError('');

    // Final validation across all tabs
    for (const t of ['personal', 'clinical'] as TabKey[]) {
      const err = validateTab(t, form);
      if (err) { setTab(t); setTabError(err); return; }
    }

    setSaving(true);
    try {
      const result = await onSubmit({
        name:               form.name.trim(),
        age:                parseInt(form.age),
        gender:             form.gender,
        phone:              form.phone.trim(),
        address:            form.address.trim(),
        preferred_language: form.preferred_language,
        surgery_type:       form.surgery_type.trim(),
        disease:            form.disease.trim(),
        discharge_date:     form.discharge_date,
        doctor_assigned:    form.doctor_assigned.trim(),
        hospital:           form.hospital.trim(),
        ward:               form.ward.trim(),
        blood_group:        form.blood_group,
        allergies:          form.allergies,
        prescription_notes: form.prescription_notes.trim(),
        monitoring_frequency: form.monitoring_frequency,
        risk_level:         form.risk_level,
        checkin_times:      form.checkin_times.split(',').map((t:string) => t.trim()).filter(Boolean),
        tablet_times:       form.tablet_times.split(',').map((t:string) => t.trim()).filter(Boolean),
        activity_times:     form.activity_times.split(',').map((t:string) => t.trim()).filter(Boolean),
        surgery_question_time: form.surgery_question_time.trim() || '09:00',
        surgery_questions:  SURGERY_CATALOGUE.find(s => s.name === form.surgery_type)?.questions
                              .map((q, i) => ({ question: q, key: `q${i}` })) ?? [],
        emergency_contact:  form.ec_name.trim()
          ? { name: form.ec_name.trim(), phone: form.ec_phone.trim(), relation: form.ec_relation }
          : undefined,
      });

      if (result.ok) {
        setSaved(true);
        setWaSent(result.wa_sent ?? null);

        // Trigger reminder scheduling (no Gemini — uses stored patient data)
        const patientId = result.patient?._id;
        const token = localStorage.getItem('kshema_token') || '';
        if (patientId) {
          try {
            const r = await fetch(`/api/patients/${patientId}/discharge-summary`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({}),
            });
            if (r.ok) {
              const data = await r.json();
              setReminderCount(data.reminder_count || 0);
            }
          } catch (e) { console.error('Schedule error:', e); }
        }

        setTimeout(() => onClose(), 5000);
      } else {
        setError(result.error || 'Failed to save patient. Please try again.');
      }
    } catch {
      setError('Network error — could not reach server.');
    } finally {
      setSaving(false);
    }
  };

  const tabIdx = TABS.findIndex(t => t.key === tab);

  // ── Success state ─────────────────────────────────────────────────────────
  if (saved) {
    return (
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-3xl shadow-2xl p-8 flex flex-col items-center gap-4 animate-in zoom-in-95 duration-200 max-w-sm w-full">
          <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center">
            <CheckCircle2 size={32} className="text-emerald-600" />
          </div>
          <div className="text-center">
            <h3 className="text-xl font-black text-slate-900">Patient Registered!</h3>
            <p className="text-slate-500 text-sm mt-1"><strong>{form.name}</strong> saved to MongoDB</p>
          </div>

          {/* Step indicators */}
          <div className="w-full space-y-2.5">
            {/* WhatsApp welcome */}
            <div className={`flex items-center gap-3 p-3 rounded-xl border ${waSent === true ? 'bg-green-50 border-green-200' : waSent === false ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200'}`}>
              <span className="text-lg">{waSent === true ? '📲' : waSent === false ? '⚠️' : '⏳'}</span>
              <div className="flex-1 min-w-0">
                <p className={`text-xs font-bold ${waSent === true ? 'text-green-800' : waSent === false ? 'text-amber-800' : 'text-slate-600'}`}>
                  {waSent === true ? '✅ WhatsApp welcome + thank-you sent!' : waSent === false ? '⚠️ WhatsApp failed — check Twilio keys' : 'Sending WhatsApp…'}
                </p>
                <p className="text-xs text-slate-400 truncate">{form.phone}</p>
              </div>
              {waSent === true && <CheckCircle2 size={14} className="text-green-600 flex-shrink-0" />}
            </div>

            {/* Tablet reminders */}
            <div className="flex items-center gap-3 p-3 rounded-xl border bg-blue-50 border-blue-200">
              <span className="text-lg">💊</span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-blue-800">
                  {reminderCount > 0 ? `${reminderCount} reminders scheduled!` : 'Reminders scheduled'}
                </p>
                <p className="text-xs text-blue-600">
                  Tablets: {form.tablet_times} · Surgery questions: {form.surgery_question_time}
                </p>
              </div>
              <CheckCircle2 size={14} className="text-blue-600 flex-shrink-0" />
            </div>

            {/* Surgery questions */}
            {form.surgery_type && form.surgery_type !== '__other__' && (
              <div className="flex items-center gap-3 p-3 rounded-xl border bg-indigo-50 border-indigo-200">
                <span className="text-lg">🏥</span>
                <div className="flex-1">
                  <p className="text-xs font-bold text-indigo-800">Daily surgery recovery questions active</p>
                  <p className="text-xs text-indigo-600">Sent at {form.surgery_question_time} · Patient replies YES/NO to each</p>
                </div>
                <CheckCircle2 size={14} className="text-indigo-600 flex-shrink-0" />
              </div>
            )}

            {/* Recovery tracking */}
            <div className="flex items-center gap-3 p-3 rounded-xl border bg-violet-50 border-violet-200">
              <span className="text-lg">📊</span>
              <div className="flex-1">
                <p className="text-xs font-bold text-violet-800">Recovery dashboard active</p>
                <p className="text-xs text-violet-600">Score updates automatically as patient responds</p>
              </div>
              <CheckCircle2 size={14} className="text-violet-600 flex-shrink-0" />
            </div>
          </div>

          <p className="text-xs text-slate-400">Closing automatically…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">

        {/* ── Header ──────────────────────────────────────────────── */}
        <div className="px-7 pt-6 pb-0 border-b border-slate-100 flex-shrink-0">
          <div className="flex justify-between items-start mb-5">
            <div>
              <h3 className="text-xl font-bold text-slate-900">Register New Patient</h3>
              <p className="text-sm text-slate-500 mt-0.5">All details are saved directly to MongoDB</p>
            </div>
            <button type="button" onClick={onClose}
              className="p-2 hover:bg-slate-100 rounded-xl transition-colors">
              <X size={20} className="text-slate-500" />
            </button>
          </div>

          {/* Progress bar */}
          <div className="flex items-center gap-0 mb-0">
            {TABS.map((t, i) => {
              const done    = i < tabIdx;
              const current = i === tabIdx;
              return (
                <React.Fragment key={t.key}>
                  <button
                    type="button"
                    onClick={() => { setTabError(''); setTab(t.key); }}
                    className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-bold rounded-t-xl transition-all ${
                      current ? 'bg-blue-600 text-white'
                      : done   ? 'text-emerald-600 hover:bg-emerald-50'
                               : 'text-slate-400 hover:bg-slate-50'
                    }`}
                  >
                    <span>{done ? '✓' : t.icon}</span>
                    {t.label}
                  </button>
                  {i < TABS.length - 1 && (
                    <div className={`flex-1 h-0.5 mx-1 rounded ${i < tabIdx ? 'bg-emerald-400' : 'bg-slate-100'}`} />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* ── Form body ────────────────────────────────────────────── */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-7">

            {/* Error banner */}
            {(error || tabError) && (
              <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl px-4 py-3 mb-5 text-sm font-medium">
                <AlertCircle size={16} className="flex-shrink-0" />
                {error || tabError}
              </div>
            )}

            {/* ── PERSONAL ──────────────────────────────────────────── */}
            {tab === 'personal' && (
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <Field label="Full Name" icon={User} required>
                    <input required type="text" placeholder="e.g. Ravi Kumar"
                      value={form.name} onChange={set('name')} className={inp} />
                  </Field>
                </div>
                <Field label="Age" icon={Calendar} required>
                  <input required type="number" placeholder="52" min={1} max={120}
                    value={form.age} onChange={set('age')} className={inp} />
                </Field>
                <Field label="Gender">
                  <select value={form.gender} onChange={set('gender')} className={sel}>
                    <option>Male</option><option>Female</option><option>Other</option>
                  </select>
                </Field>
                <Field label="WhatsApp / Phone" icon={Phone} required>
                  <input required type="tel" placeholder="+91 98765 43210"
                    value={form.phone} onChange={set('phone')} className={inp} />
                </Field>
                <Field label="Preferred Language" icon={Globe}>
                  <select value={form.preferred_language} onChange={set('preferred_language')} className={sel}>
                    {LANGUAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
                  </select>
                </Field>
                <div className="col-span-2">
                  <Field label="Home Address" icon={MapPin}>
                    <input type="text" placeholder="123, MG Road, Hyderabad, Telangana"
                      value={form.address} onChange={set('address')} className={inp} />
                  </Field>
                </div>
                <div className="col-span-2 p-3.5 bg-blue-50 rounded-2xl border border-blue-100 text-xs text-blue-600">
                  <strong>💡 Language tip:</strong> All check-in messages will be sent to the patient in their preferred language via WhatsApp or IVR call.
                </div>
              </div>
            )}

            {/* ── CLINICAL ──────────────────────────────────────────── */}
            {tab === 'clinical' && (
              <div className="grid grid-cols-2 gap-4">

                {/* Surgery dropdown */}
                <Field label="Surgery / Procedure" icon={Stethoscope} required>
                  <select
                    required
                    value={form.surgery_type}
                    onChange={e => setForm(f => ({ ...f, surgery_type: e.target.value }))}
                    className={sel}
                  >
                    <option value="">— Select Surgery Type —</option>
                    {SURGERY_CATALOGUE.map(s => (
                      <option key={s.name} value={s.name}>{s.name}</option>
                    ))}
                    <option value="__other__">Other (type below)</option>
                  </select>
                </Field>

                <Field label="Disease / Diagnosis" icon={Activity} required>
                  <input required type="text" placeholder="e.g. Osteoarthritis"
                    value={form.disease} onChange={set('disease')} className={inp} />
                </Field>

                {/* If "Other" selected, show free-text input */}
                {form.surgery_type === '__other__' && (
                  <div className="col-span-2">
                    <Field label="Specify Surgery Name" icon={Stethoscope} required>
                      <input required type="text" placeholder="e.g. Thyroid Surgery"
                        value={form.disease} onChange={e => setForm(f => ({ ...f, surgery_type: e.target.value }))}
                        className={inp} />
                    </Field>
                  </div>
                )}

                {/* Surgery questions preview */}
                {form.surgery_type && form.surgery_type !== '__other__' && (() => {
                  const qs = SURGERY_CATALOGUE.find(s => s.name === form.surgery_type)?.questions ?? [];
                  return (
                    <div className="col-span-2 bg-indigo-50 border border-indigo-200 rounded-2xl p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <ClipboardList size={15} className="text-indigo-600" />
                        <p className="text-xs font-bold text-indigo-700 uppercase tracking-wider">
                          {qs.length} Daily Recovery Questions — Asked via WhatsApp
                        </p>
                      </div>
                      <div className="space-y-1.5">
                        {qs.map((q, i) => (
                          <div key={i} className="flex items-start gap-2.5 bg-white rounded-xl px-3 py-2 border border-indigo-100">
                            <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-600 text-[10px] font-black flex items-center justify-center flex-shrink-0 mt-0.5">{i+1}</span>
                            <p className="text-xs text-slate-700 leading-snug">{q}</p>
                            <div className="ml-auto flex gap-1 flex-shrink-0">
                              <span className="text-[10px] font-bold px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded">YES</span>
                              <span className="text-[10px] font-bold px-1.5 py-0.5 bg-rose-100 text-rose-600 rounded">NO</span>
                            </div>
                          </div>
                        ))}
                      </div>
                      <p className="text-[11px] text-indigo-500 mt-2.5 flex items-center gap-1">
                        <Clock size={11} /> Patient answers YES/NO to each question daily — responses update the dashboard
                      </p>
                    </div>
                  );
                })()}
                <Field label="Discharge Date" icon={Calendar}>
                  <input type="date" value={form.discharge_date} onChange={set('discharge_date')} className={inp} />
                </Field>
                <Field label="Blood Group" icon={Droplets}>
                  <select value={form.blood_group} onChange={set('blood_group')} className={sel}>
                    <option value="">Not Known</option>
                    {BLOOD_GROUPS.map(g => <option key={g}>{g}</option>)}
                  </select>
                </Field>
                <Field label="Doctor Assigned" icon={User} required>
                  <input required type="text" placeholder="Dr. Sarah Smith"
                    value={form.doctor_assigned} onChange={set('doctor_assigned')} className={inp} />
                </Field>
                <Field label="Hospital" icon={Building2}>
                  <input type="text" placeholder="Kshema General Hospital"
                    value={form.hospital} onChange={set('hospital')} className={inp} />
                </Field>
                <Field label="Ward / Room No.">
                  <input type="text" placeholder="Ward 4B / Room 204"
                    value={form.ward} onChange={set('ward')} className={inp} />
                </Field>
                <Field label="Allergies" icon={AlertCircle}>
                  <input type="text" placeholder="Penicillin, Sulpha drugs"
                    value={form.allergies} onChange={set('allergies')} className={inp} />
                </Field>
                <div className="col-span-2">
                  <Field label="Tablet Names (for WhatsApp reminders)" icon={FileText}>
                    <textarea rows={2}
                      placeholder="e.g. Amoxicillin 500mg, Paracetamol 650mg, Pantoprazole 40mg"
                      value={form.prescription_notes} onChange={set('prescription_notes')}
                      className={inp + " resize-none"} />
                    <p className="text-xs text-slate-400 mt-1">These names appear in morning/evening WhatsApp tablet reminders. Separate by comma.</p>
                  </Field>
                </div>
              </div>
            )}

            {/* ── MONITORING ────────────────────────────────────────── */}
            {tab === 'monitoring' && (
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 p-4 bg-blue-50 rounded-2xl border border-blue-100">
                  <p className="text-xs font-bold text-blue-700 mb-1.5">📱 Communication channel is auto-set from age</p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {[
                      { tier: '18–50', ch: 'Rich WhatsApp', icon: '💬' },
                      { tier: '51–64', ch: 'Simplified WA', icon: '📱' },
                      { tier: '65–74', ch: 'Voice Note',    icon: '🔊' },
                      { tier: '75+',   ch: 'IVR Phone Call',icon: '📞' },
                    ].map(r => (
                      <div key={r.tier} className={`flex items-center gap-2 p-2 rounded-xl border ${
                        form.age && (
                          (r.tier === '18–50' && parseInt(form.age) < 51) ||
                          (r.tier === '51–64' && parseInt(form.age) >= 51 && parseInt(form.age) < 65) ||
                          (r.tier === '65–74' && parseInt(form.age) >= 65 && parseInt(form.age) < 75) ||
                          (r.tier === '75+'   && parseInt(form.age) >= 75)
                        ) ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-blue-100 text-blue-700'
                      }`}>
                        <span>{r.icon}</span>
                        <div>
                          <div className="font-bold">{r.tier}</div>
                          <div className="opacity-80">{r.ch}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <Field label="Check-in Frequency">
                  <select value={form.monitoring_frequency} onChange={e => {
                    const freq = e.target.value;
                    const defaults: Record<string, string> = {
                      'Every 6 Hours': '06:00,12:00,18:00,00:00',
                      'Twice Daily':   '09:00,21:00',
                      'Daily':         '09:00',
                      'Weekly':        '09:00',
                    };
                    setForm(f => ({ ...f, monitoring_frequency: freq, checkin_times: defaults[freq] || '09:00' }));
                  }} className={sel}>
                    <option>Every 6 Hours</option>
                    <option>Twice Daily</option>
                    <option>Daily</option>
                    <option>Weekly</option>
                  </select>
                </Field>
                <Field label="Initial Risk Level">
                  <select value={form.risk_level} onChange={set('risk_level')} className={sel}>
                    <option>Low</option>
                    <option>Medium</option>
                    <option>High</option>
                  </select>
                </Field>

                {/* ── Reminder Times ──────────────────────────────────── */}
                <div className="col-span-2 p-4 bg-emerald-50 rounded-2xl border border-emerald-100">
                  <p className="text-xs font-bold text-emerald-700 mb-3">⏰ WhatsApp Message Times (24h format, comma-separated)</p>
                  <div className="grid grid-cols-1 gap-3">
                    <Field label="📅 Check-in Times" icon={undefined}>
                      <input type="text" placeholder="09:00 or 09:00,21:00"
                        value={form.checkin_times} onChange={set('checkin_times')} className={inp} />
                      <p className="text-xs text-emerald-600 mt-1">When to send the daily health check-in message</p>
                    </Field>
                    <Field label="💊 Tablet Reminder Times" icon={undefined}>
                      <input type="text" placeholder="08:00,14:00,20:00"
                        value={form.tablet_times} onChange={set('tablet_times')} className={inp} />
                      <p className="text-xs text-emerald-600 mt-1">When to remind patient to take medicines</p>
                    </Field>
                    <Field label="🏃 Activity Reminder Times" icon={undefined}>
                      <input type="text" placeholder="07:00,17:00"
                        value={form.activity_times} onChange={set('activity_times')} className={inp} />
                      <p className="text-xs text-emerald-600 mt-1">When to remind patient to do physical activities</p>
                    </Field>
                    <Field label="🏥 Surgery Recovery Questions Time" icon={undefined}>
                      <input type="text" placeholder="09:00"
                        value={form.surgery_question_time} onChange={set('surgery_question_time')} className={inp} />
                      <p className="text-xs text-emerald-600 mt-1">
                        Daily time to ask the {SURGERY_CATALOGUE.find(s => s.name === form.surgery_type)?.questions.length ?? '—'} surgery-specific YES/NO questions
                        {form.surgery_type && form.surgery_type !== '__other__' ? ` for ${form.surgery_type}` : ''}
                      </p>
                    </Field>
                  </div>
                </div>

                <div className="col-span-2 mt-1">
                  <p className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-3">Recovery Score Weights</p>
                  <div className="space-y-2">
                    {[
                      { label: 'Pain / Risk Level',    pct: 35, color: 'bg-rose-400'    },
                      { label: 'Medication Adherence', pct: 25, color: 'bg-blue-500'    },
                      { label: 'Sleep / Mood',          pct: 15, color: 'bg-violet-400'  },
                      { label: 'Appetite',              pct: 15, color: 'bg-amber-400'   },
                      { label: 'No Warning Signs',      pct: 10, color: 'bg-emerald-500' },
                    ].map(s => (
                      <div key={s.label} className="flex items-center gap-3">
                        <div className="w-36 text-xs text-slate-600 font-medium">{s.label}</div>
                        <div className="flex-1 bg-slate-100 rounded-full h-1.5">
                          <div className={`h-1.5 rounded-full ${s.color}`} style={{ width: `${s.pct}%` }} />
                        </div>
                        <div className="w-8 text-xs font-bold text-slate-500 text-right">{s.pct}%</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ── EMERGENCY ─────────────────────────────────────────── */}
            {tab === 'emergency' && (
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 p-4 bg-amber-50 rounded-2xl border border-amber-100">
                  <p className="text-xs font-bold text-amber-700 mb-1">⚡ Emergency Contact (Optional)</p>
                  <p className="text-sm text-amber-600 leading-relaxed">
                    If the patient misses check-ins or triggers a critical alert, this person receives
                    an automatic notification in the patient's preferred language.
                  </p>
                </div>
                <Field label="Contact Name" icon={Users}>
                  <input type="text" placeholder="Sita Kumar"
                    value={form.ec_name} onChange={set('ec_name')} className={inp} />
                </Field>
                <Field label="Relation">
                  <select value={form.ec_relation} onChange={set('ec_relation')} className={sel}>
                    {RELATIONS.map(r => <option key={r}>{r}</option>)}
                  </select>
                </Field>
                <div className="col-span-2">
                  <Field label="Emergency Contact Phone" icon={Phone}>
                    <input type="tel" placeholder="+91 99887 76655"
                      value={form.ec_phone} onChange={set('ec_phone')} className={inp} />
                  </Field>
                </div>

                {/* Review summary before save */}
                <div className="col-span-2 mt-2 p-4 bg-slate-50 rounded-2xl border border-slate-200">
                  <p className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-3">📋 Review Before Saving</p>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
                    {[
                      { label: 'Name',       val: form.name          },
                      { label: 'Age',        val: form.age ? `${form.age} yrs` : '–' },
                      { label: 'Phone',      val: form.phone         },
                      { label: 'Language',   val: LANGUAGES.find(l => l.value === form.preferred_language)?.label },
                      { label: 'Surgery',    val: form.surgery_type  },
                      { label: 'Diagnosis',  val: form.disease       },
                      { label: 'Doctor',     val: form.doctor_assigned },
                      { label: 'Frequency',     val: form.monitoring_frequency },
                      { label: 'Check-in Times', val: form.checkin_times },
                      { label: 'Tablet Times',   val: form.tablet_times  },
                      { label: 'Surgery Qs at',  val: form.surgery_question_time },
                      { label: 'Risk Level',     val: form.risk_level    },
                      { label: 'Hospital',       val: form.hospital      },
                    ].map(r => (
                      <div key={r.label} className="flex gap-2">
                        <span className="text-slate-400 font-medium w-20 flex-shrink-0">{r.label}:</span>
                        <span className="text-slate-700 font-semibold truncate">{r.val || '—'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ── Footer nav ─────────────────────────────────────────── */}
          <div className="px-7 pb-6 pt-4 flex gap-3 border-t border-slate-100 flex-shrink-0 bg-white">
            {tabIdx > 0 && (
              <button type="button" onClick={goBack}
                className="flex items-center gap-1.5 px-5 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition-colors text-sm">
                <ChevronLeft size={16} /> Back
              </button>
            )}

            {tab !== 'emergency' ? (
              <button type="button" onClick={goNext}
                className="flex-1 flex items-center justify-center gap-1.5 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors text-sm shadow-lg shadow-blue-200">
                Next <ChevronRight size={16} />
              </button>
            ) : (
              <>
                <button type="button" onClick={onClose}
                  className="px-5 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition-colors text-sm">
                  Cancel
                </button>
                <button type="submit" disabled={saving}
                  className="flex-1 flex items-center justify-center gap-2 py-3 bg-emerald-600 disabled:bg-emerald-400 text-white font-bold rounded-xl hover:bg-emerald-700 transition-colors text-sm shadow-lg shadow-emerald-200">
                  {saving
                    ? <><Loader2 size={17} className="animate-spin" /> Saving to MongoDB…</>
                    : <><CheckCircle2 size={17} /> Save Patient to MongoDB</>
                  }
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
