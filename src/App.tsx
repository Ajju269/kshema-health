import React, { useState, useEffect } from 'react';
import Sidebar           from './components/Sidebar';
import Dashboard         from './components/Dashboard';
import PatientList       from './components/PatientList';
import PatientForm       from './components/PatientForm';
import ConversationViewer from './components/ConversationViewer';
import LoginPage         from './components/LoginPage';
import SignupPage        from './components/SignupPage';
import { Patient, Checkin } from './types';
import { analyzePatientResponse } from './lib/gemini';
import { Bell, Search, User, LogOut, Activity, X } from 'lucide-react';

interface AuthUser { name: string; role: string; hospital: string }

export default function App() {
  const [authView,  setAuthView]  = useState<'login' | 'signup'>('login');
  const [token,     setToken]     = useState<string | null>(() => localStorage.getItem('kshema_token'));
  const [authUser,  setAuthUser]  = useState<AuthUser | null>(() => {
    const u = localStorage.getItem('kshema_user');
    return u ? JSON.parse(u) : null;
  });

  const [activeTab,         setActiveTab]         = useState('dashboard');
  const [patients,          setPatients]          = useState<Patient[]>([]);
  const [showForm,          setShowForm]          = useState(false);
  const [selectedPatient,   setSelectedPatient]   = useState<Patient | null>(null);
  const [patientCheckins,   setPatientCheckins]   = useState<Checkin[]>([]);
  const [notifications,     setNotifications]     = useState<string[]>([]);

  const patientsRef = React.useRef<Patient[]>([]);
  useEffect(() => { patientsRef.current = patients; }, [patients]);

  // ── Auth ────────────────────────────────────────────────────────────────────
  const handleLogin = (newToken: string, user: AuthUser) => {
    setToken(newToken); setAuthUser(user);
  };
  const handleLogout = () => {
    localStorage.removeItem('kshema_token');
    localStorage.removeItem('kshema_user');
    setToken(null); setAuthUser(null); setPatients([]); setNotifications([]);
  };

  const authHeaders = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  // ── Data fetching ────────────────────────────────────────────────────────────
  const fetchPatients = async () => {
    try {
      const res = await fetch('/api/patients', { headers: authHeaders });
      if (res.status === 401) { handleLogout(); return; }
      setPatients(await res.json());
    } catch (e) { console.error('Failed to fetch patients', e); }
  };

  const fetchCheckins = async (patientId: string) => {
    try {
      const res = await fetch(`/api/patients/${patientId}/checkins`, { headers: authHeaders });
      if (res.status === 401) { handleLogout(); return; }
      setPatientCheckins(await res.json());
    } catch (e) { console.error('Failed to fetch checkins', e); }
  };

  useEffect(() => { if (token) fetchPatients(); }, [token]);

  // ── WebSocket ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!token) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsHost = import.meta.env.DEV
      ? `${window.location.hostname}:3001`
      : window.location.host;
    const ws = new WebSocket(`${protocol}//${wsHost}`);

    ws.onmessage = async (event) => {
      const data = JSON.parse(event.data);

      if (data.type === 'PATIENT_ADDED') {
        setPatients(prev => prev.find(p => p._id === data.patient._id) ? prev : [data.patient, ...prev]);
        setNotifications(prev => [`New patient added: ${data.patient.name}`, ...prev]);
      }
      else if (data.type === 'CHECKIN_RECEIVED') {
        const updated: Patient = data.patient;
        setPatients(prev => prev.map(p => p._id === updated._id ? updated : p));
        setNotifications(prev => [
          data.alert ?? `Check-in from ${updated.name} — Score: ${updated.recovery_score}/100`,
          ...prev
        ]);
        if (selectedPatient?._id === updated._id) {
          setPatientCheckins(prev => [data.checkin, ...prev]);
          setSelectedPatient(updated);
        }
      }
      else if (data.type === 'CHECKIN_DUE') {
        const updated: Patient = data.patient;
        setPatients(prev => prev.map(p => p._id === updated._id ? updated : p));
        setNotifications(prev => [`Scheduled check-in sent to ${updated.name}`, ...prev]);
      }
      else if (data.type === 'SIMULATED_CHECKIN') {
        // Find the patient and run Gemini analysis then POST to /api/checkins
        const patient = patientsRef.current.find(p => p._id === String(data.patient_id));
        if (patient) {
          try {
            const analysis = await analyzePatientResponse(data.message, patient.surgery_type);
            await fetch('/api/checkins', {
              method:  'POST',
              headers: authHeaders,
              body:    JSON.stringify({
                patient_id:       patient._id,
                message:          data.message,
                source:           data.source ?? 'WhatsApp',
                language:         patient.preferred_language ?? 'en',
                analysis,
                medication_taken: data.medication_taken ?? false,
                wound_condition:  'Unknown',
                mood:             data.mood,
              }),
            });
          } catch (err) { console.error('Simulation error', err); }
        }
      }
    };

    return () => ws.close();
  }, [token, selectedPatient]);

  // ── Patient actions ──────────────────────────────────────────────────────────
  const handleAddPatient = async (formData: any): Promise<{ ok: boolean; error?: string; patient?: any; wa_sent?: boolean }> => {
    try {
      const res  = await fetch('/api/patients', {
        method: 'POST', headers: authHeaders, body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (res.ok) {
        setPatients(prev => [data, ...prev]);
        const waMsg = data.wa_sent ? '📲 WhatsApp sent' : '⚠️ WhatsApp failed';
        setNotifications(prev => [`✅ ${data.name} registered — ${waMsg}`, ...prev]);
        return { ok: true, patient: data, wa_sent: data.wa_sent };
      } else {
        return { ok: false, error: data.error || 'Failed to save patient to MongoDB.' };
      }
    } catch (e) {
      console.error('Failed to add patient', e);
      return { ok: false, error: 'Network error — could not reach server.' };
    }
  };

  const handleSelectPatient = (patient: Patient) => {
    setSelectedPatient(patient);
    fetchCheckins(patient._id);
  };

  const simulateCheckin = async () => {
    await fetch('/api/simulate/check-in', { method: 'POST', headers: authHeaders });
  };

  // ── Auth screens ─────────────────────────────────────────────────────────────
  if (!token || !authUser) {
    if (authView === 'signup') return <SignupPage onLogin={handleLogin} onSwitchLogin={() => setAuthView('login')} />;
    return <LoginPage onLogin={handleLogin} onSwitchSignup={() => setAuthView('signup')} />;
  }

  const roleColor = ({
    'Hospital Admin': 'text-violet-600', 'Senior Doctor': 'text-blue-600', 'Head Nurse': 'text-emerald-600',
  } as any)[authUser.role] ?? 'text-blue-600';

  return (
    <div className="flex min-h-screen bg-slate-50 font-sans text-slate-900">
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

      <main className="flex-1 flex flex-col">
        {/* Header */}
        <header className="h-20 bg-white border-b border-slate-200 px-8 flex items-center justify-between sticky top-0 z-40">
          <div className="flex items-center gap-4 flex-1 max-w-xl">
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input type="text" placeholder="Search anything..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all" />
            </div>
          </div>

          <div className="flex items-center gap-6">
            <button onClick={simulateCheckin}
              className="px-4 py-2 bg-blue-50 text-blue-600 text-xs font-bold rounded-lg hover:bg-blue-100 transition-colors">
              Simulate Check-in
            </button>
            <div className="relative">
              <button className="p-2 text-slate-400 hover:text-slate-600 transition-colors relative">
                <Bell size={22} />
                {notifications.length > 0 && (
                  <span className="absolute top-1 right-1 w-2 h-2 bg-rose-500 rounded-full border-2 border-white" />
                )}
              </button>
            </div>
            <div className="h-8 w-px bg-slate-200" />
            <div className="flex items-center gap-3 pl-2">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-bold text-slate-900 leading-none">{authUser.name}</p>
                <p className={`text-[10px] font-bold uppercase tracking-wider mt-1 ${roleColor}`}>
                  {authUser.role} · {authUser.hospital}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold text-sm">
                {authUser.name.split(' ').map((n: string) => n[0]).join('').slice(0,2)}
              </div>
              <button onClick={handleLogout} className="p-2 text-slate-400 hover:text-rose-500 transition-colors" title="Sign out">
                <LogOut size={20} />
              </button>
            </div>
          </div>
        </header>

        {/* Page content */}
        <div className="p-8 max-w-7xl mx-auto w-full">
          <div className="mb-8 flex justify-between items-end">
            <div>
              <h2 className="text-3xl font-bold text-slate-900">
                {activeTab === 'dashboard'      ? `Welcome back, ${authUser.name.split(' ')[0]}` :
                 activeTab === 'patients'       ? 'Patient Directory' :
                 activeTab === 'alerts'         ? 'Alerts & Monitoring' :
                 activeTab === 'conversations'  ? 'Patient Conversations' :
                 activeTab === 'reports'        ? 'Reports & Analytics' :
                 activeTab === 'settings'       ? 'Settings' :
                 activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}
              </h2>
              <p className="text-slate-500 mt-1">
                {activeTab === 'dashboard'     ? "Here is what is happening with your patients today." :
                 activeTab === 'patients'      ? "Monitor and manage all active recovery profiles." :
                 activeTab === 'alerts'        ? "Real-time alerts for patients needing attention." :
                 activeTab === 'conversations' ? "View all patient WhatsApp check-in histories." :
                 activeTab === 'reports'       ? "Analytics and insights across all patient data." :
                 activeTab === 'settings'      ? "Manage your account and system preferences." :
                 "View detailed insights and reports."}
              </p>
            </div>
            {activeTab === 'patients' && (
              <div className="text-sm font-medium text-slate-400">
                Total: <span className="text-slate-900 font-bold">{patients.length}</span>
              </div>
            )}
          </div>

          {activeTab === 'dashboard' && <Dashboard patients={patients} token={token ?? ''} />}
          {activeTab === 'patients' && (
            <PatientList patients={patients} onAddPatient={() => setShowForm(true)} onSelectPatient={handleSelectPatient} />
          )}
          {activeTab === 'alerts' && (
            <div className="space-y-6 animate-in fade-in duration-500">
              {/* Summary row */}
              <div className="grid grid-cols-3 gap-4">
                {[
                  { label: 'Critical Patients', value: patients.filter(p => p.status === 'Critical').length, color: 'bg-rose-50 text-rose-600 border-rose-100', dot: 'bg-rose-500' },
                  { label: 'Under Monitoring',  value: patients.filter(p => p.status === 'Monitor').length,  color: 'bg-amber-50 text-amber-600 border-amber-100', dot: 'bg-amber-500' },
                  { label: 'Low Recovery Score',value: patients.filter(p => (p as any).recovery_score < 60).length, color: 'bg-orange-50 text-orange-600 border-orange-100', dot: 'bg-orange-400' },
                ].map(s => (
                  <div key={s.label} className={`p-5 bg-white rounded-2xl border shadow-sm flex items-center gap-4 ${s.color}`}>
                    <div className={`w-3 h-3 rounded-full ${s.dot} animate-pulse`} />
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider opacity-70">{s.label}</p>
                      <p className="text-3xl font-black mt-0.5">{s.value}</p>
                    </div>
                  </div>
                ))}
              </div>
              {/* Alert feed */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="font-bold text-slate-900">Live Alert Feed</h3>
                  <span className="text-xs text-slate-400 font-medium">{patients.filter(p => p.status !== 'Stable' || (p as any).recovery_score < 60).length} active alerts</span>
                </div>
                <div className="divide-y divide-slate-50">
                  {patients.filter(p => p.status === 'Critical' || p.status === 'Monitor' || (p as any).recovery_score < 60)
                    .sort((a,b) => ({'Critical':0,'Monitor':1,'Stable':2}[a.status]??2) - ({'Critical':0,'Monitor':1,'Stable':2}[b.status]??2))
                    .map(p => {
                      const score = (p as any).recovery_score ?? 70;
                      const isCritical = p.status === 'Critical';
                      return (
                        <div key={p._id} className={`flex items-center gap-4 px-6 py-4 hover:bg-slate-50 transition-colors ${isCritical ? 'bg-rose-50/40' : ''}`}>
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-sm flex-shrink-0 ${isCritical ? 'bg-rose-500' : p.status === 'Monitor' ? 'bg-amber-500' : 'bg-orange-400'}`}>
                            {p.name.charAt(0)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-slate-900 text-sm">{p.name}</p>
                            <p className="text-xs text-slate-400 truncate">{p.surgery_type} · Dr. {p.doctor_assigned}</p>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <span className={`text-xs font-black px-3 py-1 rounded-full ${isCritical ? 'bg-rose-100 text-rose-700 animate-pulse' : p.status === 'Monitor' ? 'bg-amber-100 text-amber-700' : 'bg-orange-100 text-orange-700'}`}>
                              {isCritical ? '🚨 Critical' : p.status === 'Monitor' ? '⚠️ Monitor' : `📉 Score ${score}%`}
                            </span>
                            <p className="text-[10px] text-slate-400 mt-1">
                              Last check-in: {p.last_checkin_at ? new Date(p.last_checkin_at).toLocaleDateString('en-IN', { day:'2-digit', month:'short' }) : 'Never'}
                            </p>
                          </div>
                          <button onClick={() => handleSelectPatient(p)} className="flex-shrink-0 px-3 py-2 bg-blue-50 text-blue-600 text-xs font-bold rounded-xl hover:bg-blue-100 transition-colors">
                            View →
                          </button>
                        </div>
                      );
                    })}
                  {patients.filter(p => p.status !== 'Stable' || (p as any).recovery_score < 60).length === 0 && (
                    <div className="flex flex-col items-center py-16 text-slate-400">
                      <Activity size={36} className="mb-3 opacity-30" />
                      <p className="font-medium text-slate-500">All patients are stable</p>
                      <p className="text-sm mt-1">No active alerts at this time.</p>
                    </div>
                  )}
                </div>
              </div>
              {/* Notification history */}
              {notifications.length > 0 && (
                <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                    <h3 className="font-bold text-slate-900">Recent Notifications</h3>
                    <button onClick={() => setNotifications([])} className="text-xs text-slate-400 hover:text-rose-500 font-medium transition-colors">Clear all</button>
                  </div>
                  <div className="divide-y divide-slate-50">
                    {notifications.map((note, i) => (
                      <div key={i} className="flex items-center gap-3 px-6 py-3">
                        <div className="w-2 h-2 bg-blue-500 rounded-full flex-shrink-0" />
                        <p className="text-sm text-slate-700 flex-1">{note}</p>
                        <button onClick={() => setNotifications(prev => prev.filter((_,idx) => idx !== i))} className="text-slate-300 hover:text-slate-500 transition-colors">✕</button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          {activeTab === 'conversations' && (
            <div className="space-y-4 animate-in fade-in duration-500">
              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="font-bold text-slate-900">All Patient Conversations</h3>
                  <span className="text-xs text-slate-400 font-medium">{patients.length} patients</span>
                </div>
                {patients.length === 0 ? (
                  <div className="flex flex-col items-center py-16 text-slate-400">
                    <Activity size={36} className="mb-3 opacity-30" />
                    <p className="font-medium text-slate-600">No conversations yet</p>
                    <p className="text-sm mt-1">Register a patient to start tracking check-ins.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-50">
                    {[...patients].sort((a,b) => {
                      const aTime = a.last_checkin_at ? new Date(a.last_checkin_at).getTime() : 0;
                      const bTime = b.last_checkin_at ? new Date(b.last_checkin_at).getTime() : 0;
                      return bTime - aTime;
                    }).map(p => {
                      const score = (p as any).recovery_score ?? 70;
                      return (
                        <div key={p._id}
                          onClick={() => handleSelectPatient(p)}
                          className="flex items-center gap-4 px-6 py-4 hover:bg-blue-50/30 cursor-pointer transition-colors group">
                          <div className={`w-11 h-11 rounded-full flex items-center justify-center text-white font-bold flex-shrink-0 ${score >= 70 ? 'bg-emerald-500' : score >= 50 ? 'bg-amber-500' : 'bg-rose-500'}`}>
                            {p.name.split(' ').map((n:string) => n[0]).join('').slice(0,2)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="font-bold text-slate-900 text-sm">{p.name}</p>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${p.status === 'Critical' ? 'bg-rose-100 text-rose-700' : p.status === 'Monitor' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                {p.status}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 truncate">{p.surgery_type} · {p.total_checkins} check-ins · Score {score}/100</p>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className="text-xs font-medium text-slate-500">
                              {p.last_checkin_at ? new Date(p.last_checkin_at).toLocaleString('en-IN', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' }) : 'No check-in yet'}
                            </p>
                            <p className="text-[10px] text-slate-400 mt-0.5">via {p.channel ?? 'WhatsApp'}</p>
                          </div>
                          <span className="text-slate-300 group-hover:text-blue-400 transition-colors text-lg">›</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
          {activeTab === 'reports' && (
            <div className="space-y-6 animate-in fade-in duration-500">
              {/* Summary cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Patients',     value: patients.length,                                                              suffix: '',    color: 'text-blue-600',    bg: 'bg-blue-50'    },
                  { label: 'Avg Recovery Score', value: patients.length ? Math.round(patients.reduce((a,p) => a + ((p as any).recovery_score ?? 70), 0) / patients.length) : 0, suffix: '/100', color: 'text-emerald-600', bg: 'bg-emerald-50' },
                  { label: 'Total Check-ins',    value: patients.reduce((a,p) => a + (p.total_checkins ?? 0), 0),                     suffix: '',    color: 'text-violet-600',  bg: 'bg-violet-50'  },
                  { label: 'Critical Cases',     value: patients.filter(p => p.status === 'Critical').length,                         suffix: '',    color: 'text-rose-600',    bg: 'bg-rose-50'    },
                ].map(s => (
                  <div key={s.label} className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
                    <p className="text-xs text-slate-500 font-medium mb-1">{s.label}</p>
                    <p className={`text-3xl font-black ${s.color}`}>{s.value}<span className="text-sm font-normal text-slate-400">{s.suffix}</span></p>
                    <div className={`mt-3 h-1.5 rounded-full ${s.bg} overflow-hidden`}>
                      <div className={`h-full rounded-full ${s.bg.replace('50','400')}`} style={{ width: `${Math.min(100, s.value)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              {/* Surgery breakdown */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
                <h3 className="font-bold text-slate-900 mb-4">Surgery Type Breakdown</h3>
                {patients.length === 0 ? (
                  <p className="text-slate-400 text-sm text-center py-8">No patients registered yet.</p>
                ) : (() => {
                  const counts: Record<string, number> = {};
                  patients.forEach(p => { counts[p.surgery_type] = (counts[p.surgery_type] || 0) + 1; });
                  const total = patients.length;
                  return (
                    <div className="space-y-3">
                      {Object.entries(counts).sort((a,b) => b[1] - a[1]).map(([surgery, count]) => (
                        <div key={surgery} className="flex items-center gap-3">
                          <div className="w-40 text-sm text-slate-600 font-medium truncate">{surgery}</div>
                          <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-500 rounded-full transition-all duration-700" style={{ width: `${(count/total)*100}%` }} />
                          </div>
                          <div className="w-16 text-xs font-bold text-slate-500 text-right">{count} ({Math.round((count/total)*100)}%)</div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
              {/* Status distribution */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
                  <h3 className="font-bold text-slate-900 mb-4">Patient Status Distribution</h3>
                  <div className="space-y-3">
                    {[
                      { label: 'Stable',     color: 'bg-emerald-500', textColor: 'text-emerald-700', count: patients.filter(p => p.status === 'Stable').length },
                      { label: 'Monitor',    color: 'bg-amber-500',   textColor: 'text-amber-700',   count: patients.filter(p => p.status === 'Monitor').length },
                      { label: 'Critical',   color: 'bg-rose-500',    textColor: 'text-rose-700',    count: patients.filter(p => p.status === 'Critical').length },
                      { label: 'Discharged', color: 'bg-slate-400',   textColor: 'text-slate-600',   count: patients.filter(p => p.status === 'Discharged').length },
                    ].map(s => (
                      <div key={s.label} className="flex items-center gap-3">
                        <div className={`w-3 h-3 rounded-full ${s.color} flex-shrink-0`} />
                        <div className="w-24 text-sm font-medium text-slate-600">{s.label}</div>
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${s.color} transition-all duration-700`} style={{ width: patients.length ? `${(s.count/patients.length)*100}%` : '0%' }} />
                        </div>
                        <span className={`text-sm font-black w-8 text-right ${s.textColor}`}>{s.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
                  <h3 className="font-bold text-slate-900 mb-4">Risk Level Distribution</h3>
                  <div className="space-y-3">
                    {[
                      { label: 'Low Risk',    color: 'bg-emerald-500', count: patients.filter(p => p.risk_level === 'Low').length },
                      { label: 'Medium Risk', color: 'bg-amber-500',   count: patients.filter(p => p.risk_level === 'Medium').length },
                      { label: 'High Risk',   color: 'bg-rose-500',    count: patients.filter(p => p.risk_level === 'High').length },
                    ].map(s => (
                      <div key={s.label} className="flex items-center gap-3">
                        <div className={`w-3 h-3 rounded-full ${s.color} flex-shrink-0`} />
                        <div className="w-24 text-sm font-medium text-slate-600">{s.label}</div>
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${s.color} transition-all`} style={{ width: patients.length ? `${(s.count/patients.length)*100}%` : '0%' }} />
                        </div>
                        <span className="text-sm font-black w-8 text-right text-slate-600">{s.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              {/* Patient table */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100">
                  <h3 className="font-bold text-slate-900">Full Patient Report</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-100">
                      <tr>
                        {['Patient','Surgery','Status','Score','Check-ins','Adherence','Last Check-in'].map(h => (
                          <th key={h} className="px-5 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {patients.map(p => (
                        <tr key={p._id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-5 py-3 font-bold text-slate-900">{p.name}<br/><span className="text-xs text-slate-400 font-normal">{p.age}y · {p.phone}</span></td>
                          <td className="px-5 py-3 text-slate-600">{p.surgery_type}</td>
                          <td className="px-5 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-bold ${p.status === 'Critical' ? 'bg-rose-100 text-rose-700' : p.status === 'Monitor' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>{p.status}</span></td>
                          <td className="px-5 py-3 font-black" style={{ color: (p as any).recovery_score >= 70 ? '#10b981' : (p as any).recovery_score >= 50 ? '#f59e0b' : '#ef4444' }}>{(p as any).recovery_score ?? '—'}</td>
                          <td className="px-5 py-3 text-slate-600">{p.total_checkins}</td>
                          <td className="px-5 py-3 text-slate-600">{p.medication_adherence_pct ?? '—'}%</td>
                          <td className="px-5 py-3 text-slate-500 text-xs">{p.last_checkin_at ? new Date(p.last_checkin_at).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }) : 'Never'}</td>
                        </tr>
                      ))}
                      {patients.length === 0 && (
                        <tr><td colSpan={7} className="text-center py-10 text-slate-400">No patient data available.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
          {activeTab === 'settings' && (
            <div className="space-y-6 animate-in fade-in duration-500 max-w-2xl">
              {/* Profile */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
                <h3 className="font-bold text-slate-900 mb-5">Account Profile</h3>
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-16 h-16 rounded-2xl bg-blue-600 flex items-center justify-center text-white font-bold text-xl">
                    {authUser?.name.split(' ').map((n:string) => n[0]).join('').slice(0,2)}
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 text-lg">{authUser?.name}</p>
                    <p className="text-sm text-slate-500">{authUser?.role} · {authUser?.hospital}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  {[
                    { label: 'Full Name',  value: authUser?.name     },
                    { label: 'Role',       value: authUser?.role     },
                    { label: 'Hospital',   value: authUser?.hospital },
                    { label: 'Account',    value: 'Active ✅'        },
                  ].map(f => (
                    <div key={f.label} className="bg-slate-50 rounded-xl p-3.5 border border-slate-100">
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-0.5">{f.label}</p>
                      <p className="text-sm font-bold text-slate-800">{f.value}</p>
                    </div>
                  ))}
                </div>
                <button onClick={handleLogout} className="mt-5 flex items-center gap-2 px-5 py-3 bg-rose-50 text-rose-600 font-bold rounded-xl hover:bg-rose-100 transition-colors text-sm border border-rose-100">
                  Sign Out of Dashboard
                </button>
              </div>
              {/* Notification settings */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
                <h3 className="font-bold text-slate-900 mb-4">Notification Preferences</h3>
                <div className="space-y-3">
                  {[
                    { label: 'Critical patient alerts',   sub: 'Instant notification when a patient turns Critical', on: true  },
                    { label: 'New check-in responses',    sub: 'Alert when a patient sends a WhatsApp check-in',    on: true  },
                    { label: 'Missed check-in warnings',  sub: 'Alert when a patient misses a scheduled check-in', on: true  },
                    { label: 'Daily summary digest',      sub: 'Morning summary of all patient statuses',          on: false },
                    { label: 'Medication non-adherence',  sub: 'Alert when patient reports skipping medication',   on: true  },
                  ].map(n => (
                    <div key={n.label} className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100">
                      <div>
                        <p className="text-sm font-bold text-slate-800">{n.label}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{n.sub}</p>
                      </div>
                      <div className={`w-11 h-6 rounded-full relative cursor-pointer transition-colors ${n.on ? 'bg-blue-600' : 'bg-slate-200'}`}>
                        <div className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-all ${n.on ? 'left-5' : 'left-0.5'}`} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              {/* System info */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
                <h3 className="font-bold text-slate-900 mb-4">System Information</h3>
                <div className="space-y-2.5">
                  {[
                    { label: 'Platform',        value: 'Kshema Hospital Management v1.0' },
                    { label: 'Database',         value: 'MongoDB (Connected)' },
                    { label: 'WhatsApp Provider',value: 'Twilio' },
                    { label: 'AI Analysis',      value: 'Gemini AI (Built-in)' },
                    { label: 'Total Patients',   value: String(patients.length) },
                    { label: 'Total Check-ins',  value: String(patients.reduce((a,p) => a + (p.total_checkins ?? 0), 0)) },
                  ].map(s => (
                    <div key={s.label} className="flex justify-between items-center py-2 border-b border-slate-50 last:border-0">
                      <span className="text-sm text-slate-500">{s.label}</span>
                      <span className="text-sm font-bold text-slate-800">{s.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {showForm       && <PatientForm onClose={() => setShowForm(false)} onSubmit={handleAddPatient} />}
      {selectedPatient && (
        <ConversationViewer patient={selectedPatient} checkins={patientCheckins} onClose={() => setSelectedPatient(null)} />
      )}

      {notifications.length > 0 && (
        <div className="fixed bottom-8 left-8 z-50 space-y-2">
          {notifications.slice(0,3).map((note, i) => (
            <div key={i} className="bg-slate-900 text-white px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-3">
              <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
              <p className="text-sm font-medium">{note}</p>
              <button onClick={() => setNotifications(prev => prev.filter((_, idx) => idx !== i))}
                className="ml-4 text-slate-400 hover:text-white"><X size={14} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
