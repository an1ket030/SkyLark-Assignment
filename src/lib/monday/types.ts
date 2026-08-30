// Monday.com API response types

export interface MondayColumnValue {
  id: string;
  column?: { title: string };
  text: string;
  value: string | null;
  type: string;
}

export interface MondayItem {
  id: string;
  name: string;
  column_values: MondayColumnValue[];
}

export interface MondayBoard {
  id: string;
  name: string;
  columns: MondayColumn[];
}

export interface MondayColumn {
  id: string;
  title: string;
  type: string;
}

export interface MondayPageInfo {
  cursor: string | null;
}

export interface MondayItemsPage {
  cursor: string | null;
  items: MondayItem[];
}

export interface MondayBoardsResponse {
  data: {
    boards: Array<{
      id: string;
      name: string;
      columns: MondayColumn[];
      items_page: MondayItemsPage;
    }>;
  };
  errors?: Array<{ message: string; locations?: unknown }>;
}

export interface MondayCursorResponse {
  data: {
    next_items_page: MondayItemsPage;
  };
  errors?: Array<{ message: string }>;
}

// Typed error classes for permanent failures
export class MondayAuthError extends Error {
  constructor(message = 'Monday.com authentication failed. Check your MONDAY_API_TOKEN.') {
    super(message);
    this.name = 'MondayAuthError';
  }
}

export class MondayBoardNotFoundError extends Error {
  constructor(boardName: string) {
    super(`Monday.com board not found: "${boardName}". Check board name and API token permissions.`);
    this.name = 'MondayBoardNotFoundError';
  }
}

export class MondayRateLimitError extends Error {
  constructor(retryAfterMs?: number) {
    super(`Monday.com rate limit exceeded. Retry after ${retryAfterMs ?? 'unknown'}ms.`);
    this.name = 'MondayRateLimitError';
  }
}

export class MondayAPIError extends Error {
  public readonly statusCode: number;
  constructor(message: string, statusCode: number) {
    super(`Monday.com API error (${statusCode}): ${message}`);
    this.name = 'MondayAPIError';
    this.statusCode = statusCode;
  }
}
