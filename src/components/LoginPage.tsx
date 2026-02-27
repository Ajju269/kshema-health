import React, { useState } from 'react';
import { Shield, Activity, Eye, EyeOff, Lock, Mail, AlertCircle, Loader2 } from 'lucide-react';

interface LoginPageProps {
  onLogin:        (token: string, user: { name: string; role: string; hospital: string }) => void;
  onSwitchSignup: () => void;
}

export default function LoginPage({ onLogin, onSwitchSignup }: LoginPageProps) {
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res  = await fetch('/api/auth/login', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid credentials. Please try again.');
      } else {
        localStorage.setItem('kshema_token', data.token);
        localStorage.setItem('kshema_user',  JSON.stringify(data.user));
        onLogin(data.token, data.user);
      }
    } catch {
      setError('Unable to connect to server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (role: 'admin' | 'doctor' | 'nurse') => {
    const creds = {
      admin:  { email: 'admin@kshema.health',  password: 'Admin@123'  },
      doctor: { email: 'doctor@kshema.health', password: 'Doctor@123' },
      nurse:  { email: 'nurse@kshema.health',  password: 'Nurse@123'  },
    };
    setEmail(creds[role].email);
    setPassword(creds[role].password);
    setError('');
  };

  return (
    <div className="min-h-screen bg-slate-950 flex">

      {/* ── Left dark panel ─────────────────────────────────── */}
      <div className="hidden lg:flex lg:w-1/2 relative flex-col justify-between p-14 overflow-hidden">
        <div className="absolute inset-0" style={{
          backgroundImage: `linear-gradient(rgba(37,99,235,0.07) 1px,transparent 1px),linear-gradient(90deg,rgba(37,99,235,0.07) 1px,transparent 1px)`,
          backgroundSize: '48px 48px',
        }} />
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />

        {/* Logo */}
        <div className="relative flex items-center gap-3 z-10">
          <div className="relative w-11 h-11 flex items-center justify-center">
            <Shield size={44} className="text-blue-500" strokeWidth={1.5} />
            <Activity size={18} className="absolute text-emerald-400" strokeWidth={3} />
          </div>
          <div>
            <span className="text-white font-bold text-2xl tracking-tight">Kshema</span>
            <p className="text-[10px] text-emerald-400 font-bold uppercase tracking-widest">Health Guard</p>
          </div>
        </div>

        {/* Centre */}
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-bold px-3 py-1.5 rounded-full mb-6 tracking-wider uppercase">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
            Hospital Management System
          </div>
          <h1 className="text-5xl font-black text-white leading-tight mb-4">
            Intelligent<br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400">
              Recovery
            </span><br />
            Monitoring
          </h1>
          <p className="text-slate-400 text-lg leading-relaxed max-w-md">
            AI-powered post-discharge care that tracks every patient —
            in their language, on their terms, around the clock.
          </p>
          <div className="grid grid-cols-3 gap-4 mt-10">
            {[
              { value: '95%',  label: 'Follow-up Rate' },
              { value: '< 2m', label: 'Patient Setup'  },
              { value: '60%',  label: 'Fewer Readmits' },
            ].map(s => (
              <div key={s.label} className="bg-white/5 border border-white/8 rounded-2xl p-4 backdrop-blur-sm">
                <div className="text-2xl font-black text-white mb-1">{s.value}</div>
                <div className="text-xs text-slate-500 font-medium">{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10">
          <p className="text-slate-600 text-sm italic">
            "ఏ రోగి వెనుకబడకూడదు &nbsp;·&nbsp; कोई भी मरीज पीछे न छूटे &nbsp;·&nbsp; No patient left behind"
          </p>
        </div>
      </div>

      {/* ── Right white panel — form ─────────────────────── */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-16 bg-white">
        <div className="w-full max-w-md">

          {/* Mobile logo */}
          <div className="flex lg:hidden items-center gap-3 mb-10">
            <div className="relative w-10 h-10 flex items-center justify-center">
              <Shield size={40} className="text-blue-600" strokeWidth={1.5} />
              <Activity size={16} className="absolute text-emerald-500" strokeWidth={3} />
            </div>
            <div>
              <span className="text-slate-900 font-bold text-xl">Kshema</span>
              <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-widest">Health Guard</p>
            </div>
          </div>

          <h2 className="text-3xl font-black text-slate-900 mb-1">Welcome back</h2>
          <p className="text-slate-500 mb-8">Sign in to your hospital dashboard</p>

          {error && (
            <div className="flex items-start gap-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl px-4 py-3 mb-6">
              <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
              <p className="text-sm font-medium">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Email */}
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">Email address</label>
              <div className="relative">
                <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="email" required value={email} onChange={e => setEmail(e.target.value)}
                  placeholder="doctor@hospital.com"
                  className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all text-sm"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">Password</label>
              <div className="relative">
                <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPass ? 'text' : 'password'} required value={password} onChange={e => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-11 pr-12 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all text-sm"
                />
                <button type="button" onClick={() => setShowPass(v => !v)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors">
                  {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {/* Submit */}
            <button
              type="submit" disabled={loading}
              className="w-full py-4 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold rounded-xl transition-all shadow-lg shadow-blue-200 flex items-center justify-center gap-2 text-sm mt-2"
            >
              {loading
                ? <><Loader2 size={18} className="animate-spin" /> Signing in…</>
                : 'Sign in to Dashboard'
              }
            </button>
          </form>

          {/* Switch to sign up */}
          <p className="text-center text-sm text-slate-500 mt-6">
            Don't have an account?{' '}
            <button onClick={onSwitchSignup} className="text-blue-600 font-bold hover:underline">
              Create one
            </button>
          </p>

          {/* Demo credentials */}
          <div className="mt-6 p-5 bg-slate-50 border border-slate-100 rounded-2xl">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
              Demo Accounts — click to fill
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(['admin', 'doctor', 'nurse'] as const).map(role => (
                <button key={role} type="button" onClick={() => fillDemo(role)}
                  className="py-2 px-3 bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50 rounded-xl text-xs font-bold text-slate-600 hover:text-blue-600 transition-all capitalize">
                  {role === 'admin' ? '🏥 Admin' : role === 'doctor' ? '👨‍⚕️ Doctor' : '👩‍⚕️ Nurse'}
                </button>
              ))}
            </div>
          </div>

          <p className="text-center text-xs text-slate-400 mt-6">
            Kshema Hospital Management Platform &nbsp;·&nbsp; v1.0
          </p>
        </div>
      </div>
    </div>
  );
}
