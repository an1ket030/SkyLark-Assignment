/**
 * Operational BI functions — Work Orders board analytics.
 */

import { fetchRawWorkOrders } from '../monday/boards';
import { normalizeWorkOrders } from '../normalization';
import type { DataQualityReport } from '../normalization/types';

interface WOFilters {
  sector?: string;
  executionStatus?: string;
  fromDate?: Date;
  toDate?: Date;
}

export interface WorkOrderStatusDistribution {
  statusBreakdown: Array<{
    status: string;
    count: number;
    percentage: number;
    totalValue: number; // sum of amountExclGST
  }>;
  totalWorkOrders: number;
  totalContractValue: number;
  qualityReport: DataQualityReport;
}

export interface CycleTimeResult {
  averageCycleDays: number | null;
  medianCycleDays: number | null;
  minCycleDays: number | null;
  maxCycleDays: number | null;
  samplesWithBothDates: number;
  totalWorkOrders: number;
  qualityReport: DataQualityReport;
}

export interface BillingHealthResult {
  invoiceStatusBreakdown: Array<{ status: string; count: number; totalValue: number }>;
  billingStatusBreakdown: Array<{ status: string; count: number; totalValue: number }>;
  totalContractValue: number;
  totalBilledValue: number;
  totalCollectedAmount: number;
  totalAmountReceivable: number;
  totalUnbilled: number;
  billingCompletionRate: number | null; // billed / contract
  collectionRate: number | null; // collected / billed
  overdueCount: number; // stuck + update required
  qualityReport: DataQualityReport;
}

export interface OverdueWorkOrders {
  overdueItems: Array<{
    id: string;
    name: string;
    sector: string | null;
    executionStatus: string | null;
    probableEndDate: string; // formatted
    daysOverdue: number;
    amountExclGST: number | null;
  }>;
  totalOverdue: number;
  qualityReport: DataQualityReport;
}

function applyWOFilters(workOrders: ReturnType<typeof normalizeWorkOrders>['workOrders'], filters?: WOFilters) {
  if (!filters) return workOrders;
  return workOrders.filter((wo) => {
    if (filters.sector && wo.sector?.toLowerCase() !== filters.sector.toLowerCase()) return false;
    if (filters.executionStatus && wo.executionStatus?.toLowerCase() !== filters.executionStatus.toLowerCase()) return false;
    return true;
  });
}

/**
 * Distribution of work orders by Execution Status with value aggregation.
 */
export async function getWorkOrderStatusDistribution(filters?: WOFilters): Promise<WorkOrderStatusDistribution> {
  const raw = await fetchRawWorkOrders();
  const { workOrders, qualityReport } = normalizeWorkOrders(raw);
  const filtered = applyWOFilters(workOrders, filters);

  const statusMap = new Map<string, { count: number; totalValue: number }>();
  let totalContractValue = 0;

  for (const wo of filtered) {
    const status = wo.executionStatus ?? 'Unknown';
    if (!statusMap.has(status)) statusMap.set(status, { count: 0, totalValue: 0 });
    const s = statusMap.get(status)!;
    s.count++;
    s.totalValue += wo.amountExclGST ?? 0;
    totalContractValue += wo.amountExclGST ?? 0;
  }

  return {
    statusBreakdown: Array.from(statusMap.entries())
      .map(([status, { count, totalValue }]) => ({
        status,
        count,
        percentage: filtered.length > 0 ? (count / filtered.length) * 100 : 0,
        totalValue,
      }))
      .sort((a, b) => b.count - a.count),
    totalWorkOrders: filtered.length,
    totalContractValue,
    qualityReport,
  };
}

/**
 * Average project cycle time: days from Probable Start Date to Data Delivery Date.
 */
export async function getAverageCycleTime(filters?: WOFilters): Promise<CycleTimeResult> {
  const raw = await fetchRawWorkOrders();
  const { workOrders, qualityReport } = normalizeWorkOrders(raw);
  const filtered = applyWOFilters(workOrders, filters);

  const durations: number[] = [];

  for (const wo of filtered) {
    if (!wo.probableStartDate || !wo.dataDeliveryDate) continue;
    const days = Math.round(
      (wo.dataDeliveryDate.getTime() - wo.probableStartDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (days >= 0 && days < 3650) { // sanity: 0 to 10 years
      durations.push(days);
    }
  }

  if (durations.length === 0) {
    return {
      averageCycleDays: null,
      medianCycleDays: null,
      minCycleDays: null,
      maxCycleDays: null,
      samplesWithBothDates: 0,
      totalWorkOrders: filtered.length,
      qualityReport,
    };
  }

  const sorted = [...durations].sort((a, b) => a - b);
  const avg = durations.reduce((s, v) => s + v, 0) / durations.length;
  const median = sorted[Math.floor(sorted.length / 2)];

  return {
    averageCycleDays: Math.round(avg),
    medianCycleDays: median,
    minCycleDays: sorted[0],
    maxCycleDays: sorted[sorted.length - 1],
    samplesWithBothDates: durations.length,
    totalWorkOrders: filtered.length,
    qualityReport,
  };
}

/**
 * Billing and collection health: invoice status distribution, receivables, rates.
 */
export async function getBillingHealth(filters?: WOFilters): Promise<BillingHealthResult> {
  const raw = await fetchRawWorkOrders();
  const { workOrders, qualityReport } = normalizeWorkOrders(raw);
  const filtered = applyWOFilters(workOrders, filters);

  const invoiceMap = new Map<string, { count: number; totalValue: number }>();
  const billingMap = new Map<string, { count: number; totalValue: number }>();
  let totalContractValue = 0;
  let totalBilledValue = 0;
  let totalCollectedAmount = 0;
  let totalAmountReceivable = 0;
  let totalUnbilled = 0;
  let overdueCount = 0;

  for (const wo of filtered) {
    const contractVal = wo.amountExclGST ?? 0;
    const billedVal = wo.billedValueExclGST ?? 0;
    const collectedVal = wo.collectedAmount ?? 0;
    const receivable = wo.amountReceivable ?? 0;
    const unbilled = wo.amountToBeBilledExcl ?? 0;

    totalContractValue += contractVal;
    totalBilledValue += billedVal;
    totalCollectedAmount += collectedVal;
    totalAmountReceivable += receivable;
    totalUnbilled += unbilled;

    const invStatus = wo.invoiceStatus ?? 'Unknown';
    if (!invoiceMap.has(invStatus)) invoiceMap.set(invStatus, { count: 0, totalValue: 0 });
    invoiceMap.get(invStatus)!.count++;
    invoiceMap.get(invStatus)!.totalValue += contractVal;

    const billStatus = wo.billingStatus ?? 'Unknown';
    if (!billingMap.has(billStatus)) billingMap.set(billStatus, { count: 0, totalValue: 0 });
    billingMap.get(billStatus)!.count++;
    billingMap.get(billStatus)!.totalValue += contractVal;

    if (billStatus === 'Stuck' || billStatus === 'Update Required') overdueCount++;
  }

  return {
    invoiceStatusBreakdown: Array.from(invoiceMap.entries())
      .map(([status, v]) => ({ status, ...v }))
      .sort((a, b) => b.count - a.count),
    billingStatusBreakdown: Array.from(billingMap.entries())
      .map(([status, v]) => ({ status, ...v }))
      .sort((a, b) => b.count - a.count),
    totalContractValue,
    totalBilledValue,
    totalCollectedAmount,
    totalAmountReceivable,
    totalUnbilled,
    billingCompletionRate: totalContractValue > 0 ? totalBilledValue / totalContractValue : null,
    collectionRate: totalBilledValue > 0 ? totalCollectedAmount / totalBilledValue : null,
    overdueCount,
    qualityReport,
  };
}

/**
 * Work orders where Probable End Date < today and status is not Completed.
 */
export async function getOverdueWorkOrders(): Promise<OverdueWorkOrders> {
  const raw = await fetchRawWorkOrders();
  const { workOrders, qualityReport } = normalizeWorkOrders(raw);
  const today = new Date();

  const overdueItems = workOrders
    .filter((wo) => {
      if (!wo.probableEndDate) return false;
      if (wo.executionStatus === 'Completed') return false;
      return wo.probableEndDate < today;
    })
    .map((wo) => ({
      id: wo.id,
      name: wo.dealNameMasked,
      sector: wo.sector,
      executionStatus: wo.executionStatus,
      probableEndDate: wo.probableEndDate!.toISOString().split('T')[0],
      daysOverdue: Math.floor((today.getTime() - wo.probableEndDate!.getTime()) / (1000 * 60 * 60 * 24)),
      amountExclGST: wo.amountExclGST,
    }))
    .sort((a, b) => b.daysOverdue - a.daysOverdue);

  return { overdueItems, totalOverdue: overdueItems.length, qualityReport };
}
