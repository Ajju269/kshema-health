// ════════════════════════════════════════════════════════════════════════════
//  STUB — dischargeExtractor is no longer used.
//  Surgery questions come from SURGERY_CATALOGUE in PatientForm.
//  Tablet reminders use patient.prescription_notes (plain text).
//  No Gemini / AI key needed.
// ════════════════════════════════════════════════════════════════════════════

export interface TabletSchedule {
  name: string; times: string[]; with_food: boolean; duration_days: number; notes?: string;
}
export interface PhysicalActivity {
  name: string; times: string[]; frequency: string; restrictions?: string;
}
export interface SurgeryCheckinQuestion {
  question: string; key: string;
}
export interface DischargeExtract {
  tablets: TabletSchedule[]; physical_activities: PhysicalActivity[];
  surgery_questions: SurgeryCheckinQuestion[]; raw_summary: string;
}

// These are never called — kept only so old import sites don't crash if any slip through
export async function extractFromDischarge(): Promise<DischargeExtract> {
  return { tablets: [], physical_activities: [], surgery_questions: [], raw_summary: "" };
}
export async function extractFromText(): Promise<DischargeExtract> {
  return { tablets: [], physical_activities: [], surgery_questions: [], raw_summary: "" };
}
export async function evaluateRecovery(): Promise<any> {
  return { new_score: 70, risk_score: 3, status: "Stable", summary: "", recommendations: [] };
}
