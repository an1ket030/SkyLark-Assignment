'use client';

import React, { useRef, useEffect } from 'react';
import { Send, CornerDownLeft, Loader2 } from 'lucide-react';

interface ChatInputProps {
  input: string;
  setInput: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
  disabled?: boolean;
}

export function ChatInput({
  input,
  setInput,
  onSubmit,
  isLoading,
  disabled = false,
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(
        textareaRef.current.scrollHeight,
        180
      )}px`;
    }
  }, [input]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isLoading && !disabled && input.trim()) {
        onSubmit(e as unknown as React.FormEvent);
      }
    }
  };

  return (
    <form onSubmit={onSubmit} className="relative w-full">
      <div className="relative flex items-center rounded-xl border border-cyan-500/25 bg-[#0B1320]/90 backdrop-blur-md shadow-2xl focus-within:border-cyan-400 focus-within:ring-2 focus-within:ring-cyan-500/20 transition-all">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            disabled
              ? 'Agent is initializing...'
              : 'Ask any business intelligence question across Deals & Work Orders...'
          }
          disabled={disabled || isLoading}
          rows={1}
          className="w-full resize-none bg-transparent px-4 py-3 text-sm text-slate-100 placeholder-slate-500 focus:outline-none disabled:opacity-50 min-h-[46px] max-h-[180px] leading-relaxed"
        />

        <div className="flex items-center gap-1.5 pr-2.5">
          <span className="hidden sm:flex items-center gap-0.5 text-[10px] font-mono text-slate-500 px-1.5 py-0.5 rounded border border-slate-800 bg-slate-900/60">
            <span>Enter</span>
            <CornerDownLeft className="h-2.5 w-2.5" />
          </span>

          <button
            type="submit"
            disabled={!input.trim() || isLoading || disabled}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-r from-cyan-500 to-sky-600 text-slate-950 font-semibold transition-all hover:from-cyan-400 hover:to-sky-500 active:scale-95 disabled:opacity-30 disabled:pointer-events-none shadow-[0_0_12px_rgba(0,229,255,0.25)]"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-slate-950" />
            ) : (
              <Send className="h-3.5 w-3.5 text-slate-950" />
            )}
          </button>
        </div>
      </div>
    </form>
  );
}

export default ChatInput;
