/**
 * Pipeline BI functions — Deals board analytics.
 *
 * All functions fetch live from Monday.com, normalize, then compute deterministically.
 * The LLM calls these functions as tools — never does arithmetic itself.
 */

import { fetchRawDeals } from '../monday/boards';
import { normalizeDeals } from '../normalization';
import { PROBABILITY_MULTIPLIERS } from '../normalization/categories';
import { getQuarterLabel, getMonthLabel } from '../normalization/dates';
import type { DataQualityReport, NormalizedDeal, Sector } from '../normalization/types';

export interface PipelineMetrics {
  totalPipelineValue: number; // INR excl. GST, all open deals
  weightedPipelineValue: number; // Probability-weighted
  totalDealCount: number;
  openDealCount: number;
  wonDealCount: number;
  deadDealCount: number;
  onHoldDealCount: number;
  winRate: number | null; // won / (won + dead), null if no closed deals
  totalWonValue: number;
  stageBreakdown: Array<{
    stage: string;
    count: number;
    totalValue: number;
    weightedValue: number;
  }>;
  probabilityBreakdown: Record<string, { count: number; totalValue: number }>;
  qualityReport: DataQualityReport;
}

export interface SectorBreakdown {
  sector: Sector | 'Unknown';
  dealCount: number;
  totalValue: number; // all deals
  wonValue: number; // won deals only
  openValue: number; // open deals only
  winRate: number | null;
  byMonth?: Array<{ month: string; dealCount: number; value: number }>;
  byQuarter?: Array<{ quarter: string; dealCount: number; value: number }>;
}

export interface DealsByMonthResult {
  byMonth: Array<{
    month: string;
    count: number;
    totalValue: number;
    wonCount: number;
    wonValue: number;
  }>;
  byQuarter: Array<{
    quarter: string;
    count: number;
    totalValue: number;
    wonCount: number;
    wonValue: number;
  }>;
  qualityReport: DataQualityReport;
}

interface DealFilters {
  sector?: string;
  dealStatus?: string;
  fromDate?: Date;
  toDate?: Date;
  ownerId?: string;
}

function applyFilters(deals: NormalizedDeal[], filters?: DealFilters): NormalizedDeal[] {
  if (!filters) return deals;
  return deals.filter((d) => {
    if (filters.sector && d.sector?.toLowerCase() !== filters.sector.toLowerCase()) return false;
    if (filters.dealStatus && d.dealStatus !== filters.dealStatus) return false;
    if (filters.fromDate && d.createdDate && d.createdDate < filters.fromDate) return false;
    if (filters.toDate && d.createdDate && d.createdDate > filters.toDate) return false;
    return true;
  });
}

/**
 * Core pipeline health metrics.
 */
export async function getPipelineMetrics(filters?: DealFilters): Promise<PipelineMetrics> {
  const raw = await fetchRawDeals();
  const { deals, qualityReport } = normalizeDeals(raw);
  const filtered = applyFilters(deals, filters);

  let totalPipeline = 0;
  let weightedPipeline = 0;
  let wonValue = 0;
  let wonCount = 0;
  let deadCount = 0;
  let openCount = 0;
  let onHoldCount = 0;

  const stageMap = new Map<string, { count: number; total: number; weighted: number }>();
  const probMap: Record<string, { count: number; totalValue: number }> = {};

  for (const deal of filtered) {
    const value = deal.dealValue ?? 0;
    const prob = deal.closureProbability;
    const multiplier = prob ? PROBABILITY_MULTIPLIERS[prob] : 0.3; // default 30% if unknown

    // Stage breakdown
    const stageKey = deal.dealStage ?? 'Unknown';
    if (!stageMap.has(stageKey)) stageMap.set(stageKey, { count: 0, total: 0, weighted: 0 });
    const s = stageMap.get(stageKey)!;
    s.count++;
    s.total += value;
    s.weighted += value * multiplier;

    // Probability breakdown
    const probKey = deal.closureProbability ?? 'Unknown';
    if (!probMap[probKey]) probMap[probKey] = { count: 0, totalValue: 0 };
    probMap[probKey].count++;
    probMap[probKey].totalValue += value;

    // Status aggregation
    switch (deal.dealStatus) {
      case 'open':
        openCount++;
        totalPipeline += value;
        weightedPipeline += value * multiplier;
        break;
      case 'won':
        wonCount++;
        wonValue += value;
        break;
      case 'dead':
        deadCount++;
        break;
      case 'on_hold':
        onHoldCount++;
        break;
    }
  }

  const closedCount = wonCount + deadCount;
  const winRate = closedCount > 0 ? wonCount / closedCount : null;

  return {
    totalPipelineValue: totalPipeline,
    weightedPipelineValue: weightedPipeline,
    totalDealCount: filtered.length,
    openDealCount: openCount,
    wonDealCount: wonCount,
    deadDealCount: deadCount,
    onHoldDealCount: onHoldCount,
    winRate,
    totalWonValue: wonValue,
    stageBreakdown: Array.from(stageMap.entries())
      .map(([stage, { count, total, weighted }]) => ({
        stage,
        count,
        totalValue: total,
        weightedValue: weighted,
      }))
      .sort((a, b) => b.totalValue - a.totalValue),
    probabilityBreakdown: probMap,
    qualityReport,
  };
}

/**
 * Revenue and pipeline breakdown by sector.
 */
export async function getDealsBySector(filters?: DealFilters): Promise<{
  sectors: SectorBreakdown[];
  qualityReport: DataQualityReport;
}> {
  const raw = await fetchRawDeals();
  const { deals, qualityReport } = normalizeDeals(raw);
  const filtered = applyFilters(deals, filters);

  const sectorMap = new Map<string, SectorBreakdown>();

  for (const deal of filtered) {
    const sectorKey = deal.sector ?? 'Unknown';
    if (!sectorMap.has(sectorKey)) {
      sectorMap.set(sectorKey, {
        sector: deal.sector ?? 'Unknown',
        dealCount: 0,
        totalValue: 0,
        wonValue: 0,
        openValue: 0,
        winRate: null,
      });
    }
    const s = sectorMap.get(sectorKey)!;
    const value = deal.dealValue ?? 0;
    s.dealCount++;
    s.totalValue += value;
    if (deal.dealStatus === 'won') s.wonValue += value;
    if (deal.dealStatus === 'open') s.openValue += value;
  }

  // Compute win rates per sector
  for (const [key, sector] of sectorMap.entries()) {
    const sectorDeals = filtered.filter((d) => (d.sector ?? 'Unknown') === key);
    const won = sectorDeals.filter((d) => d.dealStatus === 'won').length;
    const dead = sectorDeals.filter((d) => d.dealStatus === 'dead').length;
    const closed = won + dead;
    sector.winRate = closed > 0 ? won / closed : null;
    sectorMap.set(key, sector);
  }

  return {
    sectors: Array.from(sectorMap.values()).sort((a, b) => b.totalValue - a.totalValue),
    qualityReport,
  };
}

/**
 * Deals bucketed by month and quarter using the createdDate field.
 */
export async function getDealsByTimePeriod(filters?: DealFilters): Promise<DealsByMonthResult> {
  const raw = await fetchRawDeals();
  const { deals, qualityReport } = normalizeDeals(raw);
  const filtered = applyFilters(deals, filters);

  const monthMap = new Map<string, { count: number; totalValue: number; wonCount: number; wonValue: number }>();
  const quarterMap = new Map<string, { count: number; totalValue: number; wonCount: number; wonValue: number }>();

  for (const deal of filtered) {
    if (!deal.createdDate) continue;
    const value = deal.dealValue ?? 0;
    const month = getMonthLabel(deal.createdDate);
    const quarter = getQuarterLabel(deal.createdDate);
    const isWon = deal.dealStatus === 'won';

    for (const [map, key] of [[monthMap, month], [quarterMap, quarter]] as const) {
      if (!map.has(key)) map.set(key, { count: 0, totalValue: 0, wonCount: 0, wonValue: 0 });
      const bucket = map.get(key)!;
      bucket.count++;
      bucket.totalValue += value;
      if (isWon) { bucket.wonCount++; bucket.wonValue += value; }
    }
  }

  const sortByDate = (a: string, b: string) => new Date(a).getTime() - new Date(b).getTime();

  return {
    byMonth: Array.from(monthMap.entries())
      .sort(([a], [b]) => sortByDate(a, b))
      .map(([month, v]) => ({ month, ...v })),
    byQuarter: Array.from(quarterMap.entries())
      .map(([quarter, v]) => ({ quarter, ...v })),
    qualityReport,
  };
}
