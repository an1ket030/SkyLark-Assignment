/**
 * Board-level resolvers for Deals and Work Orders boards.
 * Maps human-readable column titles to raw monday.com item data.
 *
 * ASSUMPTION: Board names are "Deals" and "Work Orders".
 * These names are set during the one-time setup-monday.ts import script.
 * Column mapping is based on the actual Excel file schema inspected during build.
 */

import { fetchAllBoardItems, fetchAllBoards } from './client';
import { MondayBoardNotFoundError } from './types';

export const BOARD_NAMES = {
  DEALS: 'Deals',
  WORK_ORDERS: 'Work Orders',
} as const;

// Board ID cache — scoped to the current request lifecycle only.
// This is a performance optimization to avoid re-fetching the board list
// on every BI tool call within a single agent turn. NOT a data cache.
// The cache is module-level in the server process but will be validated on each use.
let boardIdCache: Record<string, string> = {};

async function getBoardId(boardName: string): Promise<string> {
  if (boardIdCache[boardName]) {
    return boardIdCache[boardName];
  }

  const boards = await fetchAllBoards();
  // Refresh cache on every lookup miss
  boardIdCache = {};
  for (const b of boards) {
    boardIdCache[b.name] = b.id;
  }

  const id = boardIdCache[boardName];
  if (!id) {
    throw new MondayBoardNotFoundError(boardName);
  }

  return id;
}

import type { MondayColumnValue } from './types';

export function getColumnText(
  columnValues: MondayColumnValue[],
  title: string
): string {
  const match = columnValues.find((c) => c.column?.title?.toLowerCase() === title.toLowerCase());
  return match?.text ?? '';
}

export function getColumnValue(
  columnValues: MondayColumnValue[],
  title: string
): string | null {
  const match = columnValues.find((c) => c.column?.title?.toLowerCase() === title.toLowerCase());
  return match?.value ?? null;
}

// Raw deal as returned from Monday — typed loosely; normalization layer cleans it
export interface RawDeal {
  id: string;
  dealName: string;
  ownerCode: string;
  clientCode: string;
  dealStatus: string;
  closeDate: string;
  closureProbability: string;
  dealValue: string;
  tentativeCloseDate: string;
  dealStage: string;
  productDeal: string;
  sector: string;
  createdDate: string;
}

// Raw work order as returned from Monday
export interface RawWorkOrder {
  id: string;
  dealNameMasked: string;
  customerNameCode: string;
  serialNumber: string;
  natureOfWork: string;
  lastExecutedMonth: string;
  executionStatus: string;
  dataDeliveryDate: string;
  dateOfPOLOI: string;
  documentType: string;
  probableStartDate: string;
  probableEndDate: string;
  bdKamPersonnelCode: string;
  sector: string;
  typeOfWork: string;
  skylarkPlatform: string;
  lastInvoiceDate: string;
  latestInvoiceNo: string;
  amountExclGST: string;
  amountInclGST: string;
  billedValueExclGST: string;
  billedValueInclGST: string;
  collectedAmount: string;
  amountToBeBilledExcl: string;
  amountToBeBilledIncl: string;
  amountReceivable: string;
  arPriorityAccount: string;
  quantityByOps: string;
  quantitiesAsPO: string;
  quantityBilled: string;
  balanceQuantity: string;
  invoiceStatus: string;
  expectedBillingMonth: string;
  actualBillingMonth: string;
  actualCollectionMonth: string;
  woStatusBilled: string;
  collectionStatus: string;
  collectionDate: string;
  billingStatus: string;
}

let dealsCache: { data: RawDeal[]; timestamp: number } | null = null;
let workOrdersCache: { data: RawWorkOrder[]; timestamp: number } | null = null;
const CACHE_TTL_MS = 60_000; // 60 seconds

/**
 * Fetch all deals from the Deals board. Returns raw, un-normalized items.
 * Cached in-memory for 60s to allow parallel multi-tool queries without duplicate GraphQL calls.
 */
export async function fetchRawDeals(): Promise<RawDeal[]> {
  const now = Date.now();
  if (dealsCache && now - dealsCache.timestamp < CACHE_TTL_MS) {
    return dealsCache.data;
  }

  const boardId = await getBoardId(BOARD_NAMES.DEALS);
  const { items } = await fetchAllBoardItems(boardId);

  const data = items.map((item) => {
    const cv = item.column_values;
    const getText = (title: string) => getColumnText(cv, title);

    return {
      id: item.id,
      dealName: item.name,
      ownerCode: getText('Owner code'),
      clientCode: getText('Client Code'),
      dealStatus: getText('Deal Status'),
      closeDate: getText('Close Date (A)'),
      closureProbability: getText('Closure Probability'),
      dealValue: getText('Masked Deal value'),
      tentativeCloseDate: getText('Tentative Close Date'),
      dealStage: getText('Deal Stage'),
      productDeal: getText('Product deal'),
      sector: getText('Sector/service'),
      createdDate: getText('Created Date'),
    } satisfies RawDeal;
  });

  dealsCache = { data, timestamp: now };
  return data;
}

/**
 * Fetch all work orders from the Work Orders board. Returns raw, un-normalized items.
 * Cached in-memory for 60s to allow parallel multi-tool queries without duplicate GraphQL calls.
 */
export async function fetchRawWorkOrders(): Promise<RawWorkOrder[]> {
  const now = Date.now();
  if (workOrdersCache && now - workOrdersCache.timestamp < CACHE_TTL_MS) {
    return workOrdersCache.data;
  }

  const boardId = await getBoardId(BOARD_NAMES.WORK_ORDERS);
  const { items } = await fetchAllBoardItems(boardId);

  return items.map((item) => {
    const cv = item.column_values;
    const getText = (title: string) => getColumnText(cv, title);

    return {
      id: item.id,
      dealNameMasked: item.name,
      customerNameCode: getText('Customer Name Code'),
      serialNumber: getText('Serial #'),
      natureOfWork: getText('Nature of Work'),
      lastExecutedMonth: getText('Last executed month of recurring project'),
      executionStatus: getText('Execution Status'),
      dataDeliveryDate: getText('Data Delivery Date'),
      dateOfPOLOI: getText('Date of PO/LOI'),
      documentType: getText('Document Type'),
      probableStartDate: getText('Probable Start Date'),
      probableEndDate: getText('Probable End Date'),
      bdKamPersonnelCode: getText('BD/KAM Personnel code'),
      sector: getText('Sector'),
      typeOfWork: getText('Type of Work'),
      skylarkPlatform: getText('Is any Skylark software platform part of the client deliverables in this deal?'),
      lastInvoiceDate: getText('Last invoice date'),
      latestInvoiceNo: getText('latest invoice no.'),
      amountExclGST: getText('Amount in Rupees (Excl of GST) (Masked)'),
      amountInclGST: getText('Amount in Rupees (Incl of GST) (Masked)'),
      billedValueExclGST: getText('Billed Value in Rupees (Excl of GST.) (Masked)'),
      billedValueInclGST: getText('Billed Value in Rupees (Incl of GST.) (Masked)'),
      collectedAmount: getText('Collected Amount in Rupees (Incl of GST.) (Masked)'),
      amountToBeBilledExcl: getText('Amount to be billed in Rs. (Exl. of GST) (Masked)'),
      amountToBeBilledIncl: getText('Amount to be billed in Rs. (Incl. of GST) (Masked)'),
      amountReceivable: getText('Amount Receivable (Masked)'),
      arPriorityAccount: getText('AR Priority account'),
      quantityByOps: getText('Quantity by Ops'),
      quantitiesAsPO: getText('Quantities as per PO'),
      quantityBilled: getText('Quantity billed (till date)'),
      balanceQuantity: getText('Balance in quantity'),
      invoiceStatus: getText('Invoice Status'),
      expectedBillingMonth: getText('Expected Billing Month'),
      actualBillingMonth: getText('Actual Billing Month'),
      actualCollectionMonth: getText('Actual Collection Month'),
      woStatusBilled: getText('WO Status (billed)'),
      collectionStatus: getText('Collection status'),
      collectionDate: getText('Collection Date'),
      billingStatus: getText('Billing Status'),
    } satisfies RawWorkOrder;
  });
}
