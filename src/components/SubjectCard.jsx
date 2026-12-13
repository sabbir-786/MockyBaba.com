import React from "react";
import { ArrowRight } from "lucide-react";

const formatNumber = (value) => new Intl.NumberFormat("en-IN").format(value);

const getAccuracy = ({ correct, graded }) =>
  graded > 0 ? Math.round((correct / graded) * 100) : null;

const THEME_BY_ID = {
  reasoning: {
    topBar: "bg-[#354b9c]",
    iconColor: "text-slate-700",
    accuracyText: "text-[#354b9c]",
    progressBar: "bg-[#354b9c]",
    button:
      "border border-transparent bg-[#354b9c] text-white hover:bg-[#2c3f85] focus-visible:outline-[#354b9c]",
  },
  aptitude: {
    topBar: "bg-[#1f8f8b]",
    iconColor: "text-slate-700",
    accuracyText: "text-[#1f8f8b]",
    progressBar: "bg-[#1f8f8b]",
    button:
      "border border-transparent bg-[#1f8f8b] text-white hover:bg-[#197875] focus-visible:outline-[#1f8f8b]",
  },
  manual: {
    topBar: "bg-[#e39344]",
    iconColor: "text-slate-700",
    accuracyText: "text-slate-600",
    progressBar: "bg-[#e39344]",
    button:
      "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 focus-visible:outline-slate-500",
  },
};

export default function SubjectCard({ subject, loading, failed, onOpen }) {
  const Icon = subject.icon;
  const accuracy = getAccuracy(subject);
  const showValue = (value) => (loading || failed ? "—" : formatNumber(value));
  const theme = THEME_BY_ID[subject.id] || THEME_BY_ID.reasoning;
  const isManual = subject.id === "manual";

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-900/5 transition-all duration-300 hover:-translate-y-1 hover:shadow-md hover:shadow-slate-900/10 motion-reduce:transform-none">
      {/* Colored top accent bar */}
      <div className={`h-1.5 w-full ${theme.topBar}`} aria-hidden="true" />

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        {/* Top row: icon + card number */}
        <div className="flex items-center justify-between">
          <span
            className={`flex size-9 items-center justify-center ${theme.iconColor}`}
          >
            <Icon size={26} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="text-xs font-bold tracking-wider text-slate-700">
            {subject.number} / 03
          </span>
        </div>

        {/* Label, title, description */}
        <div className="mt-5">
          <p className="text-[10px] font-bold tracking-[0.16em] text-slate-500">
            {subject.label}
          </p>
          <h3 className="mt-1.5 text-xl font-extrabold tracking-tight text-slate-900">
            {subject.name}
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {subject.description}
          </p>
        </div>

        {/* Topic pills (shown on Manual Practice card to match UI) */}
        {isManual && subject.topics?.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {subject.topics.map((topic) => (
              <span
                key={topic}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700"
              >
                {topic}
              </span>
            ))}
          </div>
        )}

        {/* Stats row */}
        <div className="mt-auto pt-5">
          <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 pt-4 text-center">
            <div className="px-1">
              <p className="text-[11px] font-medium text-slate-500">
                {isManual ? "Practice mode" : "Chapters"}
              </p>
              <p className="mt-1 text-base font-extrabold tabular-nums text-slate-900">
                {isManual ? "Custom" : formatNumber(subject.chapters)}
              </p>
            </div>
            <div className="px-1">
              <p className="text-[11px] font-medium text-slate-500">
                {isManual ? "Sessions" : "Total topics"}
              </p>
              <p className="mt-1 text-base font-extrabold tabular-nums text-slate-900">
                {isManual
                  ? showValue(subject.sessions)
                  : formatNumber(subject.topicCount)}
              </p>
            </div>
            <div className="px-1">
              <p className="text-[11px] font-medium text-slate-500">
                Questions
              </p>
              <p className="mt-1 text-base font-extrabold tabular-nums text-slate-900">
                {showValue(subject.attempted)}
              </p>
            </div>
          </div>

          {/* Accuracy bar */}
          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-600">
                Answer accuracy
              </span>
              <span className={`font-bold ${theme.accuracyText}`}>
                {loading || failed
                  ? "—"
                  : accuracy === null
                    ? "Not graded"
                    : `${accuracy}%`}
              </span>
            </div>
            {accuracy !== null && !loading && !failed ? (
              <div
                className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-valuenow={accuracy}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${subject.name} accuracy`}
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 motion-reduce:transition-none ${theme.progressBar}`}
                  style={{ width: `${accuracy}%` }}
                />
              </div>
            ) : (
              <div className="h-2 w-full" aria-hidden="true" />
            )}
          </div>

          {/* CTA button */}
          <button
            type="button"
            onClick={() => onOpen(subject.id)}
            className={`mt-5 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none ${theme.button}`}
          >
            <span>
              {isManual ? "Create a practice set" : "Start practicing"}
            </span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}