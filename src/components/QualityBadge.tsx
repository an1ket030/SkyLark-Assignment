/**
 * Data Quality Badge — shows a collapsible panel with completeness stats
 * for each agent response. Appears as a small pill under each message.
 */
'use client';

import { useState } from 'react';
import type { DataQualityReport } from '@/lib/normalization/types';

interface QualityBadgeProps {
  reports: DataQualityReport[];
  toolsUsed: string[];
}

const TOOL_LABELS: Record<string, string> = {
  query_pipeline_metrics: 'Pipeline',
  query_deals_by_sector: 'Sector Split',
  query_deals_by_time: 'Time Trend',
  query_work_order_status: 'WO Status',
  query_cycle_time: 'Cycle Time',
  query_billing_health: 'Billing',
  query_overdue_work_orders: 'Overdue WOs',
  query_cross_board: 'Cross-Board',
  generate_leadership_update: 'Leadership Update',
  ask_clarification: 'Clarification',
};

function mergeReports(reports: DataQualityReport[]): DataQualityReport | null {
  if (reports.length === 0) return null;
  if (reports.length === 1) return reports[0];

  return reports.reduce((acc, r) => ({
    totalRecords: acc.totalRecords + r.totalRecords,
    validRecords: acc.validRecords + r.validRecords,
    excludedRecords: acc.excludedRecords + r.excludedRecords,
    exclusionReasons: { ...acc.exclusionReasons, ...r.exclusionReasons },
    fieldCompleteness: { ...acc.fieldCompleteness, ...r.fieldCompleteness },
    unmappedValues: { ...acc.unmappedValues, ...r.unmappedValues },
    parseFailures: { ...acc.parseFailures, ...r.parseFailures },
  }));
}

export default function QualityBadge({ reports, toolsUsed }: QualityBadgeProps) {
  const [open, setOpen] = useState(false);
  const merged = mergeReports(reports);

  const hasIssues =
    merged &&
    (merged.excludedRecords > 0 ||
      Object.keys(merged.unmappedValues).length > 0 ||
      Object.keys(merged.parseFailures).length > 0);

  const badgeColor = hasIssues
    ? 'bg-amber-500/20 text-amber-300 border-amber-500/30 hover:bg-amber-500/30'
    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/30';

  return (
    <div className="mt-2">
      {/* Tool chips + quality button */}
      <div className="flex items-center gap-2 flex-wrap">
        {toolsUsed.map((t) => (
          <span
            key={t}
            className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 font-mono"
          >
            {TOOL_LABELS[t] ?? t}
          </span>
        ))}
        {merged && (
          <button
            onClick={() => setOpen(!open)}
            className={`text-[10px] px-2 py-0.5 rounded-full border font-medium transition-all ${badgeColor}`}
          >
            {hasIssues ? '⚠ ' : '✓ '}
            {merged.validRecords}/{merged.totalRecords} records
            {open ? ' ▲' : ' ▼'}
          </button>
        )}
      </div>

      {/* Expandable quality panel */}
      {open && merged && (
        <div className="mt-2 p-3 rounded-lg bg-slate-900/60 border border-slate-700/50 text-xs space-y-2">
          <div className="text-slate-400 font-semibold">Data Quality Report</div>

          {/* Summary row */}
          <div className="flex gap-4 text-slate-300">
            <span>Total: <strong>{merged.totalRecords}</strong></span>
            <span>Valid: <strong className="text-emerald-400">{merged.validRecords}</strong></span>
            {merged.excludedRecords > 0 && (
              <span>Excluded: <strong className="text-amber-400">{merged.excludedRecords}</strong></span>
            )}
          </div>

          {/* Field completeness */}
          {Object.keys(merged.fieldCompleteness).length > 0 && (
            <div>
              <div className="text-slate-500 mb-1">Field completeness:</div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
                {Object.entries(merged.fieldCompleteness)
                  .sort(([, a], [, b]) => a.present / a.total - b.present / b.total)
                  .slice(0, 8)
                  .map(([field, { present, total, pct }]) => (
                    <div key={field} className="flex justify-between gap-2">
                      <span className="text-slate-400 truncate max-w-[120px]">{field}</span>
                      <span className={parseInt(pct) < 80 ? 'text-amber-400' : 'text-slate-300'}>
                        {pct} ({present}/{total})
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Unmapped values */}
          {Object.keys(merged.unmappedValues).length > 0 && (
            <div>
              <div className="text-amber-400 mb-1">⚠ Unrecognized values (not dropped, counted separately):</div>
              {Object.entries(merged.unmappedValues).map(([field, vals]) => (
                <div key={field} className="text-slate-400">
                  <span className="text-slate-300">{field}:</span> {vals.join(', ')}
                </div>
              ))}
            </div>
          )}

          {/* Parse failures */}
          {Object.keys(merged.parseFailures).length > 0 && (
            <div>
              <div className="text-amber-400 mb-1">⚠ Date parse failures:</div>
              {Object.entries(merged.parseFailures).map(([field, vals]) => (
                <div key={field} className="text-slate-400">
                  <span className="text-slate-300">{field}:</span> {vals.slice(0, 3).join(', ')}
                  {vals.length > 3 && ` + ${vals.length - 3} more`}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
