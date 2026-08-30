'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import ChatMessage from '@/components/ChatMessage';
import ChatInput from '@/components/ChatInput';
import SuggestedPrompts from '@/components/SuggestedPrompts';
import LeadershipUpdateModal from '@/components/LeadershipUpdateModal';
import type { ChatMessage as ChatMsg } from '@/lib/agent/types';
import type { AgentResponse } from '@/lib/agent/types';

const WELCOME_MESSAGE: ChatMsg = {
  role: 'assistant',
  content: `# Welcome to Skylark Drones BI Agent 👋

I have live access to your **Deals** pipeline and **Work Orders** data on Monday.com. Ask me anything about:

- **Pipeline & Revenue** — total value, win rates, stage breakdown
- **Sector Performance** — which verticals are driving the most value
- **Operational Health** — work order status, overdue projects, cycle times
- **Billing & Collections** — invoice status, receivables, collection rates
- **Cross-board insights** — how deals convert into work orders

Or click **Prepare Leadership Update** in the header to generate an executive summary of everything.

_All data is fetched live from Monday.com — no numbers are cached or hardcoded._`,
  qualityReports: [],
  toolsUsed: [],
  timestamp: new Date().toISOString(),
};

export default function HomePage() {
  const [messages, setMessages] = useState<ChatMsg[]>([WELCOME_MESSAGE]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leadershipContent, setLeadershipContent] = useState<string | null>(null);
  const [healthStatus, setHealthStatus] = useState<'checking' | 'ok' | 'degraded'>('checking');
  const scrollRef = useRef<HTMLDivElement>(null);

  // Check health on mount
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data: { status: string }) => {
        setHealthStatus(data.status === 'healthy' ? 'ok' : 'degraded');
      })
      .catch(() => setHealthStatus('degraded'));
  }, []);

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const sendMessage = useCallback(async (userMessage: string) => {
    if (loading) return;
    setError(null);

    const userMsg: ChatMsg = {
      role: 'user',
      content: userMessage,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    // Build history (exclude the welcome message which is a system msg)
    const history = messages.filter((m) => m.role === 'user' || (m.role === 'assistant' && m !== WELCOME_MESSAGE));

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history, userMessage }),
      });

      const data = await res.json() as AgentResponse & { error?: string };

      if (!res.ok || data.error) {
        throw new Error(data.error ?? `Server error ${res.status}`);
      }

      const assistantMsg: ChatMsg = {
        role: 'assistant',
        content: data.content,
        qualityReports: data.qualityReports ?? [],
        toolsUsed: data.toolsUsed ?? [],
        timestamp: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantMsg]);

      // If this was a leadership update, also open the modal
      if (
        data.toolsUsed?.includes('generate_leadership_update') &&
        data.content.length > 200
      ) {
        setLeadershipContent(data.content);
      }
    } catch (err) {
      setError((err as Error).message);
      const errMsg: ChatMsg = {
        role: 'assistant',
        content: `❌ **Error**: ${(err as Error).message}\n\nPlease check your API configuration and try again.`,
        qualityReports: [],
        toolsUsed: [],
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setLoading(false);
    }
  }, [loading, messages]);

  function handleLeadershipUpdate() {
    sendMessage('Prepare a leadership update with all key metrics');
  }

  const statusDot =
    healthStatus === 'ok'
      ? 'bg-emerald-400'
      : healthStatus === 'degraded'
        ? 'bg-amber-400'
        : 'bg-slate-500 animate-pulse';

  const statusLabel =
    healthStatus === 'ok'
      ? 'Connected'
      : healthStatus === 'degraded'
        ? 'Partial setup — check /api/health'
        : 'Checking…';

  return (
    <div className="relative z-10 flex flex-col h-screen max-h-screen">
      {/* Header */}
      <header className="flex-shrink-0 flex items-center justify-between px-6 py-4 bg-slate-950/80 backdrop-blur-md border-b border-slate-800/50">
        <div className="flex items-center gap-3">
          {/* Logo */}
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 via-blue-600 to-violet-600 flex items-center justify-center shadow-lg shadow-blue-500/30">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
            </svg>
          </div>
          <div>
            <h1 className="text-sm font-bold text-white tracking-tight">Skylark Drones BI</h1>
            <div className="flex items-center gap-1.5">
              <div className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
              <span className="text-[10px] text-slate-500">{statusLabel}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Monday.com badge */}
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800/60 border border-slate-700/50 text-slate-400 text-xs">
            <div className="w-2 h-2 rounded-full bg-orange-400" />
            Monday.com Live
          </div>

          {/* Leadership Update CTA */}
          <button
            onClick={handleLeadershipUpdate}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-medium hover:from-blue-500 hover:to-violet-500 shadow-lg shadow-blue-500/20 hover:shadow-blue-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span className="hidden sm:inline">Leadership Update</span>
          </button>
        </div>
      </header>

      {/* Configuration warning */}
      {healthStatus === 'degraded' && (
        <div className="flex-shrink-0 flex items-center gap-2 px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-amber-300 text-xs">
          <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>
            Setup incomplete. Visit{' '}
            <a href="/api/health" target="_blank" className="underline hover:text-amber-200">
              /api/health
            </a>{' '}
            to see what&apos;s missing. You need <code className="bg-amber-500/20 px-1 rounded">MONDAY_API_TOKEN</code> and <code className="bg-amber-500/20 px-1 rounded">GEMINI_API_KEY</code> in your environment, and both boards must be set up.
          </span>
        </div>
      )}

      {/* Message list */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-6 space-y-1">
        <div className="max-w-3xl mx-auto">
          {messages.map((msg, i) => (
            <ChatMessage key={i} message={msg} />
          ))}

          {/* Loading indicator */}
          {loading && (
            <div className="flex justify-start mb-4">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-white text-xs font-bold mr-3 mt-1 flex-shrink-0 shadow-lg shadow-blue-500/25">
                S
              </div>
              <div className="bg-slate-800/80 backdrop-blur-sm border border-slate-700/50 rounded-2xl rounded-tl-sm px-4 py-3">
                <div className="flex items-center gap-2 text-slate-400 text-sm">
                  <div className="flex gap-1">
                    <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                  <span className="text-xs text-slate-500">Querying Monday.com and computing…</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Suggested prompts — only show when conversation is fresh */}
      {messages.length <= 1 && (
        <div className="flex-shrink-0 max-w-3xl mx-auto w-full">
          <SuggestedPrompts onSelect={sendMessage} disabled={loading} />
        </div>
      )}

      {/* Input */}
      <div className="flex-shrink-0 max-w-3xl mx-auto w-full">
        <ChatInput
          onSend={sendMessage}
          disabled={loading}
          placeholder="Ask about pipeline, revenue, sector performance, billing health…"
        />
      </div>

      {/* Leadership update modal */}
      {leadershipContent && (
        <LeadershipUpdateModal
          content={leadershipContent}
          onClose={() => setLeadershipContent(null)}
        />
      )}
    </div>
  );
}
