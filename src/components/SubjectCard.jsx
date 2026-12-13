import React from "react";

const formatNumber = (value) => new Intl.NumberFormat("en-IN").format(value);

const getAccuracy = ({ correct, graded }) =>
  graded > 0 ? Math.round((correct / graded) * 100) : null;

const THEME_BY_ID = {
  reasoning: {
    topBar: "bg-[#354b9c]",
    accuracyText: "text-[#354b9c]",
    progressBar: "bg-[#354b9c]",
  },
  aptitude: {
    topBar: "bg-[#1f8f8b]",
    accuracyText: "text-[#1f8f8b]",
    progressBar: "bg-[#1f8f8b]",
  },
  manual: {
    topBar: "bg-[#e39344]",
    accuracyText: "text-slate-600",
    progressBar: "bg-[#e39344]",
  },
};

export default function SubjectCard({ subject, loading, failed, onOpen }) {
  const accuracy = getAccuracy(subject);
  const showValue = (value) => (loading || failed ? "—" : formatNumber(value));
  const theme = THEME_BY_ID[subject.id] || THEME_BY_ID.reasoning;
  const isManual = subject.id === "manual";

  const open = () => onOpen(subject.id);

  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault(); // stops Space from scrolling the page
      if (!e.repeat) open();
    }
  };

  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={`${isManual ? "Create a practice set" : "Start practicing"}: ${subject.name}`}
      onClick={open}
      onKeyDown={handleKeyDown}
      className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-900/5 transition-all duration-300 hover:-translate-y-1 hover:border-slate-400 hover:shadow-md hover:shadow-slate-900/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600 motion-reduce:transform-none"
    >
      {/* Colored top accent bar */}
      <div className={`h-1 w-full ${theme.topBar}`} aria-hidden="true" />

      <div className="flex flex-1 flex-col p-4">
        {/* Label + card number, then title */}
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-bold tracking-[0.16em] text-slate-500">
            {subject.label}
          </p>
          <span className="text-[11px] font-bold tracking-wider text-slate-500">
            {subject.number} / 03
          </span>
        </div>
        <h3 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">
          {subject.name}
        </h3>

        {/* Topic pills (shown on Manual Practice card to match UI) */}
        {isManual && subject.topics?.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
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
        <div className="mt-auto pt-3">
          <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 pt-3 text-center">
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
          <div className="mt-3">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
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
                className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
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
              <div className="h-1.5 w-full" aria-hidden="true" />
            )}
          </div>
        </div>
      </div>
    </article>
  );
}