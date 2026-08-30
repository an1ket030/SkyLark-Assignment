'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  FileText,
  RotateCcw,
  Sparkles,
  Layers,
  Database,
  Radio,
  BarChart2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { ChatMessage } from '@/components/ChatMessage';
import { ChatInput } from '@/components/ChatInput';
import { SuggestedPrompts } from '@/components/SuggestedPrompts';
import { LeadershipUpdateModal } from '@/components/LeadershipUpdateModal';
import type { ChatMessage as ChatMsg, AgentResponse } from '@/lib/agent/types';

const WELCOME_MESSAGE: ChatMsg = {
  role: 'assistant',
  content: `### Skylark Drones Business Intelligence Agent

I have live, read-only connectivity to your **Deals** and **Work Orders** boards on Monday.com. 

You can ask me founder-level questions about:
- **Pipeline & Revenue:** Total pipeline value, weighted value, win rate, and deal stage distributions.
- **Sectoral Performance:** Performance across Mining, Powerline, Renewables, Railways, and Construction.
- **Operational Health:** Work order delivery status, overdue projects, and project cycle times.
- **Billing & Collections:** Invoiced amounts, collections, receivables, and unbilled contract balances.
- **Cross-Board Conversion:** Tracking won deals to their corresponding operational work orders.

_All metrics are computed dynamically at query time from your live monday.com boards._`,
  qualityReports: [],
  toolsUsed: [],
};

export default function HomePage() {
  const [messages, setMessages] = useState<ChatMsg[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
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
  }, [messages, isLoading]);

  const handleSendMessage = useCallback(
    async (textToSend?: string) => {
      const query = (textToSend ?? input).trim();
      if (!query || isLoading) return;

      setInput('');
      const timeStr = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });

      const userMsg: ChatMsg = {
        role: 'user',
        content: query,
        timestamp: timeStr,
      };

      setMessages((prev) => [...prev, userMsg]);
      setIsLoading(true);

      const history = messages.filter(
        (m) => m.role === 'user' || (m.role === 'assistant' && m !== WELCOME_MESSAGE)
      );

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: history, userMessage: query }),
        });

        const data = (await res.json()) as AgentResponse & { error?: string };

        if (!res.ok || data.error) {
          throw new Error(data.error ?? `Server error ${res.status}`);
        }

        const assistantMsg: ChatMsg = {
          role: 'assistant',
          content: data.content,
          qualityReports: data.qualityReports ?? [],
          toolsUsed: data.toolsUsed ?? [],
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        };

        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        const errorMsg: ChatMsg = {
          role: 'assistant',
          content: `**Query Execution Error:** ${(err as Error).message}\n\nPlease check your connection or rephrase your question.`,
          qualityReports: [],
          toolsUsed: [],
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        };
        setMessages((prev) => [...prev, errorMsg]);
      } finally {
        setIsLoading(false);
      }
    },
    [input, isLoading, messages]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSendMessage();
  };

  const handleClearConversation = () => {
    setMessages([WELCOME_MESSAGE]);
  };

  const handleGenerateLeadershipUpdate = async (): Promise<string> => {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [],
        userMessage: 'Prepare a structured leadership update with all key metrics and financial summaries.',
      }),
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      throw new Error(data.error || `Request failed with status ${res.status}`);
    }
    return data.content;
  };

  return (
    <div className="relative z-10 flex flex-col h-screen max-h-screen text-slate-100 font-sans selection:bg-cyan-500/30 selection:text-cyan-200">
      {/* Top Navigation Bar */}
      <header className="flex-shrink-0 flex items-center justify-between px-5 py-3.5 bg-[#080D18]/90 backdrop-blur-lg border-b border-[#0EA5E9]/15 shadow-md">
        <div className="flex items-center gap-3.5">
          {/* Skylark Aerospace Logo Icon */}
          <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0284C7] to-[#00E5FF] shadow-[0_0_20px_rgba(0,229,255,0.3)]">
            <svg
              className="h-5 w-5 text-slate-950"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polygon points="12 2 19 21 12 17 5 21 12 2" />
            </svg>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-tight text-white uppercase">
                Skylark Drones
              </h1>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
                BI Intelligence
              </span>
            </div>
            <div className="flex items-center gap-2 mt-0.5 text-[11px] font-mono text-slate-400">
              <div className="flex items-center gap-1.5">
                <span className="relative flex h-2 w-2">
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      healthStatus === 'ok'
                        ? 'bg-emerald-400'
                        : healthStatus === 'degraded'
                        ? 'bg-amber-400'
                        : 'bg-cyan-400'
                    }`}
                  ></span>
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      healthStatus === 'ok'
                        ? 'bg-emerald-400'
                        : healthStatus === 'degraded'
                        ? 'bg-amber-400'
                        : 'bg-cyan-400'
                    }`}
                  ></span>
                </span>
                <span className="text-slate-300">
                  {healthStatus === 'ok'
                    ? 'Monday.com Live'
                    : healthStatus === 'degraded'
                    ? 'Config Check Needed'
                    : 'Connecting...'}
                </span>
              </div>
              <span>•</span>
              <span className="text-slate-500">Gemini 3.6 Flash</span>
            </div>
          </div>
        </div>

        {/* Right Header CTAs */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={handleClearConversation}
            title="Reset conversation"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900/60 hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-xs transition-all"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-sky-600 hover:from-cyan-400 hover:to-sky-500 text-slate-950 font-semibold text-xs transition-all shadow-[0_0_15px_rgba(0,229,255,0.25)] active:scale-95"
          >
            <FileText className="h-3.5 w-3.5 text-slate-950" />
            <span>Leadership Update</span>
          </button>
        </div>
      </header>

      {/* Main Conversation Stream */}
      <main
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-4"
      >
        <div className="max-w-4xl mx-auto space-y-3">
          {messages.map((msg, idx) => (
            <ChatMessage
              key={idx}
              role={msg.role}
              content={msg.content}
              qualityReports={msg.qualityReports}
              toolsUsed={msg.toolsUsed}
              timestamp={msg.timestamp}
            />
          ))}

          {/* Thinking / Agent Processing State */}
          {isLoading && (
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[#0B1320]/80 border border-cyan-500/20 max-w-sm backdrop-blur-md animate-pulse">
              <Radio className="h-4 w-4 text-cyan-400 animate-spin" />
              <div className="text-xs font-mono text-cyan-300">
                Querying live boards & computing metrics...
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Bottom Command Area & Suggested Prompts */}
      <footer className="flex-shrink-0 border-t border-[#0EA5E9]/15 bg-[#080D18]/95 backdrop-blur-lg px-4 sm:px-6 pt-3 pb-4">
        <div className="max-w-4xl mx-auto space-y-3">
          {messages.length <= 1 && (
            <SuggestedPrompts
              onSelectPrompt={(p) => handleSendMessage(p)}
              disabled={isLoading}
            />
          )}

          <ChatInput
            input={input}
            setInput={setInput}
            onSubmit={handleSubmit}
            isLoading={isLoading}
          />
        </div>
      </footer>

      {/* Leadership Update Modal */}
      <LeadershipUpdateModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onGenerate={handleGenerateLeadershipUpdate}
      />
    </div>
  );
}
