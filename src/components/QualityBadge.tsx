'use client';

import React, { useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Database,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { DataQualityReport } from '@/lib/normalization/types';

interface QualityBadgeProps {
  report: DataQualityReport;
}

export function QualityBadge({ report }: QualityBadgeProps) {
  const [isOpen, setIsOpen] = useState(false);

  const hasParseFailures = Object.keys(report.parseFailures || {}).length > 0;
  const hasUnmapped = Object.keys(report.unmappedValues || {}).length > 0;
  const hasExcluded = report.excludedRecords > 0;
  const hasWarnings = hasParseFailures || hasUnmapped || hasExcluded;

  const validPct =
    report.totalRecords > 0
      ? Math.round((report.validRecords / report.totalRecords) * 100)
      : 100;

  const getScoreColor = (pct: number) => {
    if (pct >= 90) return 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10';
    if (pct >= 70) return 'text-amber-400 border-amber-500/30 bg-amber-500/10';
    return 'text-rose-400 border-rose-500/30 bg-rose-500/10';
  };

  const getBadgeStyle = () => {
    if (!hasWarnings && validPct >= 90) {
      return 'border-emerald-500/30 bg-emerald-950/30 text-emerald-300 hover:bg-emerald-900/40';
    }
    if (hasWarnings || validPct < 80) {
      return 'border-amber-500/30 bg-amber-950/30 text-amber-300 hover:bg-amber-900/40';
    }
    return 'border-cyan-500/30 bg-cyan-950/30 text-cyan-300 hover:bg-cyan-900/40';
  };

  return (
    <div className="inline-block text-xs">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-mono transition-all ${getBadgeStyle()}`}
      >
        {hasWarnings ? (
          <AlertTriangle className="h-3.5 w-3.5 text-amber-400 flex-shrink-0" />
        ) : (
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 flex-shrink-0" />
        )}
        <span className="font-semibold">Data Quality</span>
        <span className="opacity-60">•</span>
        <span>{validPct}% Valid</span>
        {isOpen ? (
          <ChevronUp className="h-3 w-3 opacity-70" />
        ) : (
          <ChevronDown className="h-3 w-3 opacity-70" />
        )}
      </button>

      {isOpen && (
        <div className="mt-2 w-full max-w-md rounded-lg border border-cyan-500/20 bg-[#0B1320] p-3.5 shadow-xl backdrop-blur-md">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-2.5">
            <div className="flex items-center gap-1.5 text-slate-200 font-semibold">
              <Database className="h-3.5 w-3.5 text-cyan-400" />
              <span>Data Quality Report</span>
            </div>
            <span
              className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold border ${getScoreColor(
                validPct
              )}`}
            >
              {validPct}% Completeness
            </span>
          </div>

          {/* Row Counts */}
          <div className="grid grid-cols-3 gap-2 text-[11px] mb-3">
            <div className="bg-slate-900/80 p-2 rounded border border-slate-800/80">
              <div className="text-slate-400">Total Rows</div>
              <div className="font-mono text-slate-100 font-semibold mt-0.5">
                {report.totalRecords}
              </div>
            </div>
            <div className="bg-slate-900/80 p-2 rounded border border-slate-800/80">
              <div className="text-slate-400">Valid Rows</div>
              <div className="font-mono text-emerald-400 font-semibold mt-0.5">
                {report.validRecords}
              </div>
            </div>
            <div className="bg-slate-900/80 p-2 rounded border border-slate-800/80">
              <div className="text-slate-400">Excluded</div>
              <div className="font-mono text-slate-400 font-semibold mt-0.5">
                {report.excludedRecords}
              </div>
            </div>
          </div>

          {/* Field Completeness */}
          {report.fieldCompleteness && Object.keys(report.fieldCompleteness).length > 0 && (
            <div className="mb-3">
              <div className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Field Completeness
              </div>
              <div className="space-y-1.5">
                {Object.entries(report.fieldCompleteness).map(([field, stat]) => {
                  const numPct = parseInt(stat.pct, 10) || 0;
                  return (
                    <div key={field} className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400 truncate max-w-[200px]">{field}</span>
                      <div className="flex items-center gap-2 font-mono">
                        <div className="w-16 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              numPct >= 90
                                ? 'bg-emerald-400'
                                : numPct >= 50
                                ? 'bg-cyan-400'
                                : 'bg-amber-400'
                            }`}
                            style={{ width: `${numPct}%` }}
                          />
                        </div>
                        <span className="text-slate-300 text-[10px] w-8 text-right">
                          {stat.pct}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Caveats / Warnings */}
          {hasWarnings && (
            <div className="border-t border-slate-800 pt-2 space-y-1.5">
              <div className="text-[11px] font-semibold text-amber-400 flex items-center gap-1">
                <AlertCircle className="h-3 w-3" />
                <span>Caveats & Quality Notes</span>
              </div>
              {hasParseFailures && (
                <div className="text-[10px] text-slate-400 pl-4 border-l border-amber-500/40">
                  {Object.entries(report.parseFailures).map(([field, values]) => (
                    <div key={field}>
                      {field}: {values.length} unparsed value(s)
                    </div>
                  ))}
                </div>
              )}
              {hasUnmapped && (
                <div className="text-[10px] text-slate-400 pl-4 border-l border-amber-500/40">
                  {Object.entries(report.unmappedValues).map(([field, values]) => (
                    <div key={field}>
                      {field}: normalized {values.slice(0, 3).join(', ')} via fuzzy matcher
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {!hasWarnings && (
            <div className="border-t border-slate-800 pt-2 flex items-center gap-1.5 text-[10px] text-emerald-400">
              <CheckCircle2 className="h-3 w-3" />
              <span>All mandatory schema attributes verified.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default QualityBadge;
