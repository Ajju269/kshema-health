import React from 'react';
import { Patient, Checkin, AnalysisResult } from '../types';
import {
  MessageSquare, Phone, Brain, AlertTriangle, CheckCircle2, X,
  Activity, Thermometer, Heart, Droplets, Wind, Pill, Bandage,
  Smile, Meh, Frown, TrendingUp, TrendingDown, Minus,
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)); }

interface ConversationViewerProps {
  patient:  Patient;
  checkins: Checkin[];
  onClose:  () => void;
}

const LANG_LABEL: Record<string, string> = { en: '🇬🇧 EN', te: '🇮🇳 TE', hi: '🇮🇳 HI' };

function RiskDots({ score }: { score: number }) {
  return (
    <div className="flex gap-0.5">
      {[...Array(10)].map((_, i) => (
        <div key={i} className={cn(
          "w-2 h-2 rounded-full",
          i < score
            ? score > 7 ? "bg-rose-500" : score > 4 ? "bg-amber-500" : "bg-emerald-500"
            : "bg-slate-200"
        )} />
      ))}
    </div>
  );
}

function VitalBadge({ icon: Icon, label, value, unit }: { icon: any; label: string; value?: number; unit: string }) {
  if (!value) return null;
  return (
    <div className="flex items-center gap-1.5 bg-white border border-slate-100 rounded-xl px-2.5 py-1.5 shadow-sm">
      <Icon size={13} className="text-blue-500" />
      <span className="text-[10px] text-slate-500 font-medium">{label}</span>
      <span className="text-xs font-bold text-slate-900">{value}<span className="text-[9px] font-normal text-slate-400 ml-0.5">{unit}</span></span>
    </div>
  );
}

function MoodIcon({ mood }: { mood?: string }) {
  if (mood === 'Good')  return <Smile  size={14} className="text-emerald-500" />;
  if (mood === 'Fair')  return <Meh    size={14} className="text-amber-500"   />;
  if (mood === 'Poor')  return <Frown  size={14} className="text-rose-500"    />;
  return null;
}

export default function ConversationViewer({ patient, checkins, onClose }: ConversationViewerProps) {
  // Compute trend: compare latest score vs previous
  const scores    = checkins.map(c => c.analysis.risk_score);
  const latestRisk = scores[0] ?? 5;
  const prevRisk   = scores[1];
  const trend      = prevRisk == null ? 'flat'
                   : latestRisk < prevRisk ? 'improving'
                   : latestRisk > prevRisk ? 'worsening' : 'flat';

  return (
    <div className="fixed inset-y-0 right-0 w-full max-w-lg bg-white shadow-2xl z-50 flex flex-col animate-in slide-in-from-right duration-300">

      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="p-5 border-b border-slate-100 bg-slate-50/50">
        <div className="flex justify-between items-start">
          <div className="flex items-center gap-3">
            <div className={cn(
              "w-12 h-12 rounded-2xl flex items-center justify-center text-white font-bold text-lg shadow-lg",
              patient.status === 'Critical' ? "bg-rose-500" :
              patient.status === 'Monitor'  ? "bg-amber-500" : "bg-blue-600"
            )}>
              {patient.name.split(' ').map(n => n[0]).join('').slice(0,2)}
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{patient.name}</h3>
              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                <span className="text-xs text-slate-500">{patient.surgery_type}</span>
                <span className="text-slate-300">·</span>
                <span className={cn(
                  "text-[10px] font-bold px-2 py-0.5 rounded-full",
                  patient.status === 'Stable'   && "bg-emerald-100 text-emerald-700",
                  patient.status === 'Monitor'  && "bg-amber-100   text-amber-700",
                  patient.status === 'Critical' && "bg-rose-100    text-rose-700 animate-pulse",
                )}>
                  {patient.status}
                </span>
                <span className="text-[10px] text-slate-400 font-medium">{LANG_LABEL[patient.preferred_language] ?? 'EN'}</span>
              </div>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-200 rounded-xl transition-colors">
            <X size={18} className="text-slate-500" />
          </button>
        </div>

        {/* Recovery score bar */}
        <div className="mt-4">
          <div className="flex justify-between items-center mb-1.5">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Recovery Score</span>
            <div className="flex items-center gap-1.5">
              {trend === 'improving' && <TrendingUp  size={13} className="text-emerald-500" />}
              {trend === 'worsening' && <TrendingDown size={13} className="text-rose-500" />}
              {trend === 'flat'      && <Minus        size={13} className="text-slate-400" />}
              <span className={cn(
                "text-sm font-black",
                patient.recovery_score >= 70 ? "text-emerald-600" :
                patient.recovery_score >= 45 ? "text-amber-600"   : "text-rose-600"
              )}>
                {patient.recovery_score}/100
              </span>
            </div>
          </div>
          <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-700",
                patient.recovery_score >= 70 ? "bg-emerald-500" :
                patient.recovery_score >= 45 ? "bg-amber-500"   : "bg-rose-500"
              )}
              style={{ width: `${patient.recovery_score}%` }}
            />
          </div>
          <div className="flex justify-between mt-1.5 text-[10px] text-slate-400 font-medium">
            <span>Total check-ins: {patient.total_checkins}</span>
            <span>Adherence: {patient.medication_adherence_pct}%</span>
          </div>
        </div>
      </div>

      {/* ── Check-in feed ───────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6 bg-slate-50/30">
        {checkins.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-16">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center text-slate-400 mb-4">
              <MessageSquare size={28} />
            </div>
            <h4 className="font-bold text-slate-900 mb-1">No check-ins yet</h4>
            <p className="text-sm text-slate-500 max-w-xs">
              The patient hasn't responded yet. Next check-in scheduled via {patient.channel}.
            </p>
          </div>
        ) : checkins.map((c) => (
          <div key={c._id} className="space-y-3">

            {/* Patient message bubble */}
            <div className="flex items-start gap-2.5">
              <div className={cn(
                "p-1.5 rounded-lg flex-shrink-0 mt-0.5",
                c.source === 'WhatsApp' ? "bg-emerald-100" :
                c.source === 'Call'     ? "bg-blue-100"    :
                c.source === 'IVR'      ? "bg-violet-100"  : "bg-slate-100"
              )}>
                {c.source === 'WhatsApp' ? <MessageSquare size={14} className="text-emerald-600" /> :
                 c.source === 'Call'     ? <Phone         size={14} className="text-blue-600"    /> :
                                          <Activity      size={14} className="text-violet-600"  />}
              </div>
              <div className="flex-1">
                <div className="bg-white p-3.5 rounded-2xl rounded-tl-none border border-slate-100 shadow-sm">
                  <p className="text-sm text-slate-800 leading-relaxed">{c.message}</p>
                  {/* Vitals row */}
                  {c.vitals && Object.values(c.vitals).some(v => v != null) && (
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      <VitalBadge icon={Activity}    label="Pain"    value={c.vitals.pain_level}   unit="/10" />
                      <VitalBadge icon={Thermometer} label="Temp"    value={c.vitals.temperature}  unit="°F"  />
                      <VitalBadge icon={Heart}       label="BP"      value={c.vitals.bp_systolic}  unit="mmHg"/>
                      <VitalBadge icon={Droplets}    label="Sugar"   value={c.vitals.blood_sugar}  unit="mg/dL"/>
                      <VitalBadge icon={Wind}        label="SpO₂"    value={c.vitals.oxygen_sats}  unit="%"   />
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3 mt-1.5 px-1">
                  <p className="text-[10px] text-slate-400 font-medium">
                    {c.source} · {new Date(c.created_at).toLocaleString('en-IN', { month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' })}
                  </p>
                  <div className="flex items-center gap-1">
                    <Pill size={10} className={c.medication_taken ? "text-emerald-500" : "text-slate-300"} />
                    <span className={cn("text-[9px] font-bold", c.medication_taken ? "text-emerald-600" : "text-slate-400")}>
                      {c.medication_taken ? "Meds ✓" : "Meds ✗"}
                    </span>
                  </div>
                  {c.wound_condition && c.wound_condition !== 'Unknown' && (
                    <div className="flex items-center gap-1">
                      <Bandage size={10} className={c.wound_condition === 'Clean' ? "text-emerald-500" : "text-amber-500"} />
                      <span className="text-[9px] font-medium text-slate-500">{c.wound_condition}</span>
                    </div>
                  )}
                  {c.mood && (
                    <div className="flex items-center gap-1">
                      <MoodIcon mood={c.mood} />
                      <span className="text-[9px] font-medium text-slate-500">{c.mood}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* AI Analysis block */}
            <div className="ml-9 bg-gradient-to-br from-blue-50 to-indigo-50/50 border border-blue-100 rounded-2xl p-4 space-y-3 relative overflow-hidden">
              <div className="flex items-center gap-2 text-blue-700 font-bold text-[10px] uppercase tracking-wider">
                <Brain size={13} />
                Gemini AI Analysis
              </div>

              <p className="text-sm text-slate-700 font-medium leading-snug">{c.analysis.summary}</p>

              {c.analysis.symptoms.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {c.analysis.symptoms.map((s, i) => (
                    <span key={i} className="px-2 py-0.5 bg-white border border-blue-100 text-blue-600 text-[10px] font-bold rounded-full">
                      {s}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-blue-100/50">
                <div className="flex items-center gap-2">
                  <span className="text-[9px] font-bold text-slate-400 uppercase">Risk</span>
                  <RiskDots score={c.analysis.risk_score} />
                  <span className="text-[10px] font-bold text-slate-600">{c.analysis.risk_score}/10</span>
                </div>
                <span className={cn(
                  "text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1",
                  c.analysis.risk_score > 7 ? "bg-rose-100 text-rose-600" :
                  c.analysis.risk_score > 4 ? "bg-amber-100 text-amber-600" : "bg-emerald-100 text-emerald-600"
                )}>
                  {c.analysis.risk_score > 7 ? <AlertTriangle size={10} /> : <CheckCircle2 size={10} />}
                  {c.analysis.risk_score > 7 ? 'Critical' : c.analysis.risk_score > 4 ? 'Monitor' : 'Stable'}
                </span>
              </div>

              <div className="bg-white/70 p-3 rounded-xl border border-blue-100/50">
                <p className="text-[10px] text-slate-500 font-bold uppercase mb-1">Recommendation</p>
                <p className="text-xs text-slate-700 leading-relaxed italic">"{c.analysis.recommendation}"</p>
              </div>

              <Brain size={72} className="absolute -bottom-3 -right-3 text-blue-500/5 rotate-12 pointer-events-none" />
            </div>
          </div>
        ))}
      </div>

      {/* ── Actions ─────────────────────────────────────────────── */}
      <div className="p-5 border-t border-slate-100 bg-white space-y-3">
        <div className="flex gap-3">
          <a href={`tel:${patient.phone}`}
            className="flex-1 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors shadow-lg shadow-blue-100 flex items-center justify-center gap-2 text-sm">
            <Phone size={16} /> Call Patient
          </a>
          <a href={`https://wa.me/${(patient.phone ?? '').replace(/[^0-9]/g, '')}`} target="_blank" rel="noreferrer"
            className="flex-1 py-3 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 transition-colors shadow-lg shadow-emerald-100 flex items-center justify-center gap-2 text-sm">
            <MessageSquare size={16} /> WhatsApp
          </a>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-slate-50 rounded-xl p-2.5 text-center border border-slate-100">
            <p className="text-xs font-black text-slate-900">{patient.total_checkins}</p>
            <p className="text-[10px] text-slate-400">Check-ins</p>
          </div>
          <div className="bg-slate-50 rounded-xl p-2.5 text-center border border-slate-100">
            <p className="text-xs font-black text-slate-900">{patient.missed_checkins ?? 0}</p>
            <p className="text-[10px] text-slate-400">Missed</p>
          </div>
          <div className="bg-slate-50 rounded-xl p-2.5 text-center border border-slate-100">
            <p className="text-xs font-black text-slate-900">{patient.medication_adherence_pct ?? '—'}%</p>
            <p className="text-[10px] text-slate-400">Adherence</p>
          </div>
        </div>
      </div>
    </div>
  );
}
