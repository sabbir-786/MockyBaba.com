import React from "react";
import reasonIcon from "../assets/reason.png";
import aptitudeIcon from "../assets/apptitude.png";
import manualIcon from "../assets/manual.png";

const formatNumber = (value) => new Intl.NumberFormat("en-IN").format(value ?? 0);

const getAccuracy = ({ correct, graded }) =>
  graded > 0 ? Math.round((correct / graded) * 100) : null;

const toTitleCase = (str = "") =>
  str
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());

const ICON_BY_ID = {
  reasoning: reasonIcon,
  aptitude: aptitudeIcon,
  manual: manualIcon,
};

const THEME_BY_ID = {
  reasoning: {
    border: "border-emerald-200/80 hover:border-emerald-300",
    divider: "border-emerald-100/80",
    iconFallback: "text-emerald-700",
    number: "text-emerald-700",
    track: "bg-emerald-100",
    bar: "bg-emerald-600",
    focus: "focus-visible:outline-emerald-600",
  },
  aptitude: {
    border: "border-amber-200/80 hover:border-amber-300",
    divider: "border-amber-100/80",
    iconFallback: "text-amber-700",
    number: "text-amber-700",
    track: "bg-amber-100",
    bar: "bg-amber-500",
    focus: "focus-visible:outline-amber-600",
  },
  manual: {
    border: "border-indigo-200/80 hover:border-indigo-300",
    divider: "border-indigo-100/80",
    iconFallback: "text-indigo-700",
    number: "text-indigo-700",
    track: "bg-indigo-100",
    bar: "bg-indigo-600",
    focus: "focus-visible:outline-indigo-600",
  },
};

export default function SubjectCard({ subject, loading, failed, onOpen }) {
  const Icon = subject.icon;
  const iconSrc = ICON_BY_ID[subject.id];
  const accuracy = getAccuracy(subject);
  const showValue = (value) => (loading || failed ? "—" : formatNumber(value));
  const theme = THEME_BY_ID[subject.id] || THEME_BY_ID.reasoning;
  const isManual = subject.id === "manual";
  const progress = loading || failed ? 0 : accuracy ?? 0;

  const open = () => onOpen(subject.id);

  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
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
      className={`group flex h-full cursor-pointer flex-col rounded-2xl border bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transform-none ${theme.border} ${theme.focus}`}
    >
      {/* Top row: direct transparent PNG icon + card index */}
      <div className="flex items-start justify-between gap-3">
        {iconSrc ? (
          <img
            src={iconSrc}
            alt=""
            aria-hidden="true"
            className="size-14 shrink-0 object-contain transition-transform duration-200 group-hover:scale-105 motion-reduce:transform-none"
          />
        ) : (
          Icon && (
            <Icon
              size={36}
              strokeWidth={1.8}
              aria-hidden="true"
              className={`shrink-0 ${theme.iconFallback}`}
            />
          )
        )}
        <span
          className={`pt-1 text-xs font-semibold tracking-wider tabular-nums ${theme.number}`}
        >
          {subject.number} / 03
        </span>
      </div>

      {/* Title + subtitle */}
      <div className="mt-4">
        <h3 className="text-lg font-bold tracking-tight text-slate-900">
          {subject.name}
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          {toTitleCase(subject.label)}
        </p>
      </div>

      {/* Divider + 2-column stats */}
      <div className={`mt-5 border-t pt-4 ${theme.divider}`}>
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-2xl font-bold leading-none tabular-nums text-slate-900">
              {isManual ? "Custom" : formatNumber(subject.chapters)}
            </p>
            <p className="mt-2 text-xs font-medium text-slate-500">
              {isManual ? "Practice Mode" : "Chapters"}
            </p>
          </div>

          <div className="text-right">
            <p className="text-2xl font-bold leading-none tabular-nums text-slate-900">
              {isManual
                ? showValue(subject.sessions)
                : formatNumber(subject.topicCount)}
            </p>
            <p className="mt-2 text-xs font-medium text-slate-500">
              {isManual ? "Sessions" : "Topics"}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom progress bar */}
      <div
        className={`mt-4 h-1.5 w-full overflow-hidden rounded-full ${theme.track}`}
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${subject.name} accuracy: ${accuracy === null ? "Not graded" : `${accuracy}%`}`}
        title={
          loading || failed
            ? "Loading accuracy"
            : accuracy === null
              ? "Not graded yet"
              : `Answer accuracy: ${accuracy}%`
        }
      >
        <div
          className={`h-full rounded-full transition-all duration-500 motion-reduce:transition-none ${theme.bar}`}
          style={{ width: `${progress}%` }}
        />
      </div>
    </article>
  );
}