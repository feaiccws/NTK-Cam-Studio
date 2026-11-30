import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  FastForward,
  Play,
  SkipForward,
  Timer,
} from 'lucide-react';
import type { RecordingPerformanceSummary, SlidePerformanceMetric } from '../types/studio';
import { formatTimecode } from '../utils/compositorMath';
import {
  buildPacingInsightText,
  formatMetricSeconds,
  formatSignedDeltaSec,
} from '../utils/performanceSummary';

interface PerformanceSummaryViewProps {
  summary: RecordingPerformanceSummary;
  onSeekToSec?: (sec: number) => void;
}

function getStatusPresentation(metric: SlidePerformanceMetric): {
  label: string;
  badgeClass: string;
  rowClass: string;
  barClass: string;
  icon: React.ReactNode;
} {
  switch (metric.status) {
    case 'over':
      return {
        label: 'Over Target',
        badgeClass:
          'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/45',
        rowClass:
          'bg-rose-50/75 dark:bg-rose-500/[0.08] border-rose-300/90 dark:border-rose-500/40',
        barClass: 'bg-rose-500 dark:bg-rose-400',
        icon: <AlertTriangle className="w-3 h-3 shrink-0" />,
      };
    case 'under':
      return {
        label: 'Too Fast',
        badgeClass:
          'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/45',
        rowClass:
          'bg-amber-50/75 dark:bg-amber-500/[0.08] border-amber-300/90 dark:border-amber-500/40',
        barClass: 'bg-amber-500 dark:bg-amber-400',
        icon: <FastForward className="w-3 h-3 shrink-0" />,
      };
    case 'on-target':
      return {
        label: 'On Target',
        badgeClass:
          'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/45',
        rowClass:
          'bg-white dark:bg-[#12151C] border-slate-200 dark:border-[#252A36]',
        barClass: 'bg-emerald-500 dark:bg-emerald-400',
        icon: <CheckCircle2 className="w-3 h-3 shrink-0" />,
      };
    case 'unvisited':
      return {
        label: 'Skipped',
        badgeClass:
          'bg-slate-200/90 text-slate-700 border-slate-300 dark:bg-slate-700/50 dark:text-slate-300 dark:border-slate-600',
        rowClass:
          'bg-slate-50/80 dark:bg-[#13161E] border-dashed border-slate-300 dark:border-[#2C3140] opacity-80',
        barClass: 'bg-slate-400 dark:bg-slate-600',
        icon: <SkipForward className="w-3 h-3 shrink-0" />,
      };
    case 'unpaced':
      return {
        label: 'No Target',
        badgeClass:
          'bg-slate-100 text-slate-700 border-slate-300 dark:bg-[#1D212B] dark:text-slate-300 dark:border-[#2E3442]',
        rowClass:
          'bg-white dark:bg-[#12151C] border-slate-200 dark:border-[#252A36]',
        barClass: 'bg-blue-500 dark:bg-blue-400',
        icon: <Clock className="w-3 h-3 shrink-0" />,
      };
  }
}

export const PerformanceSummaryView: React.FC<PerformanceSummaryViewProps> = ({
  summary,
  onSeekToSec,
}) => {
  const flaggedCount = summary.overTimeCount + summary.underTimeCount;
  const maxBarScaleSec = Math.max(
    1,
    ...summary.slides.map((s) => Math.max(s.actualSec, s.configuredSec))
  );
  const insightText = buildPacingInsightText(summary);

  return (
    <div data-testid="performance-summary-panel" className="space-y-3">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#171A22] border border-slate-200 dark:border-[#262B36]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
            <Clock className="w-3 h-3 text-blue-600 dark:text-blue-400" />
            Total Recorded
          </div>
          <div
            data-testid="perf-total-recorded"
            className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-1"
          >
            {formatTimecode(summary.totalRecordedSec, true)}
          </div>
          <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
            Target deck: {summary.totalConfiguredSec > 0 ? formatTimecode(summary.totalConfiguredSec) : 'None'}
          </div>
        </div>

        <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#171A22] border border-slate-200 dark:border-[#262B36]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
            <BarChart3 className="w-3 h-3 text-blue-600 dark:text-blue-400" />
            Slides Covered
          </div>
          <div
            data-testid="perf-slides-covered"
            className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-1"
          >
            {summary.slidesVisitedCount} / {summary.totalSlidesCount}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
            {summary.unvisitedCount > 0
              ? `${summary.unvisitedCount} skipped`
              : summary.totalSlidesCount > 0
                ? 'Full deck covered'
                : 'No slides in deck'}
          </div>
        </div>

        <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#171A22] border border-slate-200 dark:border-[#262B36]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
            <Timer className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            On-Target Pace
          </div>
          <div
            data-testid="perf-pacing-score"
            className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-1"
          >
            {summary.pacingScorePct !== null ? `${summary.pacingScorePct}%` : '—'}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
            {summary.onTargetCount} slide{summary.onTargetCount === 1 ? '' : 's'} within target
          </div>
        </div>

        <div
          className={`p-3 rounded-lg border ${
            flaggedCount > 0
              ? 'bg-rose-50/70 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/35'
              : 'bg-slate-50 dark:bg-[#171A22] border-slate-200 dark:border-[#262B36]'
          }`}
        >
          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
            <AlertTriangle
              className={`w-3 h-3 ${
                flaggedCount > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            />
            Pacing Alerts
          </div>
          <div
            data-testid="perf-alerts-count"
            className={`text-base font-mono font-semibold tabular-nums mt-1 ${
              flaggedCount > 0
                ? 'text-rose-700 dark:text-rose-200'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {flaggedCount} flagged
          </div>
          <div className="text-[10px] font-mono tabular-nums text-slate-600 dark:text-slate-400 mt-0.5">
            {summary.overTimeCount} over · {summary.underTimeCount} too fast
          </div>
        </div>
      </div>

      {/* Per-Slide Breakdown Section */}
      <section className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#171A22] border border-slate-200 dark:border-[#262B36] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Time Spent Per Slide
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Flagged when outside ±25% (min 2s grace) of configured target
          </span>
        </div>

        {summary.slides.length === 0 ? (
          <p className="text-xs text-slate-600 dark:text-slate-400 bg-white dark:bg-[#12151C] border border-slate-200 dark:border-[#252A36] rounded-lg px-3 py-3">
            No slides were loaded in your deck for this recording.
          </p>
        ) : (
          <div
            data-testid="performance-slide-list"
            className="space-y-2 max-h-60 overflow-y-auto pr-1 studio-scroll"
          >
            {summary.slides.map((metric) => {
              const style = getStatusPresentation(metric);
              const actualWidthPct = Math.min(100, (metric.actualSec / maxBarScaleSec) * 100);
              const targetMarkerPct =
                metric.configuredSec > 0
                  ? Math.min(100, (metric.configuredSec / maxBarScaleSec) * 100)
                  : null;

              return (
                <div
                  key={metric.slideId}
                  data-testid={`perf-slide-row-${metric.slideIndex}`}
                  data-pacing-status={metric.status}
                  className={`p-2.5 rounded-lg border transition-colors ${style.rowClass}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {/* Left: Thumbnail + Slide Title */}
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {metric.thumbnailUrl && (
                        <img
                          src={metric.thumbnailUrl}
                          alt={metric.title}
                          className="w-12 h-7 object-cover rounded border border-slate-300 dark:border-white/10 shrink-0 bg-slate-900"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                            #{metric.slideIndex + 1}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {metric.title}
                          </span>
                          {metric.visits > 1 && (
                            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                              ({metric.visits}× visits)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>
                            Spent:{' '}
                            <strong className="text-slate-900 dark:text-slate-100">
                              {formatMetricSeconds(metric.actualSec)}
                            </strong>
                          </span>
                          <span>
                            Target:{' '}
                            {metric.configuredSec > 0 ? `${metric.configuredSec}s` : 'Hold'}
                          </span>
                          {metric.deltaSec !== null && (
                            <span
                              className={
                                metric.status === 'over'
                                  ? 'text-rose-700 dark:text-rose-300 font-semibold'
                                  : metric.status === 'under'
                                    ? 'text-amber-700 dark:text-amber-300 font-semibold'
                                    : 'text-emerald-700 dark:text-emerald-300'
                              }
                            >
                              {formatSignedDeltaSec(metric.deltaSec)}
                              {metric.deltaPct !== null
                                ? ` (${metric.deltaPct > 0 ? '+' : ''}${metric.deltaPct}%)`
                                : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Status Badge + Jump Action */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold uppercase tracking-wide ${style.badgeClass}`}
                      >
                        {style.icon}
                        {style.label}
                      </span>

                      {metric.firstVisitSec !== null && onSeekToSec && (
                        <button
                          type="button"
                          onClick={() => onSeekToSec(metric.firstVisitSec!)}
                          aria-label={`Jump video to slide ${metric.slideIndex + 1} at ${formatTimecode(metric.firstVisitSec, true)}`}
                          title={`Jump to ${formatTimecode(metric.firstVisitSec, true)}`}
                          className="h-6 px-2 rounded bg-slate-100 hover:bg-slate-200 dark:bg-[#1E2330] dark:hover:bg-[#282F40] border border-slate-200 dark:border-[#30374A] text-[10px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition-colors"
                        >
                          <Play className="w-2.5 h-2.5 text-blue-600 dark:text-blue-400" />
                          {formatTimecode(metric.firstVisitSec)}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Proportional Actual vs Target Pacing Bar */}
                  <div className="mt-2 relative h-2 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-visible">
                    <div
                      className={`h-full rounded-full transition-all ${style.barClass}`}
                      style={{ width: `${Math.max(metric.actualSec > 0 ? 3 : 0, actualWidthPct)}%` }}
                    />
                    {targetMarkerPct !== null && (
                      <div
                        title={`Configured target: ${metric.configuredSec}s`}
                        aria-hidden="true"
                        className="absolute top-[-3px] bottom-[-3px] w-0.5 bg-slate-900 dark:bg-white rounded-full shadow-xs"
                        style={{ left: `${targetMarkerPct}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Coaching Takeaway */}
      <div
        data-testid="perf-insight-banner"
        className="px-3.5 py-2.5 rounded-lg bg-blue-50/70 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 text-xs text-blue-900 dark:text-blue-100 leading-relaxed"
      >
        {insightText}
      </div>
    </div>
  );
};
