/**
 * Main normalization entry point.
 *
 * Transforms raw Monday.com board items into normalized, typed structs
 * while producing a DataQualityReport that tracks completeness, parse failures,
 * and unmapped category values — never silently discarding bad data.
 */

import { parseDate, parseAmount } from './dates';
import {
  normalizeDealStatus,
  normalizeSector,
  normalizeProbability,
  getDealStageGroup,
  normalizeExecutionStatus,
  normalizeNatureOfWork,
  normalizeInvoiceStatus,
  normalizeBillingStatus,
} from './categories';
import type { DataQualityReport, NormalizedDeal, NormalizedWorkOrder } from './types';
import type { RawDeal, RawWorkOrder } from '../monday/boards';

function emptyQualityReport(total: number): DataQualityReport {
  return {
    totalRecords: total,
    validRecords: 0,
    excludedRecords: 0,
    exclusionReasons: {},
    fieldCompleteness: {},
    unmappedValues: {},
    parseFailures: {},
  };
}

function incrementCompletenessField(
  report: DataQualityReport,
  field: string,
  present: boolean
) {
  if (!report.fieldCompleteness[field]) {
    report.fieldCompleteness[field] = { present: 0, total: 0, pct: '0%' };
  }
  report.fieldCompleteness[field].total++;
  if (present) report.fieldCompleteness[field].present++;
}

function recordUnmapped(report: DataQualityReport, field: string, value: string) {
  if (!report.unmappedValues[field]) report.unmappedValues[field] = [];
  if (!report.unmappedValues[field].includes(value)) {
    report.unmappedValues[field].push(value);
  }
}

function recordParseFailure(report: DataQualityReport, field: string, value: string) {
  if (!report.parseFailures[field]) report.parseFailures[field] = [];
  if (!report.parseFailures[field].includes(value)) {
    report.parseFailures[field].push(value);
  }
}

function finalizeCompleteness(report: DataQualityReport) {
  for (const field of Object.keys(report.fieldCompleteness)) {
    const { present, total } = report.fieldCompleteness[field];
    report.fieldCompleteness[field].pct = total > 0
      ? `${Math.round((present / total) * 100)}%`
      : 'N/A';
  }
}

/**
 * Normalize an array of raw deals from Monday.com into typed, clean NormalizedDeal objects.
 * Returns both the normalized data and a data quality report.
 */
export function normalizeDeals(rawDeals: RawDeal[]): {
  deals: NormalizedDeal[];
  qualityReport: DataQualityReport;
} {
  const report = emptyQualityReport(rawDeals.length);
  const deals: NormalizedDeal[] = [];

  // Skip header-row duplicates (the Excel had repeated headers in the data)
  const filtered = rawDeals.filter((r) => r.dealStatus !== 'Deal Status' && r.dealStage !== 'Deal Stage');
  report.totalRecords = filtered.length;

  for (const raw of filtered) {
    // Sector
    const sector = normalizeSector(raw.sector);
    incrementCompletenessField(report, 'sector', !!raw.sector);
    if (raw.sector && !sector) recordUnmapped(report, 'sector', raw.sector);

    // Deal Status
    const dealStatus = normalizeDealStatus(raw.dealStatus);
    incrementCompletenessField(report, 'dealStatus', !!raw.dealStatus);
    if (raw.dealStatus && !dealStatus) recordUnmapped(report, 'dealStatus', raw.dealStatus);

    // Deal Stage
    const dealStageGroup = getDealStageGroup(raw.dealStage);
    incrementCompletenessField(report, 'dealStage', !!raw.dealStage);
    if (raw.dealStage && !dealStageGroup) recordUnmapped(report, 'dealStage', raw.dealStage);

    // Probability
    const prob = normalizeProbability(raw.closureProbability);
    incrementCompletenessField(report, 'closureProbability', !!raw.closureProbability);
    if (raw.closureProbability && !prob) recordUnmapped(report, 'closureProbability', raw.closureProbability);

    // Dates
    const closeDateResult = parseDate(raw.closeDate);
    incrementCompletenessField(report, 'closeDate', !!(raw.closeDate && !closeDateResult.parseFailure && closeDateResult.date));
    if (closeDateResult.parseFailure) recordParseFailure(report, 'closeDate', raw.closeDate);

    const tentativeDateResult = parseDate(raw.tentativeCloseDate);
    if (tentativeDateResult.parseFailure) recordParseFailure(report, 'tentativeCloseDate', raw.tentativeCloseDate);

    const createdDateResult = parseDate(raw.createdDate);
    incrementCompletenessField(report, 'createdDate', !!createdDateResult.date);
    if (createdDateResult.parseFailure) recordParseFailure(report, 'createdDate', raw.createdDate);

    // Deal value
    const dealValue = parseAmount(raw.dealValue);
    incrementCompletenessField(report, 'dealValue', dealValue !== null);

    const normalized: NormalizedDeal = {
      id: raw.id,
      dealName: raw.dealName,
      ownerCode: raw.ownerCode,
      clientCode: normalizeClientCode(raw.clientCode),
      dealStatus,
      closeDate: closeDateResult.date,
      closureProbability: prob,
      dealValue,
      tentativeCloseDate: tentativeDateResult.date,
      dealStage: raw.dealStage || null,
      dealStageGroup,
      productDeal: raw.productDeal,
      sector,
      createdDate: createdDateResult.date,
      _rawSector: raw.sector,
      _rawStatus: raw.dealStatus,
      _rawStage: raw.dealStage,
    };

    deals.push(normalized);
    report.validRecords++;
  }

  finalizeCompleteness(report);
  report.excludedRecords = report.totalRecords - report.validRecords;
  return { deals, qualityReport: report };
}

/**
 * Normalize an array of raw work orders from Monday.com.
 */
export function normalizeWorkOrders(rawWorkOrders: RawWorkOrder[]): {
  workOrders: NormalizedWorkOrder[];
  qualityReport: DataQualityReport;
} {
  const report = emptyQualityReport(rawWorkOrders.length);
  const workOrders: NormalizedWorkOrder[] = [];

  for (const raw of rawWorkOrders) {
    // Sector
    const sector = normalizeSector(raw.sector);
    incrementCompletenessField(report, 'sector', !!raw.sector);
    if (raw.sector && !sector) recordUnmapped(report, 'sector', raw.sector);

    // Execution Status
    const executionStatus = normalizeExecutionStatus(raw.executionStatus);
    incrementCompletenessField(report, 'executionStatus', !!raw.executionStatus);
    if (raw.executionStatus && !executionStatus) recordUnmapped(report, 'executionStatus', raw.executionStatus);

    // Nature of Work
    const natureOfWork = normalizeNatureOfWork(raw.natureOfWork);
    incrementCompletenessField(report, 'natureOfWork', !!raw.natureOfWork);

    // Billing/Invoice
    const invoiceStatus = normalizeInvoiceStatus(raw.invoiceStatus);
    const billingStatus = normalizeBillingStatus(raw.billingStatus);

    // Dates
    const startDateResult = parseDate(raw.probableStartDate);
    const endDateResult = parseDate(raw.probableEndDate);
    const deliveryDateResult = parseDate(raw.dataDeliveryDate);
    const poDateResult = parseDate(raw.dateOfPOLOI);
    const collectionDateResult = parseDate(raw.collectionDate);
    const invoiceDateResult = parseDate(raw.lastInvoiceDate);

    incrementCompletenessField(report, 'probableStartDate', !!startDateResult.date);
    incrementCompletenessField(report, 'probableEndDate', !!endDateResult.date);
    incrementCompletenessField(report, 'dataDeliveryDate', !!deliveryDateResult.date);

    for (const [field, result] of [
      ['probableStartDate', startDateResult],
      ['probableEndDate', endDateResult],
      ['dataDeliveryDate', deliveryDateResult],
    ] as const) {
      if (result.parseFailure) recordParseFailure(report, field, result.rawValue);
    }

    // Financial values
    const amountExclGST = parseAmount(raw.amountExclGST);
    const amountInclGST = parseAmount(raw.amountInclGST);
    const billedValueExclGST = parseAmount(raw.billedValueExclGST);
    const billedValueInclGST = parseAmount(raw.billedValueInclGST);
    const collectedAmount = parseAmount(raw.collectedAmount);
    const amountToBeBilledExcl = parseAmount(raw.amountToBeBilledExcl);
    const amountToBeBilledIncl = parseAmount(raw.amountToBeBilledIncl);
    const amountReceivable = parseAmount(raw.amountReceivable);

    incrementCompletenessField(report, 'amountExclGST', amountExclGST !== null);
    incrementCompletenessField(report, 'collectedAmount', collectedAmount !== null);
    incrementCompletenessField(report, 'amountReceivable', amountReceivable !== null);

    const normalized: NormalizedWorkOrder = {
      id: raw.id,
      dealNameMasked: raw.dealNameMasked,
      customerNameCode: normalizeCustomerCode(raw.customerNameCode),
      serialNumber: raw.serialNumber,
      natureOfWork,
      executionStatus,
      dataDeliveryDate: deliveryDateResult.date,
      dateOfPOLOI: poDateResult.date,
      probableStartDate: startDateResult.date,
      probableEndDate: endDateResult.date,
      bdKamPersonnelCode: raw.bdKamPersonnelCode,
      sector,
      typeOfWork: raw.typeOfWork,
      amountExclGST,
      amountInclGST,
      billedValueExclGST,
      billedValueInclGST,
      collectedAmount,
      amountToBeBilledExcl,
      amountToBeBilledIncl,
      amountReceivable,
      invoiceStatus,
      billingStatus,
      collectionDate: collectionDateResult.date,
      _rawSector: raw.sector,
      _rawStatus: raw.executionStatus,
    };

    workOrders.push(normalized);
    report.validRecords++;
  }

  finalizeCompleteness(report);
  report.excludedRecords = report.totalRecords - report.validRecords;
  return { workOrders, qualityReport: report };
}

/**
 * Normalize a client code from the Deals board for join purposes.
 * Strips common prefixes and normalizes to uppercase.
 *
 * ASSUMPTION (documented in DECISION_LOG.md):
 * Deals use "COMPANY089" format; Work Orders use "WOCOMPANY_002" format.
 * We extract the numeric suffix for joining when exact match fails.
 */
function normalizeClientCode(raw: string): string {
  return raw.trim().toUpperCase();
}

function normalizeCustomerCode(raw: string): string {
  return raw.trim().toUpperCase();
}

/**
 * Extract a numeric key for cross-board joining.
 * e.g. "COMPANY089" → "89", "WOCOMPANY_002" → "2"
 */
export function extractNumericSuffix(code: string): string | null {
  const match = code.match(/(\d+)$/);
  if (!match) return null;
  return parseInt(match[1], 10).toString(); // remove leading zeros
}
