import React from "react";
import { ArrowRight, Play } from "lucide-react";

const formatNumber = (value) => new Intl.NumberFormat("en-IN").format(value ?? 0);

export default function Hero({
  firstName,
  totals,
  statsUnavailable,
  onStartPractice,
  onOpenStatistics,
}) {
  const sessions = statsUnavailable ? "—" : formatNumber(totals?.sessions);
  const solved = statsUnavailable ? "—" : formatNumber(totals?.attempted);

  return (
    <section className="rounded-3xl border border-slate-200 bg-linear-to-br from-slate-50 via-emerald-50/40 to-teal-50/40 p-5 sm:p-8 lg:p-10">
      <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-12">
        {/* Greeting + actions */}
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-800 sm:text-3xl lg:text-4xl">
            Welcome back{firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="mt-2 max-w-md text-sm text-slate-600 sm:text-base">
            Pick up where you left off.
          </p>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onStartPractice}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 motion-reduce:transition-none"
            >
              <Play size={16} aria-hidden="true" />
              Start practice
            </button>
            <button
              type="button"
              onClick={onOpenStatistics}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 motion-reduce:transition-none"
            >
              View statistics
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Only the two key stats */}
        <div className="grid grid-cols-2 rounded-2xl border border-slate-200 bg-white/80 p-4 text-center">
          <div>
            <p className="text-xs text-slate-500">Practice sessions</p>
            <p className="mt-1 text-2xl font-bold text-slate-800">{sessions}</p>
          </div>
          <div className="border-l border-slate-100">
            <p className="text-xs text-slate-500">Questions solved</p>
            <p className="mt-1 text-2xl font-bold text-slate-800">{solved}</p>
          </div>
        </div>
      </div>
    </section>
  );
}