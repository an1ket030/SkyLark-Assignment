'use client';

interface SuggestedPromptsProps {
  onSelect: (prompt: string) => void;
  disabled?: boolean;
}

const PROMPTS = [
  { icon: '📊', label: 'Pipeline overview', prompt: 'What\'s our total pipeline value and win rate?' },
  { icon: '🏭', label: 'Sector breakdown', prompt: 'Break down our deals pipeline by sector' },
  { icon: '⚠️', label: 'Overdue projects', prompt: 'Which work orders are overdue?' },
  { icon: '💰', label: 'Billing health', prompt: 'What\'s our billing and collection health?' },
  { icon: '📈', label: 'Monthly trend', prompt: 'Show me deal creation trend by month' },
  { icon: '🔗', label: 'Cross-board', prompt: 'How many won deals have a corresponding work order?' },
  { icon: '⏱️', label: 'Cycle time', prompt: 'What\'s our average project cycle time?' },
  { icon: '📋', label: 'Leadership update', prompt: 'Prepare a leadership update' },
];

export default function SuggestedPrompts({ onSelect, disabled }: SuggestedPromptsProps) {
  return (
    <div className="px-4 pb-4">
      <p className="text-xs text-slate-500 mb-2 font-medium uppercase tracking-wider">Suggested queries</p>
      <div className="flex flex-wrap gap-2">
        {PROMPTS.map(({ icon, label, prompt }) => (
          <button
            key={label}
            onClick={() => onSelect(prompt)}
            disabled={disabled}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800/60 border border-slate-700/50 text-slate-300 text-xs hover:bg-slate-700/60 hover:border-blue-500/40 hover:text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
          >
            <span>{icon}</span>
            <span>{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
