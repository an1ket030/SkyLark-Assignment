'use client';

import { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import QualityBadge from './QualityBadge';
import type { ChatMessage as ChatMsg } from '@/lib/agent/types';

interface ChatMessageProps {
  message: ChatMsg;
  isStreaming?: boolean;
}

export default function ChatMessage({ message, isStreaming }: ChatMessageProps) {
  const isUser = message.role === 'user';

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-4`}>
      {!isUser && (
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-white text-xs font-bold mr-3 mt-1 flex-shrink-0 shadow-lg shadow-blue-500/25">
          S
        </div>
      )}

      <div className={`max-w-[80%] ${isUser ? 'order-1' : ''}`}>
        <div
          className={`rounded-2xl px-4 py-3 ${
            isUser
              ? 'bg-gradient-to-br from-blue-600 to-blue-700 text-white rounded-tr-sm shadow-lg shadow-blue-500/20'
              : 'bg-slate-800/80 backdrop-blur-sm border border-slate-700/50 text-slate-100 rounded-tl-sm'
          }`}
        >
          {isUser ? (
            <p className="text-sm leading-relaxed">{message.content}</p>
          ) : (
            <div className="prose prose-invert prose-sm max-w-none prose-p:leading-relaxed prose-headings:text-slate-100 prose-strong:text-white prose-code:text-blue-300 prose-code:bg-slate-900/50 prose-code:rounded prose-code:px-1">
              <ReactMarkdown>{message.content}</ReactMarkdown>
              {isStreaming && (
                <span className="inline-block w-2 h-4 bg-blue-400 animate-pulse ml-1 rounded-sm" />
              )}
            </div>
          )}
        </div>

        {/* Data quality badge — only for assistant messages */}
        {!isUser && message.qualityReports && message.toolsUsed && (
          <QualityBadge
            reports={message.qualityReports}
            toolsUsed={message.toolsUsed}
          />
        )}

        <div className={`text-[10px] text-slate-600 mt-1 ${isUser ? 'text-right' : 'text-left'}`}>
          {message.timestamp && new Date(message.timestamp).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </div>
      </div>

      {isUser && (
        <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-slate-300 text-xs font-bold ml-3 mt-1 flex-shrink-0 border border-slate-600">
          U
        </div>
      )}
    </div>
  );
}
