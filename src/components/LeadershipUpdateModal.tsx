'use client';

import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  FileText,
  X,
  Copy,
  Check,
  Download,
  Loader2,
  Sparkles,
} from 'lucide-react';

interface LeadershipUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerate: () => Promise<string>;
}

export function LeadershipUpdateModal({
  isOpen,
  onClose,
  onGenerate,
}: LeadershipUpdateModalProps) {
  const [content, setContent] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleGenerate = async () => {
    setIsLoading(true);
    try {
      const text = await onGenerate();
      setContent(text);
    } catch (err: any) {
      setContent(
        `Failed to generate leadership update: ${err?.message || 'Server error'}.\n\nPlease check your connection or wait a moment for the rate limit window to reset and click **Refresh Data** below.`
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Skylark_Leadership_Update_${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative flex flex-col w-full max-w-4xl max-h-[88vh] rounded-2xl border border-cyan-500/30 bg-[#0A101C] shadow-[0_0_50px_rgba(0,229,255,0.15)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-[#0E1624]/90">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <span>Executive Leadership Brief</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  Ready to Export
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Automated cross-board business intelligence synthesis for Skylark founders
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6 text-sm text-slate-200">
          {!content && !isLoading && (
            <div className="flex flex-col items-center justify-center py-16 text-center space-y-4">
              <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 shadow-inner">
                <Sparkles className="h-8 w-8" />
              </div>
              <div className="max-w-md space-y-1.5">
                <h3 className="font-semibold text-slate-200 text-base">
                  Generate Real-time Leadership Update
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Synthesizes headline pipeline revenue, weighted pipeline, sectoral breakdown,
                  work order delivery milestones, billing status, and overdue accounts.
                </p>
              </div>
              <button
                onClick={handleGenerate}
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-sky-600 hover:from-cyan-400 hover:to-sky-500 text-slate-950 font-semibold text-xs transition-all shadow-[0_0_15px_rgba(0,229,255,0.3)] active:scale-95"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Generate Executive Brief</span>
              </button>
            </div>
          )}

          {isLoading && (
            <div className="flex flex-col items-center justify-center py-20 space-y-3">
              <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
              <p className="text-xs font-mono text-cyan-300 tracking-wide">
                Querying Deals & Work Orders boards...
              </p>
            </div>
          )}

          {content && !isLoading && (
            <div className="prose prose-invert prose-sm max-w-none">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  table: ({ children }) => (
                    <div className="table-wrapper">
                      <table className="skylark-table">{children}</table>
                    </div>
                  ),
                  th: ({ children }) => <th>{children}</th>,
                  td: ({ children }) => <td>{children}</td>,
                  thead: ({ children }) => <thead>{children}</thead>,
                  tbody: ({ children }) => <tbody>{children}</tbody>,
                  tr: ({ children }) => <tr>{children}</tr>,
                  h1: ({ children }) => (
                    <h1 className="text-lg font-bold text-cyan-300 pb-2 border-b border-slate-800">
                      {children}
                    </h1>
                  ),
                  h2: ({ children }) => (
                    <h2 className="text-sm font-semibold text-cyan-300 mt-4 mb-2">
                      {children}
                    </h2>
                  ),
                  h3: ({ children }) => (
                    <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider mt-3 mb-1">
                      {children}
                    </h3>
                  ),
                  strong: ({ children }) => (
                    <strong className="font-semibold text-white">
                      {children}
                    </strong>
                  ),
                }}
              >
                {content}
              </ReactMarkdown>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {content && !isLoading && (
          <div className="flex items-center justify-between px-6 py-3.5 border-t border-slate-800 bg-[#0E1624]/90">
            <button
              onClick={handleGenerate}
              className="text-xs text-slate-400 hover:text-cyan-300 transition-colors"
            >
              Refresh Data
            </button>

            <div className="flex items-center gap-2.5">
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-600 bg-slate-800/80 text-xs font-medium text-slate-200 transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Markdown</span>
                  </>
                )}
              </button>

              <button
                onClick={handleDownload}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-sky-600 hover:from-cyan-400 hover:to-sky-500 text-slate-950 font-semibold text-xs transition-all shadow-[0_0_10px_rgba(0,229,255,0.25)]"
              >
                <Download className="h-3.5 w-3.5 text-slate-950" />
                <span>Download .md</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default LeadershipUpdateModal;
