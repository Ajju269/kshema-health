// ── MongoDB _id comes back as string from JSON ────────────────────────────────

export interface EmergencyContact {
  name:     string;
  phone:    string;
  relation: string;
}

export interface ScorePoint {
  score:       number;
  recorded_at: string;
}

export interface Patient {
  _id:              string;
  // Demographics
  name:             string;
  age:              number;
  gender:           'Male' | 'Female' | 'Other';
  phone:            string;
  emergency_contact?: EmergencyContact;
  address?:         string;
  preferred_language: 'en' | 'te' | 'hi';
  // Clinical
  surgery_type:     string;
  disease:          string;
  discharge_date:   string;
  doctor_assigned:  string;
  hospital:         string;
  ward?:            string;
  blood_group?:     string;
  allergies?:       string[];
  prescription_notes?: string;
  // Monitoring config
  monitoring_frequency: 'Every 6 Hours' | 'Twice Daily' | 'Daily' | 'Weekly';
  checkin_times:  string[];
  tablet_times:   string[];
  activity_times: string[];
  surgery_question_time: string;
  surgery_questions: { question: string; key: string }[];
  age_tier:         '18-50' | '51-64' | '65-74' | '75+';
  channel:          'WhatsApp' | 'Voice Note' | 'IVR Call';
  // Recovery state
  status:           'Stable' | 'Monitor' | 'Critical' | 'Discharged';
  risk_level:       'Low' | 'Medium' | 'High';
  recovery_score:   number;   // 0–100
  score_history?:   ScorePoint[];
  // Tracking
  last_checkin_at?:         string;
  next_checkin_at?:         string;
  total_checkins:           number;
  missed_checkins:          number;
  medication_adherence_pct: number;
  // Meta
  created_at: string;
  updated_at: string;
}

export interface CheckinVitals {
  pain_level?:   number;
  temperature?:  number;
  bp_systolic?:  number;
  bp_diastolic?: number;
  blood_sugar?:  number;
  oxygen_sats?:  number;
}

export interface AnalysisResult {
  summary:        string;
  symptoms:       string[];
  risk_score:     number;   // 1–10
  recommendation: string;
}

export interface Checkin {
  _id:              string;
  patient_id:       string;
  message:          string;
  source:           'WhatsApp' | 'Call' | 'IVR' | 'Manual';
  language:         string;
  analysis:         AnalysisResult;
  vitals?:          CheckinVitals;
  medication_taken: boolean;
  wound_condition:  'Clean' | 'Redness' | 'Swelling' | 'Discharge' | 'Unknown';
  mood?:            'Good' | 'Fair' | 'Poor';
  created_at:       string;
}
