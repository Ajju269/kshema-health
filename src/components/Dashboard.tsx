import React, { useState, useEffect } from 'react';
import {
  Users, Activity, AlertTriangle, CheckCircle2, TrendingUp, RefreshCw,
  ClipboardList, ChevronDown, ChevronUp,
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { Patient } from '../types';

interface DashboardProps { patients: Patient[]; token?: string; }

interface Adherence {
  tablet_adherence_pct:   number | null;
  activity_adherence_pct: number | null;
  question_response_pct:  number | null;
  total_reminders_sent:   number;
  recent: any[];
}

interface SurgeryQAnswer {
  question: string;
  key: string;
  answer: boolean | null;   // true=yes, false=no, null=not answered
  answered_at?: string;
}

const STATUS_COLORS: Record<string, string> = {
  Stable:    'bg-emerald-100 text-emerald-700 border-emerald-200',
  Monitor:   'bg-amber-100 text-amber-700 border-amber-200',
  Critical:  'bg-rose-100 text-rose-700 border-rose-200',
  Discharged:'bg-slate-100 text-slate-500 border-slate-200',
};

const SCORE_COLOR = (s: number) => s >= 75 ? '#10b981' : s >= 50 ? '#f59e0b' : '#ef4444';

function Ring({ value, color, label }: { value: number | null; color: string; label: string }) {
  const v = value ?? 0;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative w-14 h-14">
        <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
          <circle cx="18" cy="18" r="15" fill="none" stroke="#f1f5f9" strokeWidth="3.5" />
          <circle cx="18" cy="18" r="15" fill="none" stroke={color} strokeWidth="3.5"
            strokeDasharray={`${(v / 100) * 94.2} 94.2`} strokeLinecap="round" />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-[10px] font-black" style={{ color }}>{value !== null ? `${v}%` : '—'}</span>
        </div>
      </div>
      <span className="text-[10px] text-slate-500 font-medium text-center leading-tight">{label}</span>
    </div>
  );
}

function PatientCard({ patient, token }: { patient: Patient; token: string }) {
  const [adherence, setAdherence]       = useState<Adherence | null>(null);
  const [surgeryQs, setSurgeryQs]       = useState<SurgeryQAnswer[]>([]);
  const [showQs, setShowQs]             = useState(false);
  const [loading, setLoading]           = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Adherence stats
      const r = await fetch(`/api/patients/${patient._id}/adherence`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (r.ok) setAdherence(await r.json());

      // Latest surgery question answers
      if (patient.surgery_questions?.length) {
        const sr = await fetch(`/api/patients/${patient._id}/surgery-answers`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (sr.ok) setSurgeryQs(await sr.json());
      }
    } catch {}
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [patient._id, patient.recovery_score]);

  const score = (patient as any).recovery_score ?? 70;
  const sc    = SCORE_COLOR(score);

  const yesCount  = surgeryQs.filter(q => q.answer === true).length;
  const noCount   = surgeryQs.filter(q => q.answer === false).length;
  const pendCount = surgeryQs.filter(q => q.answer === null).length;
  const hasQs     = patient.surgery_questions?.length > 0;

  return (
    <div className={`bg-white rounded-2xl border-2 p-4 hover:shadow-lg transition-all ${
      patient.status === 'Critical' ? 'border-rose-300' : patient.status === 'Monitor' ? 'border-amber-200' : 'border-slate-100'
    }`}>
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-black flex-shrink-0"
               style={{ background: sc }}>{patient.name.charAt(0)}</div>
          <div className="min-w-0">
            <p className="font-bold text-slate-900 text-sm truncate">{patient.name}</p>
            <p className="text-xs text-slate-400 truncate">{patient.surgery_type}</p>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0 ml-2">
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${STATUS_COLORS[patient.status] || STATUS_COLORS.Stable}`}>{patient.status}</span>
          <button onClick={fetchData} className="p-1 hover:bg-slate-100 rounded-lg" title="Refresh">
            <RefreshCw size={10} className={`text-slate-400 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Score bar */}
      <div className="mb-3">
        <div className="flex justify-between text-xs mb-1">
          <span className="text-slate-500">Recovery Score</span>
          <span className="font-black" style={{ color: sc }}>{score}/100</span>
        </div>
        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
          <div className="h-full rounded-full transition-all duration-700" style={{ width: `${score}%`, background: sc }} />
        </div>
      </div>

      {/* Adherence rings */}
      <div className="flex justify-around py-2 bg-slate-50 rounded-xl mb-3">
        <Ring value={adherence?.tablet_adherence_pct ?? null}   color="#3b82f6" label="💊 Medicines" />
        <Ring value={adherence?.activity_adherence_pct ?? null} color="#10b981" label="🏃 Activities" />
        <Ring value={adherence?.question_response_pct ?? null}  color="#8b5cf6" label="❓ Responses" />
      </div>

      {/* Mini stats */}
      <div className="grid grid-cols-3 gap-1.5 mb-3">
        {[
          { val: patient.total_checkins,                   lbl: 'Check-ins'  },
          { val: patient.missed_checkins,                  lbl: 'Missed'     },
          { val: adherence?.total_reminders_sent ?? 0,     lbl: 'Reminders'  },
        ].map(s => (
          <div key={s.lbl} className="bg-slate-50 rounded-lg p-1.5 text-center">
            <p className="text-xs font-black text-slate-800">{s.val}</p>
            <p className="text-[10px] text-slate-400">{s.lbl}</p>
          </div>
        ))}
      </div>

      {/* ── Surgery Questions section ─────────────────────────────── */}
      {hasQs && (
        <div className="mb-3">
          <button
            onClick={() => setShowQs(v => !v)}
            className="w-full flex items-center justify-between bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl px-3 py-2 transition-colors"
          >
            <div className="flex items-center gap-2">
              <ClipboardList size={13} className="text-indigo-600" />
              <span className="text-xs font-bold text-indigo-700">Today's Recovery Q&A</span>
              <div className="flex gap-1">
                {yesCount > 0 && <span className="text-[10px] font-bold px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded-full">{yesCount} ✅</span>}
                {noCount  > 0 && <span className="text-[10px] font-bold px-1.5 py-0.5 bg-rose-100 text-rose-600 rounded-full">{noCount} ❌</span>}
                {pendCount > 0 && <span className="text-[10px] font-bold px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded-full">{pendCount} ⏳</span>}
              </div>
            </div>
            {showQs ? <ChevronUp size={12} className="text-indigo-400" /> : <ChevronDown size={12} className="text-indigo-400" />}
          </button>

          {showQs && (
            <div className="mt-2 space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
              {surgeryQs.length === 0 ? (
                // Show questions with "awaiting" state if no answers yet
                patient.surgery_questions.map((q, i) => (
                  <div key={i} className="flex items-start gap-2 bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                    <span className="w-4 h-4 rounded-full bg-slate-200 text-slate-500 text-[9px] font-black flex items-center justify-center flex-shrink-0 mt-0.5">{i+1}</span>
                    <p className="text-[11px] text-slate-600 flex-1 leading-snug">{q.question}</p>
                    <span className="text-[10px] text-slate-400 flex-shrink-0 font-medium">⏳</span>
                  </div>
                ))
              ) : (
                surgeryQs.map((q, i) => (
                  <div key={i} className={`flex items-start gap-2 rounded-xl px-3 py-2 border transition-all ${
                    q.answer === true  ? 'bg-emerald-50 border-emerald-200' :
                    q.answer === false ? 'bg-rose-50 border-rose-200' :
                    'bg-slate-50 border-slate-100'
                  }`}>
                    <span className={`w-4 h-4 rounded-full text-[9px] font-black flex items-center justify-center flex-shrink-0 mt-0.5 ${
                      q.answer === true ? 'bg-emerald-200 text-emerald-700' :
                      q.answer === false ? 'bg-rose-200 text-rose-700' :
                      'bg-slate-200 text-slate-500'
                    }`}>{i+1}</span>
                    <p className={`text-[11px] flex-1 leading-snug ${
                      q.answer === true ? 'text-emerald-800' :
                      q.answer === false ? 'text-rose-800' : 'text-slate-600'
                    }`}>{q.question}</p>
                    <span className="text-sm flex-shrink-0">
                      {q.answer === true ? '✅' : q.answer === false ? '❌' : '⏳'}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Latest reminder response */}
      {adherence?.recent?.[0] && (
        <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 rounded-lg px-2.5 py-1.5">
          <span>{adherence.recent[0].type === 'tablet' ? '💊' : adherence.recent[0].type === 'activity' ? '🏃' : '❓'}</span>
          <span className="truncate flex-1">{adherence.recent[0].label}</span>
          <span className={`font-bold flex-shrink-0 ${adherence.recent[0].response === 'yes' ? 'text-emerald-600' : adherence.recent[0].response === 'no' ? 'text-rose-500' : 'text-slate-400'}`}>
            {adherence.recent[0].response === 'yes' ? '✅' : adherence.recent[0].response === 'no' ? '❌' : '⏳'}
          </span>
        </div>
      )}

      {patient.status === 'Critical' && (
        <div className="mt-2 flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1.5">
          <AlertTriangle size={11} className="text-rose-600 flex-shrink-0" />
          <span className="text-[10px] text-rose-700 font-bold">Needs immediate attention!</span>
        </div>
      )}
    </div>
  );
}

export default function Dashboard({ patients, token: propToken }: DashboardProps) {
  const token = propToken || (typeof window !== 'undefined'
    ? (localStorage.getItem('kshema_token') || '') : '');

  const critical = patients.filter(p => p.status === 'Critical').length;
  const monitor  = patients.filter(p => p.status === 'Monitor').length;
  const stable   = patients.filter(p => p.status === 'Stable').length;
  const avgScore = patients.length
    ? Math.round(patients.reduce((a, p) => a + ((p as any).recovery_score ?? 70), 0) / patients.length) : 0;

  // Patients needing attention: score < 60 OR status Critical/Monitor
  const alertPatients = patients.filter(p =>
    ((p as any).recovery_score ?? 70) < 60 || p.status === 'Critical' || p.status === 'Monitor'
  ).sort((a, b) => ((a as any).recovery_score ?? 70) - ((b as any).recovery_score ?? 70));

  const chartData = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((name, i) => ({
    name,
    recovery: patients.length
      ? Math.round(patients.reduce((sum, p) => {
          const h = (p as any).score_history || [];
          return sum + ((h[Math.max(0, h.length - 7 + i)]?.score) ?? (p as any).recovery_score ?? 70);
        }, 0) / patients.length)
      : 70,
  }));

  return (
    <div className="space-y-6 animate-in fade-in duration-500">

      {/* Summary stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Patients',    value: patients.length,          icon: Users,         color: 'bg-blue-50 text-blue-600'    },
          { label: 'Needs Monitoring',  value: monitor,                  icon: Activity,      color: 'bg-indigo-50 text-indigo-600'},
          { label: 'Critical Alerts',   value: critical,                 icon: AlertTriangle, color: 'bg-rose-50 text-rose-600'   },
          { label: 'Score < 60%',       value: alertPatients.length,     icon: TrendingUp,    color: alertPatients.length > 0 ? 'bg-orange-50 text-orange-600' : 'bg-emerald-50 text-emerald-600'},
        ].map((s, i) => (
          <div key={i} className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex justify-between items-start mb-3">
              <div className={`p-2.5 rounded-xl ${s.color}`}><s.icon size={20} /></div>
              {s.label === 'Critical Alerts' && critical > 0 && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-50 text-rose-600 animate-pulse">LIVE</span>
              )}
            </div>
            <p className="text-xs text-slate-500 mb-0.5">{s.label}</p>
            <h3 className="text-2xl font-black text-slate-900">{s.value}</h3>
          </div>
        ))}
      </div>

      {/* ── Alerts Panel: score < 60% or Critical/Monitor ─────────────────── */}
      {alertPatients.length > 0 && (
        <div className="bg-white rounded-2xl border-2 border-rose-200 shadow-sm overflow-hidden">
          <div className="flex items-center gap-2.5 px-5 py-3.5 bg-rose-50 border-b border-rose-200">
            <AlertTriangle size={16} className="text-rose-600 flex-shrink-0" />
            <h3 className="text-sm font-black text-rose-800">
              🚨 Patients Needing Attention ({alertPatients.length})
            </h3>
            <span className="ml-auto text-xs text-rose-500 font-medium">Score &lt; 60% or status Critical/Monitor</span>
          </div>
          <div className="divide-y divide-rose-50">
            {alertPatients.map(p => {
              const score = (p as any).recovery_score ?? 70;
              const sc = SCORE_COLOR(score);
              const isCritical = p.status === 'Critical';
              const isMonitor  = p.status === 'Monitor';
              return (
                <div key={p._id} className={`flex items-center gap-4 px-5 py-3.5 ${isCritical ? 'bg-rose-50/60' : isMonitor ? 'bg-amber-50/40' : 'bg-white'}`}>
                  {/* Avatar */}
                  <div className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-black flex-shrink-0"
                       style={{ background: sc }}>{p.name.charAt(0)}</div>

                  {/* Name + surgery */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{p.name}</p>
                    <p className="text-xs text-slate-400 truncate">{p.surgery_type} · {p.doctor_assigned}</p>
                  </div>

                  {/* Score bar */}
                  <div className="w-28 hidden sm:block">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-400">Score</span>
                      <span className="font-black" style={{ color: sc }}>{score}</span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full rounded-full transition-all" style={{ width: `${score}%`, background: sc }} />
                    </div>
                  </div>

                  {/* Status badge */}
                  <span className={`text-[10px] font-black px-2.5 py-1 rounded-full border flex-shrink-0 ${
                    isCritical ? 'bg-rose-100 text-rose-700 border-rose-300 animate-pulse' :
                    isMonitor  ? 'bg-amber-100 text-amber-700 border-amber-300' :
                    'bg-orange-100 text-orange-700 border-orange-200'
                  }`}>
                    {isCritical ? '🚨 Critical' : isMonitor ? '⚠️ Monitor' : `⬇️ ${score}%`}
                  </span>

                  {/* Last check-in */}
                  <div className="text-right hidden md:block flex-shrink-0">
                    <p className="text-[10px] text-slate-400">Last check-in</p>
                    <p className="text-xs font-bold text-slate-600">
                      {p.last_checkin_at
                        ? new Date(p.last_checkin_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
                        : 'Never'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Chart + AI summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
          <h3 className="text-base font-bold text-slate-900 mb-1">Recovery Trends</h3>
          <p className="text-xs text-slate-500 mb-5">Average recovery score this week</p>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#2563eb" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0}    />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} dx={-8} domain={[0,100]} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,.1)', fontSize: 12 }} />
                <Area type="monotone" dataKey="recovery" stroke="#2563eb" strokeWidth={2.5} fillOpacity={1} fill="url(#g1)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-gradient-to-br from-blue-600 to-indigo-700 p-6 rounded-2xl text-white relative overflow-hidden">
          <div className="relative z-10 h-full flex flex-col">
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center mb-4"><TrendingUp size={20} /></div>
            <h3 className="text-base font-black mb-3">AI Health Summary</h3>
            <div className="flex-1 space-y-2 text-sm">
              <p className="text-blue-100">Avg score: <strong className="text-white">{avgScore}/100</strong></p>
              {critical > 0 && <p className="text-rose-200 font-bold text-xs">🚨 {critical} patient(s) Critical</p>}
              {monitor  > 0 && <p className="text-amber-200 text-xs">⚠️ {monitor} patient(s) monitoring</p>}
              {alertPatients.filter(p => p.status === 'Stable').length > 0 && (
                <p className="text-orange-200 text-xs">📉 {alertPatients.filter(p => p.status === 'Stable').length} score below 60%</p>
              )}
              {stable   > 0 && <p className="text-green-200 text-xs">✅ {stable} recovering well</p>}
              {!patients.length && <p className="text-blue-200 text-xs">No patients yet.</p>}
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              {[['💊','Tablets','Timed'],['🏃','Activities','Tracked'],['📊','Recovery','AI-scored']].map(([ic,lb,vl]) => (
                <div key={lb} className="bg-white/10 rounded-xl p-2">
                  <div className="text-base mb-0.5">{ic}</div>
                  <div className="text-[9px] text-white/60">{lb}</div>
                  <div className="text-[9px] text-white/80 font-bold">{vl}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/10 rounded-full blur-3xl" />
        </div>
      </div>

      {/* Per-patient cards */}
      {patients.length > 0 ? (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900">Patient Recovery Status</h3>
            <div className="flex gap-2">
              {[{l:'Stable',c:'bg-emerald-100 text-emerald-700',n:stable},{l:'Monitor',c:'bg-amber-100 text-amber-700',n:monitor},{l:'Critical',c:'bg-rose-100 text-rose-700',n:critical}]
                .filter(b => b.n > 0).map(b => (
                <span key={b.l} className={`text-xs font-bold px-2.5 py-1 rounded-full ${b.c}`}>{b.l}: {b.n}</span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[...patients]
              .sort((a,b) => ({'Critical':0,'Monitor':1,'Stable':2,'Discharged':3}[a.status]??2) - ({'Critical':0,'Monitor':1,'Stable':2,'Discharged':3}[b.status]??2))
              .map(p => <PatientCard key={p._id} patient={p} token={token} />)
            }
          </div>
        </div>
      ) : (
        <div className="text-center py-16 text-slate-400">
          <Users size={40} className="mx-auto mb-3 opacity-30" />
          <p className="font-medium">No patients registered yet.</p>
        </div>
      )}
    </div>
  );
}
