// ════════════════════════════════════════════════════════════════════════════
//  LOCAL ANALYSIS — No Gemini / AI key needed
//  Pure keyword scoring of patient check-in messages
// ════════════════════════════════════════════════════════════════════════════
import { AnalysisResult } from "../types";

export async function analyzePatientResponse(
  message: string,
  _surgeryType: string
): Promise<AnalysisResult> {
  const msg = message.toLowerCase();

  const highRisk = /severe|emergency|can.t breathe|chest pain|heavy bleed|unconscious|faint|collapse|unbearable|\b(9|10)\b/.test(msg);
  const medRisk  = /\bpain\b|swelling|fever|redness|discharge|nausea|vomit|dizziness|infected|worse|\b[678]\b/.test(msg);
  const goodSign = /\bgood\b|fine|better|great|well|normal|okay|ok|improving|no pain|no fever|\b[123]\b/.test(msg);

  const risk_score = highRisk ? 8 : medRisk ? 5 : goodSign ? 2 : 4;

  const symptoms: string[] = [];
  if (/\bpain\b/.test(msg))          symptoms.push("pain reported");
  if (/fever|temperature/.test(msg)) symptoms.push("fever");
  if (/swelling|swollen/.test(msg))  symptoms.push("swelling");
  if (/redness|red/.test(msg))       symptoms.push("redness");
  if (/nausea|vomit/.test(msg))      symptoms.push("nausea/vomiting");
  if (/bleed/.test(msg))             symptoms.push("bleeding");
  if (/dizz/.test(msg))              symptoms.push("dizziness");

  const recommendation =
    risk_score >= 8 ? "Contact doctor immediately" :
    risk_score >= 5 ? "Monitor closely — follow up if worsens" :
    "Continue current care plan";

  return {
    summary: `Risk level ${risk_score}/10.`,
    symptoms,
    risk_score,
    recommendation,
  };
}
