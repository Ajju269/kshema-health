import React from 'react';
import { 
  MoreHorizontal, 
  Phone, 
  MessageSquare, 
  Search,
  Filter,
  Plus,
  Calendar
} from 'lucide-react';
import { Patient } from '../types';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface PatientListProps {
  patients: Patient[];
  onAddPatient: () => void;
  onSelectPatient: (patient: Patient) => void;
}

export default function PatientList({ patients, onAddPatient, onSelectPatient }: PatientListProps) {
  const [search, setSearch] = React.useState('');
  const [filter, setFilter] = React.useState<string>('All');
  const filtered = patients
    .filter(p => filter === 'All' || p.status === filter)
    .filter(p =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.surgery_type.toLowerCase().includes(search.toLowerCase()) ||
      (p.doctor_assigned ?? '').toLowerCase().includes(search.toLowerCase()) ||
      (p.phone ?? '').includes(search)
    );
  const filterOptions = ['All', 'Stable', 'Monitor', 'Critical'];
  return (
    <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden animate-in slide-in-from-bottom-4 duration-500">
      <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h3 className="text-xl font-bold text-slate-900">Patient Directory</h3>
          <p className="text-sm text-slate-500">Manage and monitor all active recovery profiles</p>
        </div>
        <div className="flex gap-3 w-full sm:w-auto flex-wrap">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text" 
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by name, surgery, doctor..." 
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
            />
          </div>
          <div className="flex gap-1">
            {filterOptions.map(f => (
              <button key={f} onClick={() => setFilter(f)}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all ${filter === f ? 'bg-blue-600 text-white' : 'bg-slate-50 text-slate-500 border border-slate-200 hover:bg-slate-100'}`}>
                {f}
              </button>
            ))}
          </div>
          <button className="p-2 bg-slate-50 text-slate-600 rounded-xl border border-slate-200 hover:bg-slate-100 transition-colors">
            <Filter size={20} />
          </button>
          <button 
            onClick={onAddPatient}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-colors shadow-lg shadow-blue-200"
          >
            <Plus size={20} />
            <span>Add Patient</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-y border-slate-100">
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Patient Name</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Surgery Type</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Risk Level</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Recovery</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Next Check-in</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 && (
              <tr><td colSpan={7} className="text-center py-16 text-slate-400">
                <div className="flex flex-col items-center gap-2">
                  <span className="text-4xl">🔍</span>
                  <p className="font-medium text-slate-500">No patients found</p>
                  <p className="text-sm">Try a different search or filter.</p>
                </div>
              </td></tr>
            )}
            {filtered.map((patient) => (
              <tr 
                key={patient._id} 
                className="hover:bg-slate-50/50 transition-colors cursor-pointer group"
                onClick={() => onSelectPatient(patient)}
              >
                <td className="px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 font-bold">
                      {patient.name.split(' ').map(n => n[0]).join('')}
                    </div>
                    <div>
                      <p className="font-bold text-slate-900">{patient.name}</p>
                      <p className="text-xs text-slate-500">{patient.age} years • {patient.phone}</p>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <p className="text-sm font-medium text-slate-700">{patient.surgery_type}</p>
                  <p className="text-xs text-slate-500">{patient.disease}</p>
                </td>
                <td className="px-6 py-4">
                  <span className={cn(
                    "px-3 py-1 rounded-full text-xs font-bold",
                    patient.status === 'Stable' && "bg-emerald-50 text-emerald-600",
                    patient.status === 'Monitor' && "bg-amber-50 text-amber-600",
                    patient.status === 'Critical' && "bg-rose-50 text-rose-600 animate-pulse"
                  )}>
                    {patient.status}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <div className={cn(
                      "w-2 h-2 rounded-full",
                      patient.risk_level === 'Low' && "bg-emerald-500",
                      patient.risk_level === 'Medium' && "bg-amber-500",
                      patient.risk_level === 'High' && "bg-rose-500"
                    )} />
                    <span className="text-sm font-medium text-slate-700">{patient.risk_level}</span>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <div className="w-16 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          (patient as any).recovery_score >= 70 ? 'bg-emerald-500' :
                          (patient as any).recovery_score >= 45 ? 'bg-amber-500' : 'bg-rose-500'
                        }`}
                        style={{ width: `${(patient as any).recovery_score ?? 0}%` }}
                      />
                    </div>
                    <span className="text-xs font-bold text-slate-600">{(patient as any).recovery_score ?? '–'}</span>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <Calendar size={14} className="text-slate-400" />
                    <p className="text-sm text-slate-600">
                      {patient.next_checkin_at ? new Date(patient.next_checkin_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Not scheduled'}
                    </p>
                  </div>
                </td>
                <td className="px-6 py-4 text-right">
                  <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all">
                      <MessageSquare size={18} />
                    </button>
                    <button className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all">
                      <Phone size={18} />
                    </button>
                    <button className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-all">
                      <MoreHorizontal size={18} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
