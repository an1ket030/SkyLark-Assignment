'use client';

import React from 'react';
import {
  TrendingUp,
  PieChart,
  AlertOctagon,
  DollarSign,
  GitMerge,
  Clock,
  FileText,
  Compass,
} from 'lucide-react';

interface SuggestedPromptsProps {
  onSelectPrompt: (prompt: string) => void;
  disabled?: boolean;
}

const PROMPTS = [
  {
    icon: TrendingUp,
    label: 'Pipeline & Win Rate',
    prompt: "What's our total pipeline value and current win rate?",
    color: 'text-cyan-400',
  },
  {
    icon: PieChart,
    label: 'Deals by Sector',
    prompt: 'Break down our deals pipeline by sector.',
    color: 'text-sky-400',
  },
  {
    icon: AlertOctagon,
    label: 'Overdue Work Orders',
    prompt: 'Which work orders are overdue?',
    color: 'text-rose-400',
  },
  {
    icon: DollarSign,
    label: 'Billing & Collections',
    prompt: "What's our billing and collection health?",
    color: 'text-emerald-400',
  },
  {
    icon: GitMerge,
    label: 'Deals to WO Conversion',
    prompt: 'How many won deals have a corresponding work order?',
    color: 'text-indigo-400',
  },
  {
    icon: Clock,
    label: 'Project Cycle Time',
    prompt: 'What is the average project cycle time across our work orders?',
    color: 'text-amber-400',
  },
  {
    icon: Compass,
    label: 'Mining Sector Trends',
    prompt: 'What is the pipeline for Mining sector? Break it down by month.',
    color: 'text-teal-400',
  },
  {
    icon: FileText,
    label: 'Executive Brief',
    prompt: 'Prepare a structured leadership update with headline metrics.',
    color: 'text-purple-400',
  },
];

export function SuggestedPrompts({ onSelectPrompt, disabled }: SuggestedPromptsProps) {
  return (
    <div className="w-full">
      <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
        <span>Suggested Queries</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {PROMPTS.map((item, idx) => {
          const IconComponent = item.icon;
          return (
            <button
              key={idx}
              onClick={() => onSelectPrompt(item.prompt)}
              disabled={disabled}
              className="flex items-center gap-2 p-2.5 rounded-lg border border-cyan-500/10 bg-[#0B1320]/80 hover:bg-[#101C2E] hover:border-cyan-500/30 text-left transition-all group disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
            >
              <div className={`p-1.5 rounded-md bg-slate-900/90 border border-slate-800 ${item.color} group-hover:scale-105 transition-transform flex-shrink-0`}>
                <IconComponent className="h-3.5 w-3.5" />
              </div>
              <span className="text-xs font-medium text-slate-300 group-hover:text-cyan-200 truncate">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default SuggestedPrompts;
