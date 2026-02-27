import React from 'react';
import { 
  LayoutDashboard, 
  Users, 
  AlertCircle, 
  MessageSquare, 
  BarChart3, 
  Settings,
  Shield,
  Activity
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export default function Sidebar({ activeTab, setActiveTab }: SidebarProps) {
  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'patients', label: 'Patients', icon: Users },
    { id: 'alerts', label: 'Alerts', icon: AlertCircle },
    { id: 'conversations', label: 'Conversations', icon: MessageSquare },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="w-64 bg-white border-r border-slate-200 h-screen flex flex-col sticky top-0">
      <div className="p-6 flex items-center gap-3">
        <div className="relative w-10 h-10 flex items-center justify-center">
          <Shield size={40} className="text-blue-800 fill-blue-50" />
          <Activity size={18} className="absolute text-emerald-600" strokeWidth={3} />
        </div>
        <div>
          <h1 className="font-bold text-slate-900 text-xl leading-tight tracking-tight">Kshema</h1>
          <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-widest">Health Guard</p>
        </div>
      </div>

      <nav className="flex-1 px-4 py-4 space-y-1">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={cn(
                "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group",
                isActive 
                  ? "bg-blue-50 text-blue-600 shadow-sm" 
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              <Icon size={20} className={cn(
                "transition-colors",
                isActive ? "text-blue-600" : "text-slate-400 group-hover:text-slate-600"
              )} />
              <span className="font-medium">{item.label}</span>
              {isActive && (
                <div className="ml-auto w-1.5 h-1.5 rounded-full bg-blue-600" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 mt-auto">
        <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Support</p>
          <button className="w-full text-left text-sm font-medium text-slate-700 hover:text-blue-600 transition-colors">
            Help Center
          </button>
          <button className="w-full text-left text-sm font-medium text-slate-700 hover:text-blue-600 transition-colors mt-2">
            Contact Doctor
          </button>
        </div>
      </div>
    </div>
  );
}
