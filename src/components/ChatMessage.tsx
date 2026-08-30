'use client';

import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Bot, User, Copy, Check } from 'lucide-react';
import { QualityBadge } from './QualityBadge';
import type { DataQualityReport } from '@/lib/normalization/types';

export interface ChatMessageProps {
  role: 'user' | 'assistant';
  content: string;
  qualityReports?: DataQualityReport[];
  toolsUsed?: string[];
  timestamp?: string;
  isStreaming?: boolean;
}

export function ChatMessage({
  role,
  content,
  qualityReports = [],
  toolsUsed = [],
  timestamp,
  isStreaming,
}: ChatMessageProps) {
  const isUser = role === 'user';
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className={`group flex w-full gap-3.5 px-4 py-3.5 transition-colors ${
        isUser
          ? 'justify-end'
          : 'bg-[#0B1320]/60 border-y border-[#0EA5E9]/10'
      }`}
    >
      {!isUser && (
        <div className="flex-shrink-0 flex items-start pt-0.5">
          <div className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#0284C7]/25 to-[#00E5FF]/20 border border-[#00E5FF]/30 text-[#00E5FF] shadow-[0_0_12px_rgba(0,229,255,0.2)]">
            <Bot className="h-4 w-4" />
            <span className="absolute -bottom-0.5 -right-0.5 flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00E5FF] opacity-60"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00E5FF]"></span>
            </span>
          </div>
        </div>
      )}

      <div
        className={`flex flex-col space-y-2 max-w-[92%] sm:max-w-[85%] ${
          isUser ? 'items-end' : 'items-start flex-1 min-w-0'
        }`}
      >
        {/* User Bubble */}
        {isUser ? (
          <div className="relative rounded-2xl rounded-tr-sm bg-gradient-to-r from-[#0284C7] to-[#0369A1] px-4 py-2.5 text-sm text-white shadow-md border border-cyan-400/20">
            <p className="whitespace-pre-wrap leading-relaxed">{content}</p>
            {timestamp && (
              <span suppressHydrationWarning className="mt-1 block text-right text-[10px] text-cyan-200/60 font-mono">
                {timestamp}
              </span>
            )}
          </div>
        ) : (
          /* Assistant Message Content */
          <div className="w-full text-slate-100 text-sm leading-relaxed">
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-800/80 mb-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-xs text-slate-300 tracking-wide uppercase">
                  Skylark Intelligence
                </span>
                {toolsUsed.length > 0 && (
                  <div className="flex items-center gap-1">
                    {toolsUsed.map((tool, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-900/80 text-cyan-400 border border-cyan-500/20"
                      >
                        {tool.replace('query_', '').replace(/_/g, ' ')}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {timestamp && (
                  <span suppressHydrationWarning className="text-[10px] text-slate-500 font-mono">
                    {timestamp}
                  </span>
                )}
                <button
                  onClick={handleCopy}
                  title="Copy response"
                  className="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-slate-400 hover:text-cyan-400 rounded hover:bg-slate-800"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Markdown Body with custom GFM Table styling */}
            <div className="prose prose-invert prose-sm max-w-none text-slate-200 space-y-2">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  // Responsive Table Wrapper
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

                  // Headers
                  h1: ({ children }) => (
                    <h1 className="text-base font-bold text-cyan-300 mt-4 mb-2 pb-1 border-b border-cyan-500/20">
                      {children}
                    </h1>
                  ),
                  h2: ({ children }) => (
                    <h2 className="text-sm font-semibold text-cyan-300 mt-3 mb-1.5">
                      {children}
                    </h2>
                  ),
                  h3: ({ children }) => (
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300 mt-2 mb-1">
                      {children}
                    </h3>
                  ),

                  // Paragraphs & Lists
                  p: ({ children }) => (
                    <p className="leading-relaxed mb-2 last:mb-0 text-slate-200">
                      {children}
                    </p>
                  ),
                  ul: ({ children }) => (
                    <ul className="list-disc list-outside pl-4 space-y-1 my-2 text-slate-200">
                      {children}
                    </ul>
                  ),
                  ol: ({ children }) => (
                    <ol className="list-decimal list-outside pl-4 space-y-1 my-2 text-slate-200">
                      {children}
                    </ol>
                  ),
                  li: ({ children }) => (
                    <li className="leading-relaxed">{children}</li>
                  ),

                  // Code & formatting
                  code: ({ className, children, ...props }) => {
                    const isInline = !className;
                    return isInline ? (
                      <code
                        className="px-1.5 py-0.5 rounded bg-slate-900/90 text-cyan-300 font-mono text-xs border border-cyan-500/20"
                        {...props}
                      >
                        {children}
                      </code>
                    ) : (
                      <pre className="p-3 rounded-lg bg-slate-950/90 border border-slate-800 text-cyan-200 font-mono text-xs overflow-x-auto my-2">
                        <code>{children}</code>
                      </pre>
                    );
                  },

                  // Blockquote
                  blockquote: ({ children }) => (
                    <blockquote className="border-l-2 border-cyan-400/60 pl-3 py-1 my-2 bg-cyan-950/15 text-slate-300 text-xs italic rounded-r">
                      {children}
                    </blockquote>
                  ),

                  // Strong & Links
                  strong: ({ children }) => (
                    <strong className="font-semibold text-white">
                      {children}
                    </strong>
                  ),
                  a: ({ href, children }) => (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2"
                    >
                      {children}
                    </a>
                  ),
                }}
              >
                {content}
              </ReactMarkdown>

              {isStreaming && (
                <span className="inline-block h-4 w-1.5 ml-1 bg-cyan-400 animate-pulse" />
              )}
            </div>

            {/* Quality Reports (Badge & Drawer) */}
            {qualityReports && qualityReports.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 pt-2 border-t border-slate-800/60">
                {qualityReports.map((report, idx) => (
                  <QualityBadge key={idx} report={report} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {isUser && (
        <div className="flex-shrink-0 flex items-start pt-0.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 border border-slate-700 text-slate-300">
            <User className="h-4 w-4" />
          </div>
        </div>
      )}
    </div>
  );
}

export default ChatMessage;
