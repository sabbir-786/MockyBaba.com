import React from "react";
import { ArrowRight } from "lucide-react";

const formatNumber = (value) => new Intl.NumberFormat("en-IN").format(value);

const getAccuracy = ({ correct, graded }) =>
  graded > 0 ? Math.round((correct / graded) * 100) : null;

export default function SubjectCard({ subject, loading, failed, onOpen }) {
  const Icon = subject.icon;
  const accuracy = getAccuracy(subject);
  const showValue = (value) => (loading || failed ? "—" : formatNumber(value));

  return (
    <article className="group flex h-full flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:border-emerald-300 hover:shadow-md motion-reduce:transform-none sm:p-6">
      <div className="flex items-center justify-between">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 transition-colors group-hover:bg-emerald-600 group-hover:text-white">
          <Icon size={24} strokeWidth={1.9} aria-hidden="true" />
        </span>
        <span className="text-xs font-semibold tracking-[0.16em] text-slate-400">
          {subject.number} / 03
        </span>
      </div>

      <div className="mt-6">
        <p className="text-[10px] font-bold tracking-[0.19em] text-emerald-600">
          {subject.label}
        </p>
        <h3 className="mt-2 text-xl font-extrabold tracking-tight text-slate-900">
          {subject.name}
        </h3>
        <p className="mt-2.5 min-h-16 text-sm leading-6 text-slate-600">
          {subject.description}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {subject.topics.map((topic) => (
          <span
            key={topic}
            className="rounded-full border border-emerald-100 bg-emerald-50/60 px-3 py-1 text-[11px] font-medium text-emerald-800"
          >
            {topic}
          </span>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-3 gap-2 border-t border-slate-100 pt-5">
        <div>
          <p className="text-[11px] text-slate-500">
            {subject.id === "manual" ? "Practice mode" : "Chapters"}
          </p>
          <p className="mt-1 text-lg font-extrabold text-slate-900">
            {subject.id === "manual" ? "Custom" : formatNumber(subject.chapters)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500">
            {subject.id === "manual" ? "Sessions" : "Total topics"}
          </p>
          <p className="mt-1 text-lg font-extrabold text-slate-900">
            {subject.id === "manual"
              ? showValue(subject.sessions)
              : formatNumber(subject.topicCount)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500">Questions</p>
          <p className="mt-1 text-lg font-extrabold text-slate-900">
            {showValue(subject.attempted)}
          </p>
        </div>
      </div>

      <div className="mt-6">
        <div className="mb-2 flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-500">Answer accuracy</span>
          <span className="font-bold text-emerald-700">
            {loading || failed
              ? "—"
              : accuracy === null
                ? "Not graded"
                : `${accuracy}%`}
          </span>
        </div>
        <div
          className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuenow={loading || failed ? 0 : accuracy ?? 0}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${subject.name} accuracy`}
        >
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-500"
            style={{ width: `${loading || failed ? 0 : accuracy ?? 0}%` }}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={() => onOpen(subject.id)}
        className="mt-6 flex w-full items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 transition-colors hover:border-emerald-600 hover:bg-emerald-600 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        <span>
          {subject.id === "manual" ? "Create a practice set" : "Start practicing"}
        </span>
        <ArrowRight size={17} aria-hidden="true" />
      </button>
    </article>
  );
}