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
    <section className="rounded-3xl border border-brand-navy/10 bg-linear-to-br from-white via-brand-soft/60 to-brand-bg p-5 shadow-sm shadow-brand-navy/5 sm:p-8 lg:p-10">
      <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-12">
        {/* Greeting + actions */}
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-brand-navy sm:text-3xl lg:text-4xl">
            Welcome back{firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="mt-2 max-w-md text-sm text-slate-600 sm:text-base">
            Pick up where you left off.
          </p>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onStartPractice}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-blue px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-blue/20 transition-colors hover:bg-brand-blue/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none"
            >
              <Play size={16} aria-hidden="true" />
              Start practice
            </button>
            <button
              type="button"
              onClick={onOpenStatistics}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-brand-blue/20 bg-white px-5 py-2.5 text-sm font-semibold text-brand-blue transition-colors hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none"
            >
              View statistics
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Only the two key stats */}
        <div className="grid grid-cols-2 rounded-2xl border border-brand-navy/10 bg-white p-4 text-center shadow-sm shadow-brand-navy/5">
          <div>
            <p className="text-xs text-slate-500">Practice sessions</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-brand-navy">{sessions}</p>
          </div>
          <div className="border-l border-slate-100">
            <p className="text-xs text-slate-500">Questions solved</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-brand-navy">{solved}</p>
          </div>
        </div>
      </div>
    </section>
  );
}