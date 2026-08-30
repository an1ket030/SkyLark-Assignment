/**
 * Monday.com GraphQL client wrapper.
 * All board reads happen at query time — no caching or static data.
 * Auth via MONDAY_API_TOKEN environment variable.
 */

import {
  MondayAuthError,
  MondayAPIError,
  MondayRateLimitError,
  MondayBoardsResponse,
  MondayCursorResponse,
  MondayItem,
  MondayColumn,
} from './types';

const MONDAY_API_URL = 'https://api.monday.com/v2';
const MAX_RETRIES = 4;
const BASE_BACKOFF_MS = 1000;

function getToken(): string {
  const token = process.env.MONDAY_API_TOKEN;
  if (!token) {
    throw new MondayAuthError(
      'MONDAY_API_TOKEN environment variable is not set.'
    );
  }
  return token;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Execute a GraphQL query against the Monday.com API with exponential backoff.
 * Retries on 429 (rate limit) and transient 5xx errors.
 * Throws typed errors for permanent failures (auth, board not found, etc.).
 */
async function executeQuery<T>(
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  const token = getToken();
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      const backoffMs = BASE_BACKOFF_MS * Math.pow(2, attempt - 1);
      await sleep(backoffMs);
    }

    let response: Response;
    try {
      response = await fetch(MONDAY_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: token,
          'API-Version': '2024-10',
        },
        body: JSON.stringify({ query, variables }),
      });
    } catch (networkError) {
      lastError = new MondayAPIError(
        `Network error: ${(networkError as Error).message}`,
        0
      );
      continue; // retry on network errors
    }

    // Handle auth failure — permanent, do not retry
    if (response.status === 401 || response.status === 403) {
      throw new MondayAuthError();
    }

    // Rate limit — retry with backoff
    if (response.status === 429) {
      const retryAfter = parseInt(response.headers.get('Retry-After') ?? '2', 10) * 1000;
      lastError = new MondayRateLimitError(retryAfter);
      await sleep(retryAfter);
      continue;
    }

    // Server errors — retry
    if (response.status >= 500) {
      lastError = new MondayAPIError(`Server error`, response.status);
      continue;
    }

    // Non-OK but not retriable
    if (!response.ok) {
      throw new MondayAPIError(`Unexpected status: ${response.statusText}`, response.status);
    }

    const json = await response.json() as T & { errors?: Array<{ message: string }> };

    // GraphQL-level errors
    if ('errors' in json && Array.isArray(json.errors) && json.errors.length > 0) {
      const msg = json.errors.map((e: { message: string }) => e.message).join('; ');
      if (msg.toLowerCase().includes('auth') || msg.toLowerCase().includes('token')) {
        throw new MondayAuthError(msg);
      }
      throw new MondayAPIError(msg, response.status);
    }

    return json;
  }

  throw lastError ?? new MondayAPIError('Max retries exceeded', 0);
}

/**
 * Fetch all items from a board by its ID, handling cursor-based pagination automatically.
 * monday.com paginates items_page — we follow cursors until exhausted.
 */
export async function fetchAllBoardItems(boardId: string): Promise<{
  items: MondayItem[];
  columns: MondayColumn[];
}> {
  const ITEMS_PER_PAGE = 100;

  // Initial query — gets board metadata + first page of items
  const initialQuery = `
    query GetBoard($boardId: ID!, $limit: Int!) {
      boards(ids: [$boardId]) {
        id
        name
        columns {
          id
          title
          type
        }
        items_page(limit: $limit) {
          cursor
          items {
            id
            name
            column_values {
              id
              text
              value
              type
              column {
                title
              }
            }
          }
        }
      }
    }
  `;

  const initialData = await executeQuery<MondayBoardsResponse>(initialQuery, {
    boardId,
    limit: ITEMS_PER_PAGE,
  });

  const board = initialData.data?.boards?.[0];
  if (!board) {
    throw new MondayAPIError(`Board with ID "${boardId}" returned no data.`, 404);
  }

  const columns = board.columns;
  const allItems: MondayItem[] = [...board.items_page.items];
  let cursor: string | null = board.items_page.cursor;

  // Follow pagination cursors until exhausted
  while (cursor) {
    const nextPageQuery = `
      query GetNextPage($cursor: String!, $limit: Int!) {
        next_items_page(cursor: $cursor, limit: $limit) {
          cursor
          items {
            id
            name
            column_values {
              id
              text
              value
              type
              column {
                title
              }
            }
          }
        }
      }
    `;

    const pageData = await executeQuery<MondayCursorResponse>(nextPageQuery, {
      cursor,
      limit: ITEMS_PER_PAGE,
    });

    const nextPage = pageData.data?.next_items_page;
    if (!nextPage) break;

    allItems.push(...nextPage.items);
    cursor = nextPage.cursor;
  }

  return { items: allItems, columns };
}

/**
 * Fetch all boards visible to the API token, returning name → id mapping.
 */
export async function fetchAllBoards(): Promise<Array<{ id: string; name: string }>> {
  const query = `
    query {
      boards(limit: 100, order_by: created_at) {
        id
        name
      }
    }
  `;

  const data = await executeQuery<{ data: { boards: Array<{ id: string; name: string }> } }>(query);
  return data.data?.boards ?? [];
}
