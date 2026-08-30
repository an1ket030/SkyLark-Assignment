/**
 * Category/text normalization for sector names, deal statuses, deal stages,
 * work order execution statuses, etc.
 *
 * Strategy:
 * 1. Exact match (case-insensitive, trimmed)
 * 2. Fuzzy match via Levenshtein distance ≤ 2
 * 3. If no match → logged as unmapped, NOT silently dropped
 *
 * Canonical values are derived from the actual Excel data profiling.
 */

import { distance } from 'fastest-levenshtein';
import type {
  DealStatus,
  DealStageGroup,
  Sector,
  Probability,
  NatureOfWork,
  ExecutionStatus,
  InvoiceStatus,
  BillingStatus,
} from './types';

// ---- Deal Status ----

const DEAL_STATUS_MAP: Record<string, DealStatus> = {
  open: 'open',
  'on hold': 'on_hold',
  onhold: 'on_hold',
  'on-hold': 'on_hold',
  dead: 'dead',
  lost: 'dead',
  won: 'won',
  closed: 'won',
  'closed won': 'won',
};

export function normalizeDealStatus(raw: string): DealStatus | null {
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  return fuzzyLookup(key, DEAL_STATUS_MAP);
}

// ---- Deal Stage Grouping ----
// Stages from actual data: A–O + Project Completed
// Grouped into logical pipeline phases for reporting

const STAGE_GROUP_MAP: Record<string, DealStageGroup> = {
  'a. lead generated': 'early_pipeline',
  'b. sales qualified leads': 'early_pipeline',
  'c. demo done': 'early_pipeline',
  'd. feasibility': 'active_pipeline',
  'e. proposal/commercials sent': 'active_pipeline',
  'f. negotiations': 'negotiation',
  'g. project won': 'won',
  'h. work order received': 'won',
  'i. poc': 'invoiced',
  'j. invoice sent': 'invoiced',
  'k. amount accrued': 'invoiced',
  'l. project lost': 'lost',
  'm. projects on hold': 'on_hold',
  'n. not relevant at the moment': 'not_relevant',
  'o. not relevant at all': 'not_relevant',
  'project completed': 'won',
};

export function getDealStageGroup(rawStage: string): DealStageGroup | null {
  const key = rawStage.trim().toLowerCase();
  if (!key) return null;
  const direct = STAGE_GROUP_MAP[key];
  if (direct) return direct;
  return fuzzyLookup(key, STAGE_GROUP_MAP);
}

// ---- Closure Probability ----

const PROBABILITY_MAP: Record<string, Probability> = {
  high: 'high',
  h: 'high',
  medium: 'medium',
  med: 'medium',
  m: 'medium',
  low: 'low',
  l: 'low',
};

export const PROBABILITY_MULTIPLIERS: Record<Probability, number> = {
  high: 0.8,
  medium: 0.5,
  low: 0.2,
};

export function normalizeProbability(raw: string): Probability | null {
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  return fuzzyLookup(key, PROBABILITY_MAP);
}

// ---- Sectors ----
// Canonical set from both Deals and Work Orders boards (merged)

const SECTOR_MAP: Record<string, Sector> = {
  mining: 'Mining',
  powerline: 'Powerline',
  'power line': 'Powerline',
  renewables: 'Renewables',
  renewable: 'Renewables',
  solar: 'Renewables',
  railways: 'Railways',
  railway: 'Railways',
  construction: 'Construction',
  'security and surveillance': 'Security and Surveillance',
  security: 'Security and Surveillance',
  surveillance: 'Security and Surveillance',
  aviation: 'Aviation',
  manufacturing: 'Manufacturing',
  dsp: 'DSP',
  tender: 'Tender',
  others: 'Others',
  other: 'Others',
};

export function normalizeSector(raw: string): Sector | null {
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  return fuzzyLookup(key, SECTOR_MAP);
}

// ---- Work Order Execution Status ----

const EXECUTION_STATUS_MAP: Record<string, ExecutionStatus> = {
  completed: 'Completed',
  'not started': 'Not Started',
  notstarted: 'Not Started',
  ongoing: 'Ongoing',
  'in progress': 'Ongoing',
  'executed until current month': 'Ongoing',
  'pause / struck': 'Paused',
  paused: 'Paused',
  stuck: 'Paused',
  'partial completed': 'Partial Completed',
  'partially completed': 'Partial Completed',
  'details pending from client': 'Details Pending',
  'details pending': 'Details Pending',
};

export function normalizeExecutionStatus(raw: string): ExecutionStatus | null {
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  return fuzzyLookup(key, EXECUTION_STATUS_MAP);
}

// ---- Nature of Work ----

const NATURE_OF_WORK_MAP: Record<string, NatureOfWork> = {
  'one time project': 'One time Project',
  'one-time project': 'One time Project',
  'proof of concept': 'Proof of Concept',
  poc: 'Proof of Concept',
  'monthly contract': 'Monthly Contract',
  'annual rate contract': 'Annual Rate Contract',
  arc: 'Annual Rate Contract',
};

export function normalizeNatureOfWork(raw: string): NatureOfWork | null {
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  return fuzzyLookup(key, NATURE_OF_WORK_MAP);
}

// ---- Invoice Status ----

const INVOICE_STATUS_MAP: Record<string, InvoiceStatus> = {
  'not billed yet': 'Not billed yet',
  unbilled: 'Not billed yet',
  'fully billed': 'Fully Billed',
  'fully-billed': 'Fully Billed',
  'partially billed': 'Partially Billed',
  'partial billed': 'Partially Billed',
  'billed- visit 7': 'Partially Billed',
  'billed- visit 3': 'Partially Billed',
  stuck: 'Stuck',
};

export function normalizeInvoiceStatus(raw: string): InvoiceStatus | null {
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  return fuzzyLookup(key, INVOICE_STATUS_MAP);
}

// ---- Billing Status ----

const BILLING_STATUS_MAP: Record<string, BillingStatus> = {
  'update required': 'Update Required',
  'partially billed': 'Partially Billed',
  billed: 'Billed',
  billed$: 'Billed', // typo "BIlled" in data
  illed: 'Billed',   // covers "BIlled" lowercased → "illed"
  'not billable': 'Not Billable',
  stuck: 'Stuck',
};

export function normalizeBillingStatus(raw: string): BillingStatus | null {
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  // Manual fix for "BIlled" typo in the actual data
  if (key === 'illed' || key === 'billed' || key === 'billed.') return 'Billed';
  return fuzzyLookup(key, BILLING_STATUS_MAP);
}

// ---- Generic fuzzy lookup ----

/**
 * Look up a canonical value from a map using Levenshtein distance as fallback.
 * Returns null if no match found within threshold.
 * Threshold of 2 allows for minor typos without excessive false positives.
 */
function fuzzyLookup<T>(key: string, map: Record<string, T>): T | null {
  // Exact match first
  if (Object.prototype.hasOwnProperty.call(map, key)) {
    return map[key];
  }

  // Fuzzy match
  let bestMatch: T | null = null;
  let bestDist = Infinity;

  for (const [candidate, value] of Object.entries(map)) {
    const d = distance(key, candidate);
    if (d < bestDist) {
      bestDist = d;
      bestMatch = value;
    }
  }

  return bestDist <= 2 ? bestMatch : null;
}

// Export the fuzzy lookup for use in normalization index
export { fuzzyLookup };
