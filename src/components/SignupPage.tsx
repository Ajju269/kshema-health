import React, { useState } from 'react';
import {
  Shield, Activity, Eye, EyeOff, Lock, Mail, User,
  Building2, Stethoscope, AlertCircle, Loader2, CheckCircle2,
} from 'lucide-react';

interface SignupPageProps {
  onLogin:       (token: string, user: { name: string; role: string; hospital: string }) => void;
  onSwitchLogin: () => void;
}

const ROLES = [
  'Hospital Admin',
  'Senior Doctor',
  'Junior Doctor',
  'Head Nurse',
  'Staff Nurse',
  'Lab Technician',
  'Pharmacist',
];

function PasswordStrength({ password }: { password: string }) {
  const checks = [
    { label: 'At least 8 characters', ok: password.length >= 8 },
    { label: 'Uppercase letter',       ok: /[A-Z]/.test(password) },
    { label: 'Number',                 ok: /[0-9]/.test(password) },
    { label: 'Special character',      ok: /[^A-Za-z0-9]/.test(password) },
  ];
  const score = checks.filter(c => c.ok).length;
  const bar   = ['bg-rose-400', 'bg-orange-400', 'bg-yellow-400', 'bg-emerald-500'][score - 1] ?? 'bg-slate-200';
  const label = ['', 'Weak', 'Fair', 'Good', 'Strong'][score];

  if (!password) return null;

  return (
    <div className="mt-2 space-y-2">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${i < score ? bar : 'bg-slate-100'}`} />
        ))}
        <span className={`text-[10px] font-bold ml-2 ${bar.replace('bg-', 'text-')}`}>{label}</span>
      </div>
      <div className="grid grid-cols-2 gap-1">
        {checks.map(c => (
          <div key={c.label} className={`flex items-center gap-1.5 text-[11px] ${c.ok ? 'text-emerald-600' : 'text-slate-400'}`}>
            <CheckCircle2 size={11} className={c.ok ? 'text-emerald-500' : 'text-slate-300'} />
            {c.label}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SignupPage({ onLogin, onSwitchLogin }: SignupPageProps) {
  const [form, setForm] = useState({
    name: '', email: '', password: '', confirmPassword: '',
    role: 'Senior Doctor', hospital: '',
  });
  const [showPass,    setShowPass]    = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState('');
  const [success,     setSuccess]     = useState('');

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setLoading(true);
    try {
      const res  = await fetch('/api/auth/register', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          name:     form.name.trim(),
          email:    form.email.trim(),
          password: form.password,
          role:     form.role,
          hospital: form.hospital.trim(),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Registration failed. Please try again.');
      } else {
        // Auto-login after successful registration
        localStorage.setItem('kshema_token', data.token);
        localStorage.setItem('kshema_user',  JSON.stringify(data.user));
        setSuccess(`Welcome, ${data.user.name}! Redirecting…`);
        setTimeout(() => onLogin(data.token, data.user), 900);
      }
    } catch {
      setError('Unable to connect to server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex">

      {/* ── Left dark panel ─────────────────────────────── */}
      <div className="hidden lg:flex lg:w-[45%] relative flex-col justify-between p-14 overflow-hidden">
        {/* Grid bg */}
        <div className="absolute inset-0" style={{
          backgroundImage: `linear-gradient(rgba(37,99,235,0.07) 1px,transparent 1px),linear-gradient(90deg,rgba(37,99,235,0.07) 1px,transparent 1px)`,
          backgroundSize: '48px 48px',
        }} />
        <div className="absolute top-1/3 left-1/4 w-80 h-80 bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-1/4 right-1/3 w-56 h-56 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />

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
          <div className="inline-flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold px-3 py-1.5 rounded-full mb-6 tracking-wider uppercase">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Create Your Account
          </div>
          <h1 className="text-4xl font-black text-white leading-tight mb-4">
            Join the<br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400">
              Kshema Network
            </span><br />
            of Care
          </h1>
          <p className="text-slate-400 text-base leading-relaxed max-w-sm">
            Register your hospital staff account and start monitoring
            patient recovery — in their language, around the clock.
          </p>

          {/* Role badges */}
          <div className="mt-8 flex flex-wrap gap-2">
            {['Hospital Admin', 'Senior Doctor', 'Head Nurse', 'Pharmacist'].map(r => (
              <span key={r} className="px-3 py-1.5 bg-white/5 border border-white/10 text-slate-400 text-xs font-medium rounded-full">
                {r}
              </span>
            ))}
          </div>
        </div>

        {/* Bottom */}
        <p className="relative z-10 text-slate-600 text-sm italic">
          "ఏ రోగి వెనుకబడకూడదు &nbsp;·&nbsp; कोई भी मरीज पीछे न छूटे &nbsp;·&nbsp; No patient left behind"
        </p>
      </div>

      {/* ── Right white panel — form ─────────────────────── */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12 bg-white overflow-y-auto">
        <div className="w-full max-w-md py-6">

          {/* Mobile logo */}
          <div className="flex lg:hidden items-center gap-3 mb-8">
            <div className="relative w-10 h-10 flex items-center justify-center">
              <Shield size={40} className="text-blue-600" strokeWidth={1.5} />
              <Activity size={16} className="absolute text-emerald-500" strokeWidth={3} />
            </div>
            <div>
              <span className="text-slate-900 font-bold text-xl">Kshema</span>
              <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-widest">Health Guard</p>
            </div>
          </div>

          <h2 className="text-3xl font-black text-slate-900 mb-1">Create account</h2>
          <p className="text-slate-500 mb-7">Register to access the hospital dashboard</p>

          {/* Alerts */}
          {error && (
            <div className="flex items-start gap-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl px-4 py-3 mb-5">
              <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
              <p className="text-sm font-medium">{error}</p>
            </div>
          )}
          {success && (
            <div className="flex items-start gap-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-2xl px-4 py-3 mb-5">
              <CheckCircle2 size={18} className="flex-shrink-0 mt-0.5" />
              <p className="text-sm font-medium">{success}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">

            {/* Full Name */}
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">Full Name</label>
              <div className="relative">
                <User size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  required type="text" value={form.name} onChange={set('name')}
                  placeholder="Dr. Sarah Smith"
                  className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
                />
              </div>
            </div>

            {/* Email */}
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">Work Email</label>
              <div className="relative">
                <Mail size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  required type="email" value={form.email} onChange={set('email')}
                  placeholder="you@yourhospital.com"
                  className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
                />
              </div>
            </div>

            {/* Role + Hospital — 2 column */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">Role</label>
                <div className="relative">
                  <Stethoscope size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <select
                    value={form.role} onChange={set('role')}
                    className="w-full pl-10 pr-3 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all appearance-none"
                  >
                    {ROLES.map(r => <option key={r}>{r}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">Hospital</label>
                <div className="relative">
                  <Building2 size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    required type="text" value={form.hospital} onChange={set('hospital')}
                    placeholder="Apollo Hospital"
                    className="w-full pl-10 pr-3 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
                  />
                </div>
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  required type={showPass ? 'text' : 'password'} value={form.password} onChange={set('password')}
                  placeholder="Create a strong password"
                  className="w-full pl-11 pr-12 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
                />
                <button type="button" onClick={() => setShowPass(v => !v)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors">
                  {showPass ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              <PasswordStrength password={form.password} />
            </div>

            {/* Confirm Password */}
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">Confirm Password</label>
              <div className="relative">
                <Lock size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  required type={showConfirm ? 'text' : 'password'} value={form.confirmPassword} onChange={set('confirmPassword')}
                  placeholder="Repeat your password"
                  className={`w-full pl-11 pr-12 py-3.5 bg-slate-50 border rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-all ${
                    form.confirmPassword && form.confirmPassword !== form.password
                      ? 'border-rose-300 focus:ring-rose-500/25 focus:border-rose-400'
                      : form.confirmPassword && form.confirmPassword === form.password
                      ? 'border-emerald-300 focus:ring-emerald-500/25 focus:border-emerald-400'
                      : 'border-slate-200 focus:ring-blue-500/25 focus:border-blue-500'
                  }`}
                />
                <button type="button" onClick={() => setShowConfirm(v => !v)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors">
                  {showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
                {form.confirmPassword && form.confirmPassword === form.password && (
                  <CheckCircle2 size={16} className="absolute right-11 top-1/2 -translate-y-1/2 text-emerald-500" />
                )}
              </div>
            </div>

            {/* Submit */}
            <button
              type="submit" disabled={loading}
              className="w-full py-4 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold rounded-xl transition-all shadow-lg shadow-blue-200 flex items-center justify-center gap-2 text-sm mt-1"
            >
              {loading
                ? <><Loader2 size={18} className="animate-spin" /> Creating account…</>
                : 'Create Account & Sign In'}
            </button>
          </form>

          {/* Switch to login */}
          <p className="text-center text-sm text-slate-500 mt-6">
            Already have an account?{' '}
            <button onClick={onSwitchLogin} className="text-blue-600 font-bold hover:underline">
              Sign in
            </button>
          </p>

          <p className="text-center text-xs text-slate-400 mt-4">
            Kshema Hospital Management Platform &nbsp;·&nbsp; v1.0
          </p>
        </div>
      </div>
    </div>
  );
}
