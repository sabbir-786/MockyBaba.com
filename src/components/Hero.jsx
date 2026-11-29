import React from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Play,
  Sparkles,
  TrendingUp,
} from "lucide-react";

const formatNumber = (value) => new Intl.NumberFormat("en-IN").format(value);

function AccuracyCircle({ accuracy, loading }) {
  const radius = 51;
  const circumference = 2 * Math.PI * radius;
  const filled =
    (Math.min(100, Math.max(0, accuracy ?? 0)) / 100) * circumference;

  return (
    <div
      className="relative mx-auto size-38 shrink-0 sm:size-42"
      role="img"
      aria-label={
        loading
          ? "Loading overall accuracy"
          : accuracy === null
            ? "No graded answers yet"
            : `Overall accuracy: ${accuracy}%`
      }
    >
      <svg
        viewBox="0 0 128 128"
        className="size-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          className="stroke-emerald-100"
          strokeWidth="10"
        />
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          className="stroke-emerald-600 transition-all duration-500"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <strong className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          {loading ? "···" : accuracy === null ? "—" : `${accuracy}%`}
        </strong>
        <span className="mt-1 text-center text-[11px] font-medium text-slate-500">
          Overall accuracy
        </span>
      </div>
    </div>
  );
}

export default function Hero({
  firstName,
  totals,
  overallAccuracy,
  statsUnavailable,
  onStartPractice,
  onOpenStatistics,
}) {
  return (
    <section className="relative isolate overflow-hidden rounded-3xl border border-slate-200/80 bg-linear-to-br from-white via-emerald-50/40 to-teal-50/50 p-5 shadow-xs sm:p-8 lg:p-10">
      <div
        className="pointer-events-none absolute -right-24 -top-28 -z-10 size-80 rounded-full bg-emerald-200/25 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-32 left-1/4 -z-10 size-80 rounded-full bg-teal-200/20 blur-3xl"
        aria-hidden="true"
      />

      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-12">
        <div className="min-w-0 py-1 sm:py-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3.5 py-1.5 text-[11px] font-bold tracking-[0.12em] text-emerald-700 shadow-2xs">
            <Sparkles size={13} aria-hidden="true" />
            YOUR PERSONAL PRACTICE SPACE
          </span>
          <h1 className="mt-5 text-3xl font-extrabold leading-[1.15] tracking-tight text-slate-900 sm:text-4xl lg:text-[42px]">
            Ready to level up,
            <span className="block text-emerald-600">{firstName}?</span>
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-7 text-slate-600 sm:text-[15px]">
            Build exam confidence one question at a time. Practice chapter-wise,
            understand your accuracy, and stay focused on your next goal.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onStartPractice}
              className="inline-flex items-center gap-2.5 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              <Play size={15} fill="currentColor" aria-hidden="true" />
              Start practice
              <ArrowRight size={16} aria-hidden="true" />
            </button>
            <a
              href="#subjects"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-2xs transition-colors hover:border-emerald-200 hover:bg-emerald-50/50 hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              Explore subjects <ChevronRight size={16} aria-hidden="true" />
            </a>
          </div>
          <p className="mt-6 flex items-center gap-2 text-xs font-medium text-slate-500">
            <CheckCircle2 size={15} className="text-emerald-600" aria-hidden="true" />
            Prelims &amp; Mains focused preparation
          </p>
        </div>

        {/* Practice Overview Card */}
        <div className="rounded-3xl border border-slate-200/80 bg-white/95 p-5 shadow-sm backdrop-blur-sm sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold tracking-[0.16em] text-emerald-600">
                YOUR PERFORMANCE
              </p>
              <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">
                Practice overview
              </h2>
            </div>
            <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <TrendingUp size={18} aria-hidden="true" />
            </span>
          </div>

          <div className="my-5">
            <AccuracyCircle
              loading={statsUnavailable}
              accuracy={statsUnavailable ? null : overallAccuracy}
            />
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 text-center">
            <div>
              <p className="text-xs text-slate-500">Practice sessions</p>
              <p className="mt-1 text-xl font-extrabold text-slate-900">
                {statsUnavailable ? "—" : formatNumber(totals.sessions)}
              </p>
            </div>
            <div className="border-l border-slate-100">
              <p className="text-xs text-slate-500">Questions solved</p>
              <p className="mt-1 text-xl font-extrabold text-slate-900">
                {statsUnavailable ? "—" : formatNumber(totals.attempted)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenStatistics}
            className="mt-4 flex w-full items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 transition-colors hover:border-emerald-600 hover:bg-emerald-600 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <span>View full statistics</span>
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}