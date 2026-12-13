import React from "react";
import { ArrowRight, Play } from "lucide-react";
import heroBg from "../assets/hero.svg";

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
    <section
      className="relative overflow-hidden rounded-2xl bg-[#17295c] bg-cover bg-center px-6 py-6 text-white shadow-md shadow-slate-900/15 sm:px-8 sm:py-7 lg:px-10 lg:py-8"
      style={{ backgroundImage: `url(${heroBg})` }}
    >
      <div className="relative z-10 grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
        {/* Greeting + actions */}
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-[2.15rem]">
            Welcome back{firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="mt-1.5 max-w-md text-sm text-slate-300 sm:text-base">
            Pick up where you left off.
          </p>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onStartPractice}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-teal-400/30 bg-[#3a7d8c] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#336e7b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300 motion-reduce:transition-none"
            >
              <Play size={15} className="fill-current" aria-hidden="true" />
              Start practice
            </button>
            <button
              type="button"
              onClick={onOpenStatistics}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none"
            >
              View statistics
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Glassmorphic stats panel */}
        <div className="grid grid-cols-2 divide-x divide-white/15 rounded-2xl border border-white/15 bg-white/10 px-4 py-4 text-center backdrop-blur-md">
          <div className="px-2">
            <p className="text-xs font-medium text-slate-300">
              Practice sessions
            </p>
            <p className="mt-1.5 text-3xl font-bold tabular-nums text-white">
              {sessions}
            </p>
          </div>
          <div className="px-2">
            <p className="text-xs font-medium text-slate-300">
              Questions solved
            </p>
            <p className="mt-1.5 text-3xl font-bold tabular-nums text-white">
              {solved}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}