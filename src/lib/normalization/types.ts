/**
 * Shared types for the normalization and BI layers.
 */

export interface DataQualityReport {
  totalRecords: number;
  validRecords: number;
  excludedRecords: number;
  exclusionReasons: Record<string, number>; // reason → count
  fieldCompleteness: Record<string, { present: number; total: number; pct: string }>; // field → stats
  unmappedValues: Record<string, string[]>; // field → unrecognized raw values
  parseFailures: Record<string, string[]>; // field → values that failed parsing
}

export interface NormalizedDeal {
  id: string;
  dealName: string;
  ownerCode: string;
  clientCode: string; // normalized join key
  dealStatus: DealStatus | null;
  closeDate: Date | null;
  closureProbability: Probability | null;
  dealValue: number | null; // INR, excl. GST
  tentativeCloseDate: Date | null;
  dealStage: string | null; // kept as-is; stage group computed on query
  dealStageGroup: DealStageGroup | null;
  productDeal: string;
  sector: Sector | null;
  createdDate: Date | null;
  _rawSector: string;
  _rawStatus: string;
  _rawStage: string;
}

export interface NormalizedWorkOrder {
  id: string;
  dealNameMasked: string;
  customerNameCode: string; // normalized join key
  serialNumber: string;
  natureOfWork: NatureOfWork | null;
  executionStatus: ExecutionStatus | null;
  dataDeliveryDate: Date | null;
  dateOfPOLOI: Date | null;
  probableStartDate: Date | null;
  probableEndDate: Date | null;
  bdKamPersonnelCode: string;
  sector: Sector | null;
  typeOfWork: string;
  amountExclGST: number | null; // INR, excl. GST — contract value
  amountInclGST: number | null;
  billedValueExclGST: number | null;
  billedValueInclGST: number | null;
  collectedAmount: number | null;
  amountToBeBilledExcl: number | null;
  amountToBeBilledIncl: number | null;
  amountReceivable: number | null;
  invoiceStatus: InvoiceStatus | null;
  billingStatus: BillingStatus | null;
  collectionDate: Date | null;
  _rawSector: string;
  _rawStatus: string;
}

// ---- Canonical enums based on actual data in the Excel files ----

export type DealStatus = 'open' | 'won' | 'dead' | 'on_hold';

export type Probability = 'high' | 'medium' | 'low';

export type DealStageGroup =
  | 'early_pipeline'   // A, B, C
  | 'active_pipeline'  // D, E, F
  | 'negotiation'      // F, G
  | 'won'              // G, H, Project Completed
  | 'invoiced'         // I, J, K
  | 'lost'             // L
  | 'on_hold'          // M
  | 'not_relevant';    // N, O

export type Sector =
  | 'Mining'
  | 'Powerline'
  | 'Renewables'
  | 'Railways'
  | 'Construction'
  | 'Security and Surveillance'
  | 'Aviation'
  | 'Manufacturing'
  | 'DSP'
  | 'Tender'
  | 'Others';

export type NatureOfWork =
  | 'One time Project'
  | 'Proof of Concept'
  | 'Monthly Contract'
  | 'Annual Rate Contract';

export type ExecutionStatus =
  | 'Completed'
  | 'Not Started'
  | 'Ongoing'
  | 'Paused'
  | 'Partial Completed'
  | 'Details Pending';

export type InvoiceStatus =
  | 'Not billed yet'
  | 'Fully Billed'
  | 'Partially Billed'
  | 'Stuck';

export type BillingStatus =
  | 'Update Required'
  | 'Partially Billed'
  | 'Billed'
  | 'Not Billable'
  | 'Stuck';
