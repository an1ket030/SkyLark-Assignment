/**
 * GET /api/health
 *
 * Validates that API keys are present and can reach Monday.com.
 * Returns board connection status without exposing secrets.
 */

import { NextResponse } from 'next/server';
import { fetchAllBoards } from '@/lib/monday/client';
import { BOARD_NAMES } from '@/lib/monday/boards';

export const runtime = 'nodejs';

export async function GET() {
  const checks: Record<string, { ok: boolean; message: string }> = {};

  // Check env vars presence
  checks.monday_token = {
    ok: !!process.env.MONDAY_API_TOKEN,
    message: process.env.MONDAY_API_TOKEN
      ? 'MONDAY_API_TOKEN is set'
      : 'MONDAY_API_TOKEN is missing',
  };

  checks.gemini_key = {
    ok: !!process.env.GEMINI_API_KEY,
    message: process.env.GEMINI_API_KEY
      ? 'GEMINI_API_KEY is set'
      : 'GEMINI_API_KEY is missing',
  };

  // Try Monday.com connection
  if (process.env.MONDAY_API_TOKEN) {
    try {
      const boards = await fetchAllBoards();
      const boardNames = boards.map((b) => b.name);
      const dealsFound = boardNames.includes(BOARD_NAMES.DEALS);
      const woFound = boardNames.includes(BOARD_NAMES.WORK_ORDERS);

      checks.monday_connection = {
        ok: true,
        message: `Connected. Found ${boards.length} boards.`,
      };
      checks.deals_board = {
        ok: dealsFound,
        message: dealsFound
          ? `"${BOARD_NAMES.DEALS}" board found`
          : `"${BOARD_NAMES.DEALS}" board NOT found. Available: ${boardNames.join(', ')}`,
      };
      checks.work_orders_board = {
        ok: woFound,
        message: woFound
          ? `"${BOARD_NAMES.WORK_ORDERS}" board found`
          : `"${BOARD_NAMES.WORK_ORDERS}" board NOT found. Available: ${boardNames.join(', ')}`,
      };
    } catch (err) {
      checks.monday_connection = {
        ok: false,
        message: `Failed to connect: ${(err as Error).message}`,
      };
    }
  } else {
    checks.monday_connection = { ok: false, message: 'Skipped — no token' };
    checks.deals_board = { ok: false, message: 'Skipped — no token' };
    checks.work_orders_board = { ok: false, message: 'Skipped — no token' };
  }

  const allOk = Object.values(checks).every((c) => c.ok);

  return NextResponse.json(
    { status: allOk ? 'healthy' : 'degraded', checks },
    { status: allOk ? 200 : 503 }
  );
}
