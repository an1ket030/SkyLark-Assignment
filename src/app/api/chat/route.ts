/**
 * POST /api/chat
 *
 * Accepts a conversation history and a new user message.
 * Runs the Gemini agent turn (tool-use loop) and returns the response.
 */

import { NextRequest, NextResponse } from 'next/server';
import { runAgentTurn } from '@/lib/agent/orchestrator';
import type { ChatMessage } from '@/lib/agent/types';
import {
  MondayAuthError,
  MondayBoardNotFoundError,
  MondayRateLimitError,
  MondayAPIError,
} from '@/lib/monday/types';

export const runtime = 'nodejs';
export const maxDuration = 60; // 60s timeout for Vercel

export async function POST(req: NextRequest) {
  let body: { messages: ChatMessage[]; userMessage: string };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON in request body.' },
      { status: 400 }
    );
  }

  const { messages, userMessage } = body;

  if (!userMessage?.trim()) {
    return NextResponse.json(
      { error: 'userMessage is required.' },
      { status: 400 }
    );
  }

  // Validate API keys are present before attempting
  if (!process.env.MONDAY_API_TOKEN) {
    return NextResponse.json(
      {
        error:
          'Monday.com integration is not configured. Please set MONDAY_API_TOKEN in your environment variables.',
        errorType: 'configuration',
      },
      { status: 503 }
    );
  }

  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      {
        error:
          'AI agent is not configured. Please set GEMINI_API_KEY in your environment variables.',
        errorType: 'configuration',
      },
      { status: 503 }
    );
  }

  try {
    const agentResponse = await runAgentTurn(messages ?? [], userMessage);
    return NextResponse.json(agentResponse);
  } catch (err) {
    // Typed error handling — no raw stack traces to the client
    if (err instanceof MondayAuthError) {
      return NextResponse.json(
        {
          error:
            'Unable to connect to Monday.com: authentication failed. Please verify your API token.',
          errorType: 'monday_auth',
        },
        { status: 503 }
      );
    }

    if (err instanceof MondayBoardNotFoundError) {
      return NextResponse.json(
        {
          error: `Monday.com board not found. Have you run the one-time setup script? Details: ${err.message}`,
          errorType: 'monday_board_not_found',
        },
        { status: 503 }
      );
    }

    if (err instanceof MondayRateLimitError) {
      return NextResponse.json(
        {
          error:
            'Monday.com API rate limit reached. Please wait a moment and try again.',
          errorType: 'monday_rate_limit',
        },
        { status: 429 }
      );
    }

    if (err instanceof MondayAPIError) {
      return NextResponse.json(
        {
          error: `Monday.com API error: ${err.message}. Please try again.`,
          errorType: 'monday_api',
        },
        { status: 503 }
      );
    }

    if (err instanceof Error && err.message.includes('GEMINI_API_KEY')) {
      return NextResponse.json(
        {
          error: 'AI agent configuration error. Please check your GEMINI_API_KEY.',
          errorType: 'gemini_config',
        },
        { status: 503 }
      );
    }

    // Gemini API errors
    if (
      err instanceof Error &&
      (err.message.includes('GoogleGenerativeAI') ||
        err.message.includes('gemini') ||
        err.message.includes('429') ||
        err.message.includes('Quota exceeded') ||
        (err as any).status === 429)
    ) {
      const isRateLimit =
        err.message.includes('429') ||
        err.message.includes('Quota exceeded') ||
        (err as any).status === 429;

      return NextResponse.json(
        {
          error: isRateLimit
            ? 'Gemini API rate limit reached (Free tier quota: 15 RPM). Please wait 15-30 seconds for the window to reset and try again.'
            : `AI Agent Error: ${err.message}`,
          errorType: isRateLimit ? 'gemini_rate_limit' : 'gemini_error',
        },
        { status: isRateLimit ? 429 : 503 }
      );
    }

    // Unknown error — log server-side, return generic message
    console.error('[/api/chat] Unhandled error:', err);
    return NextResponse.json(
      {
        error:
          'An unexpected error occurred. Please try again.',
        errorType: 'unknown',
      },
      { status: 500 }
    );
  }
}
