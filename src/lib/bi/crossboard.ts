/**
 * Cross-board analysis: Deals ↔ Work Orders joins.
 *
 * ASSUMPTION (documented in DECISION_LOG.md):
 * The join key between boards is Client Code (Deals) vs Customer Name Code (Work Orders).
 * Both are masked company codes, but use different formats:
 *   - Deals: "COMPANY089"
 *   - Work Orders: "WOCOMPANY_002"
 *
 * Join strategy (in order of preference):
 * 1. Exact match (case-insensitive, trimmed) — handles cases where codes happen to match
 * 2. Numeric suffix match — extract trailing digits and compare (e.g. 89 vs 2 — no match)
 * 3. Any unmatched records are reported in the quality report, NOT silently dropped
 *
 * This is a best-effort join. The assignment does not specify a guaranteed foreign key.
 */

import { fetchRawDeals, fetchRawWorkOrders } from '../monday/boards';
import { normalizeDeals, normalizeWorkOrders, extractNumericSuffix } from '../normalization';
import type { DataQualityReport, NormalizedDeal, NormalizedWorkOrder } from '../normalization/types';

export interface CrossBoardConversionResult {
  totalWonDeals: number;
  dealsWithMatchingWO: number;
  dealsWithoutWO: number;
  conversionRate: number | null; // matched / won
  matchedPairs: Array<{
    dealId: string;
    dealName: string;
    clientCode: string;
    workOrderId: string;
    workOrderName: string;
    dealValue: number | null;
    woContractValue: number | null;
    woExecutionStatus: string | null;
  }>;
  unmatchedWonDeals: Array<{
    dealId: string;
    dealName: string;
    clientCode: string;
    dealValue: number | null;
  }>;
  joinMethod: string;
  qualityReport: DataQualityReport;
}

export interface CrossBoardSectorComparison {
  sectors: Array<{
    sector: string;
    dealCount: number;
    dealValue: number;
    woCount: number;
    woContractValue: number;
    woCompletedCount: number;
  }>;
  qualityReportDeals: DataQualityReport;
  qualityReportWO: DataQualityReport;
}

/**
 * Build a join index: maps normalized client codes → work orders.
 * Returns both exact-match and numeric-suffix-match indexes.
 */
function buildWOIndex(workOrders: NormalizedWorkOrder[]): {
  exactIndex: Map<string, NormalizedWorkOrder[]>;
  suffixIndex: Map<string, NormalizedWorkOrder[]>;
} {
  const exactIndex = new Map<string, NormalizedWorkOrder[]>();
  const suffixIndex = new Map<string, NormalizedWorkOrder[]>();

  for (const wo of workOrders) {
    const code = wo.customerNameCode;
    if (!exactIndex.has(code)) exactIndex.set(code, []);
    exactIndex.get(code)!.push(wo);

    const suffix = extractNumericSuffix(code);
    if (suffix) {
      if (!suffixIndex.has(suffix)) suffixIndex.set(suffix, []);
      suffixIndex.get(suffix)!.push(wo);
    }
  }

  return { exactIndex, suffixIndex };
}

/**
 * Find work orders for a deal's client code using tiered matching strategy.
 */
function findMatchingWOs(
  clientCode: string,
  exactIndex: Map<string, NormalizedWorkOrder[]>,
  suffixIndex: Map<string, NormalizedWorkOrder[]>
): { workOrders: NormalizedWorkOrder[]; method: 'exact' | 'suffix' | 'none' } {
  // 1. Exact match
  const exact = exactIndex.get(clientCode);
  if (exact && exact.length > 0) return { workOrders: exact, method: 'exact' };

  // 2. Numeric suffix match
  const suffix = extractNumericSuffix(clientCode);
  if (suffix) {
    const suffixMatch = suffixIndex.get(suffix);
    if (suffixMatch && suffixMatch.length > 0) return { workOrders: suffixMatch, method: 'suffix' };
  }

  return { workOrders: [], method: 'none' };
}

/**
 * Deals-to-Work-Orders conversion analysis:
 * Which won deals have a corresponding Work Order? What's the conversion rate?
 */
export async function getDealsToWorkOrdersConversion(): Promise<CrossBoardConversionResult> {
  const [rawDeals, rawWOs] = await Promise.all([fetchRawDeals(), fetchRawWorkOrders()]);
  const { deals, qualityReport: dealsQR } = normalizeDeals(rawDeals);
  const { workOrders, qualityReport: woQR } = normalizeWorkOrders(rawWOs);

  // Merge quality reports
  const qualityReport: DataQualityReport = {
    totalRecords: dealsQR.totalRecords + woQR.totalRecords,
    validRecords: dealsQR.validRecords + woQR.validRecords,
    excludedRecords: dealsQR.excludedRecords + woQR.excludedRecords,
    exclusionReasons: { ...dealsQR.exclusionReasons, ...woQR.exclusionReasons },
    fieldCompleteness: { ...dealsQR.fieldCompleteness, ...woQR.fieldCompleteness },
    unmappedValues: { ...dealsQR.unmappedValues, ...woQR.unmappedValues },
    parseFailures: { ...dealsQR.parseFailures, ...woQR.parseFailures },
  };

  const wonDeals = deals.filter((d) => d.dealStatus === 'won');
  const { exactIndex, suffixIndex } = buildWOIndex(workOrders);

  const matchedPairs: CrossBoardConversionResult['matchedPairs'] = [];
  const unmatchedWonDeals: CrossBoardConversionResult['unmatchedWonDeals'] = [];
  const methodCounts = { exact: 0, suffix: 0, none: 0 };

  for (const deal of wonDeals) {
    const { workOrders: matched, method } = findMatchingWOs(deal.clientCode, exactIndex, suffixIndex);
    methodCounts[method]++;

    if (matched.length > 0) {
      for (const wo of matched) {
        matchedPairs.push({
          dealId: deal.id,
          dealName: deal.dealName,
          clientCode: deal.clientCode,
          workOrderId: wo.id,
          workOrderName: wo.dealNameMasked,
          dealValue: deal.dealValue,
          woContractValue: wo.amountExclGST,
          woExecutionStatus: wo.executionStatus,
        });
      }
    } else {
      unmatchedWonDeals.push({
        dealId: deal.id,
        dealName: deal.dealName,
        clientCode: deal.clientCode,
        dealValue: deal.dealValue,
      });
    }
  }

  const joinMethod = `Exact: ${methodCounts.exact}, Suffix: ${methodCounts.suffix}, Unmatched: ${methodCounts.none}`;

  return {
    totalWonDeals: wonDeals.length,
    dealsWithMatchingWO: wonDeals.length - unmatchedWonDeals.length,
    dealsWithoutWO: unmatchedWonDeals.length,
    conversionRate:
      wonDeals.length > 0
        ? (wonDeals.length - unmatchedWonDeals.length) / wonDeals.length
        : null,
    matchedPairs,
    unmatchedWonDeals,
    joinMethod,
    qualityReport,
  };
}

/**
 * Compare sector performance across Deals and Work Orders side-by-side.
 */
export async function getCrossBoardSectorComparison(): Promise<CrossBoardSectorComparison> {
  const [rawDeals, rawWOs] = await Promise.all([fetchRawDeals(), fetchRawWorkOrders()]);
  const { deals, qualityReport: dealsQR } = normalizeDeals(rawDeals);
  const { workOrders, qualityReport: woQR } = normalizeWorkOrders(rawWOs);

  const sectorMap = new Map<string, {
    dealCount: number;
    dealValue: number;
    woCount: number;
    woContractValue: number;
    woCompletedCount: number;
  }>();

  const getSector = (s: string | null) => s ?? 'Unknown';

  for (const deal of deals) {
    const sector = getSector(deal.sector);
    if (!sectorMap.has(sector)) sectorMap.set(sector, { dealCount: 0, dealValue: 0, woCount: 0, woContractValue: 0, woCompletedCount: 0 });
    const s = sectorMap.get(sector)!;
    s.dealCount++;
    s.dealValue += deal.dealValue ?? 0;
  }

  for (const wo of workOrders) {
    const sector = getSector(wo.sector);
    if (!sectorMap.has(sector)) sectorMap.set(sector, { dealCount: 0, dealValue: 0, woCount: 0, woContractValue: 0, woCompletedCount: 0 });
    const s = sectorMap.get(sector)!;
    s.woCount++;
    s.woContractValue += wo.amountExclGST ?? 0;
    if (wo.executionStatus === 'Completed') s.woCompletedCount++;
  }

  return {
    sectors: Array.from(sectorMap.entries())
      .map(([sector, data]) => ({ sector, ...data }))
      .sort((a, b) => b.dealValue - a.dealValue),
    qualityReportDeals: dealsQR,
    qualityReportWO: woQR,
  };
}
