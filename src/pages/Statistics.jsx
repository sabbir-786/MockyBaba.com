import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  FileText,
  Hash,
  ListChecks,
  Loader2,
  RotateCcw,
  Target,
  Timer,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getUserExamHistory } from "../services/examService";
import useScrollRestore from "../hooks/useScrollRestore";

/* ------------------------------------------------------------------ */
/* Tunable thresholds                                                  */
/* ------------------------------------------------------------------ */
const WEAK_BELOW = 60; // accuracy % under this = weak
const STRONG_FROM = 80; // accuracy % from this = strong
const MIN_ATTEMPTED = 5; // needs this many attempted Qs before it is judged
const SLOW_SEC_PER_Q = 75; // sec/question above this = slow
const TREND_POINTS = 10; // attempts shown in the trend chart

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";

// Keeps the last loaded history so coming Back shows content instantly
// (no spinner, so the saved scroll position can be restored at once).
let historyCache = { uid: null, data: null };

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const toMillis = (ts) => {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  const parsed = Date.parse(ts);
  return Number.isNaN(parsed) ? 0 : parsed;
};

const pretty = (s) =>
  String(s || "Unknown")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

const getRawBook = (attempt) =>
  attempt?.bookName ||
  attempt?.bookTitle ||
  attempt?.book ||
  attempt?.sourceName ||
  attempt?.pdfName ||
  "";

const getRawSet = (attempt) =>
  attempt?.setName ||
  attempt?.setTitle ||
  attempt?.setLabel ||
  (attempt?.setNumber != null ? `Set ${attempt.setNumber}` : "") ||
  attempt?.setId ||
  "";

const getBookLabel = (attempt) => {
  const raw = getRawBook(attempt);
  return raw ? pretty(raw) : null;
};

const getSetLabel = (attempt) => {
  const raw = getRawSet(attempt);
  return raw ? pretty(raw) : null;
};

const fmtDuration = (sec) => {
  const s = Math.round(sec || 0);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
};

const fmtDate = (ms) =>
  ms
    ? new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
    : "Just now";

const fmtDateTime = (ms) =>
  ms
    ? new Date(ms).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : "Just now";

const dayKey = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** Numeric score of one attempt. Falls back to correct answers if score is not a number. */
const scoreOf = (a) => {
  const n = Number(a?.score);
  if (a?.score != null && a?.score !== "" && Number.isFinite(n)) return n;
  return a?.correctAnswers || 0;
};

// Old records without an attempted count fall back to right + wrong
const attemptedOf = (a) =>
  Number(a?.attemptedQuestions) ||
  (Number(a?.correctAnswers) || 0) + (Number(a?.wrongAnswers) || 0);

// Accuracy = (Correct Answers ÷ Total Attempted Questions) × 100
const calcAccuracy = (correct, attempted) =>
  attempted > 0 ? Math.round((correct / attempted) * 100) : null;

const trim1 = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Combine many attempts into one set of totals. */
const aggregate = (list) => {
  const t = {
    attempts: list.length,
    attempted: 0,
    correct: 0,
    wrong: 0,
    ungraded: 0,
    seconds: 0,
    marks: 0,
    totalQ: 0,
  };
  list.forEach((a) => {
    t.attempted += attemptedOf(a);
    t.correct += a.correctAnswers || 0;
    t.wrong += a.wrongAnswers || 0;
    t.ungraded += a.ungradedQuestions || 0;
    t.seconds += a.timeTakenSeconds || 0;
    t.marks += scoreOf(a);
    t.totalQ += a.totalQuestions || 0;
  });
  t.accuracy = calcAccuracy(t.correct, t.attempted);
  t.secPerQ = t.attempted > 0 ? Math.round(t.seconds / t.attempted) : null;
  return t;
};

const statusOf = (accuracy, attempted) => {
  if (accuracy == null || attempted < MIN_ATTEMPTED)
    return { label: "Not enough data", tone: "slate" };
  if (accuracy < WEAK_BELOW) return { label: "Weak", tone: "rose" };
  if (accuracy >= STRONG_FROM) return { label: "Strong", tone: "emerald" };
  return { label: "Average", tone: "amber" };
};

const byAccuracyAsc = (a, b) => (a.accuracy ?? 101) - (b.accuracy ?? 101);
const byLatestFirst = (a, b) => toMillis(b.submittedAt) - toMillis(a.submittedAt);

const TONES = {
  emerald: {
    bar: "bg-emerald-500",
    chip: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  amber: {
    bar: "bg-amber-500",
    chip: "border-amber-200 bg-amber-50 text-amber-800",
  },
  rose: {
    bar: "bg-rose-500",
    chip: "border-rose-200 bg-rose-50 text-rose-800",
  },
  slate: {
    bar: "bg-slate-300",
    chip: "border-slate-200 bg-slate-50 text-slate-600",
  },
};

/** Subject > Chapter tree. Each chapter holds its topics and every saved test (latest first). */
function buildTree(list) {
  const subjects = new Map();

  list.forEach((a) => {
    const sId = a.subjectId || "unknown";
    if (!subjects.has(sId)) {
      subjects.set(sId, { id: sId, name: pretty(sId), list: [], chapters: new Map() });
    }
    const s = subjects.get(sId);
    s.list.push(a);

    const cKey = a.chapterId || a.chapterName || "other";
    if (!s.chapters.has(cKey)) {
      s.chapters.set(cKey, {
        id: cKey,
        name: a.chapterName || (a.chapterId ? pretty(a.chapterId) : "Other"),
        list: [],
        topics: new Map(),
      });
    }
    const c = s.chapters.get(cKey);
    c.list.push(a);

    const tKey = a.topicId || a.topicName || "general";
    if (!c.topics.has(tKey)) {
      c.topics.set(tKey, {
        key: `${cKey}/${tKey}`,
        name: a.topicName || (a.topicId ? pretty(a.topicId) : "General practice"),
        list: [],
      });
    }
    c.topics.get(tKey).list.push(a);
  });

  return [...subjects.values()]
    .map((s) => {
      const chapters = [...s.chapters.values()]
        .map((c) => {
          const topics = [...c.topics.values()]
            .map((t) => ({ ...t, ...aggregate(t.list) }))
            .sort(byAccuracyAsc);
          const tests = [...c.list].sort(byLatestFirst);
          return { ...c, ...aggregate(c.list), topics, tests };
        })
        .sort(byAccuracyAsc);
      return { id: s.id, name: s.name, list: s.list, ...aggregate(s.list), chapters };
    })
    .sort(byAccuracyAsc);
}

/* ------------------------------------------------------------------ */
/* Small UI pieces                                                     */
/* ------------------------------------------------------------------ */
function Card({ title, subtitle, children }) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
      <div>
        <h2 className="text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function StatTile({ icon: Icon, label, value, hint }) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
      <div className="flex items-center gap-2 text-slate-500">
        <Icon size={15} aria-hidden="true" />
        <span className="text-xs font-semibold">{label}</span>
      </div>
      <p className="mt-2 text-2xl font-extrabold tabular-nums tracking-tight text-slate-900">
        {value}
      </p>
      {hint && <p className="mt-0.5 truncate text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function MiniStat({ label, value, valueClass = "text-slate-800" }) {
  return (
    <div className="min-w-0 rounded-xl bg-slate-50 px-2 py-2 text-center">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className={`mt-0.5 truncate text-sm font-semibold tabular-nums ${valueClass}`}>
        {value}
      </p>
    </div>
  );
}

function Chips({ options, value, onChange, label }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors ${focusRing} ${
              active
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function AccuracyBar({ accuracy, tone }) {
  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
      role="progressbar"
      aria-valuenow={accuracy ?? 0}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 motion-reduce:transition-none ${TONES[tone].bar}`}
        style={{ width: `${accuracy ?? 0}%` }}
      />
    </div>
  );
}

/** One-line numbers shown under subject / chapter / topic rows. */
function ScoreLine({ agg }) {
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500">
      <span>
        Score:{" "}
        <strong className="font-semibold text-slate-700">
          {trim1(agg.marks)}/{agg.totalQ}
        </strong>
      </span>
      <span>
        <strong className="font-semibold text-emerald-700">{agg.correct}</strong> right
      </span>
      <span>
        <strong className="font-semibold text-rose-700">{agg.wrong}</strong> wrong
      </span>
      <span>{agg.attempted} attempted</span>
      {agg.secPerQ != null && <span>{agg.secPerQ}s per Q</span>}
    </p>
  );
}

/** A card that opens the next level (subject -> chapters, chapter -> tests). */
function DrillCard({ name, agg, count, countLabel, onOpen }) {
  const st = statusOf(agg.accuracy, agg.attempted);
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group flex w-full min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition-colors hover:border-emerald-300 hover:bg-emerald-50/30 motion-reduce:transition-none ${focusRing}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold text-slate-900 sm:text-base">{name}</p>
          <span
            className={`mt-1.5 inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TONES[st.tone].chip}`}
          >
            {st.label}
          </span>
        </div>
        <span className="shrink-0 text-xl font-extrabold tabular-nums text-slate-900">
          {agg.accuracy == null ? "--" : `${agg.accuracy}%`}
        </span>
      </div>

      <div className="mt-3">
        <AccuracyBar accuracy={agg.accuracy} tone={st.tone} />
      </div>
      <ScoreLine agg={agg} />

      <span className="mt-3 inline-flex items-center gap-1 border-t border-slate-100 pt-3 text-xs font-bold text-emerald-700">
        {count} {countLabel}
        <ChevronRight
          size={14}
          aria-hidden="true"
          className="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </span>
    </button>
  );
}

/** One saved test as a score card. Tap opens the same page as Score Cards > View. */
function TestCard({ attempt: a, onOpen, onReattempt }) {
  const attempted = attemptedOf(a);
  const accuracy = calcAccuracy(a.correctAnswers || 0, attempted);
  const st = statusOf(accuracy, MIN_ATTEMPTED);
  const bookLabel = getBookLabel(a);
  const setLabel = getSetLabel(a);
  const ms = toMillis(a.submittedAt || a.startedAt);

  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
      <button
        type="button"
        onClick={() => onOpen(a)}
        title="Open score details"
        className={`block w-full rounded-lg text-left ${focusRing}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-slate-900">
              {a.topicName || (a.topicId ? pretty(a.topicId) : "Practice set")}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">{fmtDateTime(ms)}</p>
          </div>
          <span
            className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold tabular-nums ${
              accuracy != null ? TONES[st.tone].chip : TONES.slate.chip
            }`}
          >
            {accuracy == null ? "--" : `${accuracy}%`}
          </span>
        </div>

        <div className="mt-3">
          <AccuracyBar accuracy={accuracy} tone={st.tone} />
        </div>

        {(bookLabel || setLabel) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {bookLabel && (
              <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-800">
                <BookOpen size={11} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{bookLabel}</span>
              </span>
            )}
            {setLabel && (
              <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800">
                <Hash size={11} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{setLabel}</span>
              </span>
            )}
          </div>
        )}

        <div className="mt-3 grid grid-cols-4 gap-2">
          <MiniStat
            label="Score"
            value={`${trim1(scoreOf(a))}/${a.totalQuestions || 0}`}
          />
          <MiniStat label="Right" value={a.correctAnswers || 0} valueClass="text-emerald-700" />
          <MiniStat label="Wrong" value={a.wrongAnswers || 0} valueClass="text-rose-700" />
          <MiniStat label="Time" value={fmtDuration(a.timeTakenSeconds)} />
        </div>

        <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
          View details
          <ChevronRight size={14} aria-hidden="true" />
        </span>
      </button>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <p className="text-xs text-slate-500">
          {a.startQuestion != null && a.endQuestion != null
            ? `Q${a.startQuestion}–${a.endQuestion}`
            : `${a.totalQuestions || 0} questions`}
          {a.overtimeSeconds > 0 && <span className="ml-2 text-amber-700">Overtime</span>}
        </p>
        <button
          type="button"
          onClick={() => onReattempt(a)}
          title="Reattempt (replaces this saved score)"
          className={`inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 transition-colors hover:border-amber-300 hover:bg-amber-100 ${focusRing}`}
        >
          <RotateCcw size={13} aria-hidden="true" />
          Reattempt
        </button>
      </div>
    </div>
  );
}

/** Book + Set wise breakdown for a list of attempts (latest first), with Reattempt. */
function BookSetList({ list, onReattempt }) {
  const rows = useMemo(() => {
    const map = new Map();
    list.forEach((a) => {
      const book = getBookLabel(a) || "No book";
      const set = getSetLabel(a) || "No set";
      const key = `${book}||${set}`;
      const ts = toMillis(a.submittedAt);
      if (!map.has(key)) {
        map.set(key, { key, book, set, list: [], last: ts, latestAttempt: a });
      }
      const r = map.get(key);
      r.list.push(a);
      if (ts >= r.last) {
        r.last = ts;
        r.latestAttempt = a;
      }
    });
    return [...map.values()]
      .map((r) => ({ ...r, ...aggregate(r.list) }))
      .sort((a, b) => b.last - a.last);
  }, [list]);

  if (rows.length === 0) return null;

  return (
    <ul className="mt-2.5 divide-y divide-slate-100 rounded-lg border border-slate-200/80 bg-slate-50/60">
      {rows.map((r) => {
        const st = statusOf(r.accuracy, MIN_ATTEMPTED);
        return (
          <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                {r.book}
              </span>
              <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                {r.set}
              </span>
              {r.attempts > 1 && (
                <span className="text-[10px] font-medium text-slate-500">{r.attempts}x</span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2 text-xs">
              <span className="text-slate-500">
                Score:{" "}
                <strong className="font-semibold text-slate-700">
                  {trim1(r.marks)}/{r.totalQ}
                </strong>
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                  r.accuracy != null ? TONES[st.tone].chip : TONES.slate.chip
                }`}
              >
                {r.accuracy == null ? "--" : `${r.accuracy}%`}
              </span>
              {onReattempt && r.latestAttempt && (
                <button
                  type="button"
                  onClick={() => onReattempt(r.latestAttempt)}
                  title="Reattempt this set (replaces last exam)"
                  className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 transition-colors hover:border-amber-300 hover:bg-amber-100"
                >
                  <RotateCcw size={11} aria-hidden="true" />
                  <span>Reattempt</span>
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Weak topics with a diagnosis (concept gap vs careless) and per-set reattempt. */
function WeakTopics({ topics, onReattempt, gridClass = "" }) {
  if (topics.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm font-medium text-emerald-700">
        <CheckCircle2 size={16} aria-hidden="true" />
        No weak topic found yet. Keep practising to get more data.
      </p>
    );
  }
  return (
    <ul className={`grid gap-3 ${gridClass}`}>
      {topics.map((t) => {
        const slow = t.secPerQ != null && t.secPerQ > SLOW_SEC_PER_Q;
        return (
          <li
            key={t.key}
            className="min-w-0 rounded-xl border border-rose-200/80 bg-rose-50/30 p-3.5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{t.name}</p>
                {t.chapter && <p className="truncate text-xs text-slate-500">{t.chapter}</p>}
              </div>
              <span className="shrink-0 text-lg font-extrabold tabular-nums text-rose-700">
                {t.accuracy}%
              </span>
            </div>
            <div className="mt-2.5">
              <AccuracyBar accuracy={t.accuracy} tone="rose" />
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
              <span>
                {t.correct}/{t.attempted} correct
              </span>
              <span>{t.secPerQ}s per Q</span>
              <span>{t.attempts} sets</span>
              <span
                className={`rounded-full border px-2 py-0.5 font-semibold ${
                  slow ? TONES.amber.chip : TONES.rose.chip
                }`}
              >
                {slow ? "Slow and inaccurate: concept gap" : "Fast but wrong: careless or trap"}
              </span>
            </div>
            <BookSetList list={t.list} onReattempt={onReattempt} />
          </li>
        );
      })}
    </ul>
  );
}

/** Topic wise score list used on the chapter level. */
function TopicBars({ topics }) {
  return (
    <ul className="space-y-3">
      {topics.map((t) => {
        const st = statusOf(t.accuracy, t.attempted);
        return (
          <li key={t.key} className="min-w-0">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <p className="truncate text-[13px] font-bold">{t.name}</p>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${TONES[st.tone].chip}`}
                >
                  {st.label}
                </span>
              </div>
              <span className="shrink-0 text-sm font-extrabold tabular-nums">
                {t.accuracy == null ? "--" : `${t.accuracy}%`}
              </span>
            </div>
            <div className="mt-1.5">
              <AccuracyBar accuracy={t.accuracy} tone={st.tone} />
            </div>
            <ScoreLine agg={t} />
          </li>
        );
      })}
    </ul>
  );
}

/** Accuracy per attempt, oldest -> newest. Plain SVG, no chart library. */
function TrendChart({ attempts }) {
  const W = 320;
  const H = 130;
  const padX = 22;
  const padTop = 10;
  const padBottom = 22;
  const innerW = W - padX * 2;
  const innerH = H - padTop - padBottom;

  const x = (i) =>
    attempts.length === 1 ? W / 2 : padX + (i / (attempts.length - 1)) * innerW;
  const y = (v) => padTop + (1 - v / 100) * innerH;

  const points = attempts.map((a, i) => {
    const v = calcAccuracy(a.correctAnswers || 0, attemptedOf(a)) ?? 0;
    return { cx: x(i), cy: y(v), v, d: fmtDate(toMillis(a.submittedAt)) };
  });

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label={`Accuracy over last ${attempts.length} attempts: ${points
        .map((p) => `${p.v}%`)
        .join(", ")}`}
    >
      {[0, 50, 100].map((g) => (
        <g key={g}>
          <line
            x1={padX}
            x2={W - padX}
            y1={y(g)}
            y2={y(g)}
            stroke="#e2e8f0"
            strokeDasharray={g === 50 ? "3 3" : undefined}
          />
          <text x={2} y={y(g) + 3} fontSize="9" fill="#94a3b8">
            {g}
          </text>
        </g>
      ))}

      <line
        x1={padX}
        x2={W - padX}
        y1={y(WEAK_BELOW)}
        y2={y(WEAK_BELOW)}
        stroke="#fda4af"
        strokeDasharray="2 3"
      />

      {points.length > 1 && (
        <polyline
          fill="none"
          stroke="#10b981"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={points.map((p) => `${p.cx},${p.cy}`).join(" ")}
        />
      )}

      {points.map((p, i) => (
        <g key={i}>
          <circle cx={p.cx} cy={p.cy} r="4" fill="#fff" stroke="#10b981" strokeWidth="2" />
          {(points.length <= 6 || i === 0 || i === points.length - 1) && (
            <text x={p.cx} y={H - 6} fontSize="8.5" textAnchor="middle" fill="#64748b">
              {p.d}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

/** Questions attempted per day for the last 7 days. */
function WeekBars({ attempts }) {
  const days = useMemo(() => {
    const out = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      out.push({
        key: dayKey(d.getTime()),
        label: d.toLocaleDateString("en-IN", { weekday: "short" }),
        count: 0,
      });
    }
    attempts.forEach((a) => {
      const ms = toMillis(a.submittedAt);
      if (!ms) return;
      const slot = out.find((d) => d.key === dayKey(ms));
      if (slot) slot.count += attemptedOf(a);
    });
    return out;
  }, [attempts]);

  const max = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((s, d) => s + d.count, 0);
  const activeDays = days.filter((d) => d.count > 0).length;

  return (
    <>
      <div className="flex h-28 items-end gap-2">
        {days.map((d) => (
          <div key={d.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[10px] font-semibold tabular-nums text-slate-500">
              {d.count || ""}
            </span>
            <div
              className={`w-full rounded-t-lg ${d.count ? "bg-emerald-500" : "bg-slate-100"}`}
              style={{ height: `${Math.max(4, (d.count / max) * 100)}%` }}
              title={`${d.label}: ${d.count} questions`}
            />
            <span className="text-[10px] font-medium text-slate-500">{d.label}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        <strong className="font-semibold text-slate-700">{total}</strong> questions in{" "}
        <strong className="font-semibold text-slate-700">{activeDays}/7</strong> days
      </p>
    </>
  );
}

function Breadcrumb({ items }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-1 flex flex-wrap items-center gap-1 text-xs">
      {items.map((item, i) => {
        const last = i === items.length - 1;
        return (
          <React.Fragment key={`${item.label}-${i}`}>
            {i > 0 && <ChevronRight size={12} className="text-slate-400" aria-hidden="true" />}
            {last ? (
              <span className="max-w-[14rem] truncate font-semibold text-slate-700" aria-current="page">
                {item.label}
              </span>
            ) : (
              <button
                type="button"
                onClick={item.onClick}
                className={`max-w-[14rem] truncate rounded font-semibold text-emerald-700 hover:text-emerald-900 ${focusRing}`}
              >
                {item.label}
              </button>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
/**
 * Page-in-page drill down, driven by the URL so Back always works:
 *   /statistics                              Subjects      (level 0)
 *   /statistics?subject=reasoning            Chapters      (level 1)
 *   /statistics?subject=reasoning&chapter=X  Score cards   (level 2)
 * Exam level (prelims / mains) rides along as &level=...
 * Every level is its own history entry, and useScrollRestore remembers the
 * scroll position of each one.
 */
export default function Statistics() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const { currentUser } = useAuth();
  const uid = currentUser?.uid;

  const cached = uid && historyCache.uid === uid ? historyCache.data : null;
  const [history, setHistory] = useState(cached || []);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState("");

  useScrollRestore(!loading);

  const level = params.get("level") || "all";
  const subjectId = params.get("subject");
  const chapterId = params.get("chapter");
  const view = chapterId && subjectId ? 2 : subjectId ? 1 : 0;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!uid) {
        setLoading(false);
        return;
      }
      try {
        const data = await getUserExamHistory(uid);
        const list = Array.isArray(data) ? data : [];
        historyCache = { uid, data: list };
        if (!cancelled) {
          setHistory(list);
          setError("");
        }
      } catch (err) {
        console.error("Failed to load statistics:", err);
        if (!cancelled && !historyCache.data)
          setError("Statistics load nahi hui. Internet ya Firestore rules check karo.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uid]);

  /* ----------------------------- navigation ----------------------------- */
  const buildUrl = (next = {}) => {
    const p = new URLSearchParams();
    const lv = next.level ?? level;
    if (lv !== "all") p.set("level", lv);
    if (next.subject) p.set("subject", next.subject);
    if (next.chapter) p.set("chapter", next.chapter);
    const s = p.toString();
    return s ? `/statistics?${s}` : "/statistics";
  };

  // Opening a deeper level pushes a history entry and marks it as an in-page drill
  const go = (next) => navigate(buildUrl(next), { state: { drill: true } });

  // In-page Back: pop history if we drilled in (keeps the exact scroll spot above),
  // otherwise (direct link / refresh in a new tab) jump to the parent level.
  const goUp = () => {
    if (location.state?.drill) navigate(-1);
    else
      navigate(chapterId ? buildUrl({ subject: subjectId }) : buildUrl({}), { replace: true });
  };

  const changeLevel = (lv) =>
    navigate(buildUrl({ level: lv, subject: subjectId, chapter: chapterId }), {
      replace: true,
      state: location.state,
    });

  // Same page and same data as Score Cards > View. Back returns here (navigate(-1)).
  const openTest = (attempt) =>
    navigate(`/statistics/${attempt.id}`, { state: { attempt, from: "/statistics" } });

  const handleReattempt = (attempt) => {
    navigate("/practice/setup", {
      state: {
        subjectId: attempt.subjectId || "reasoning",
        chapter: attempt.chapterId
          ? {
              id: attempt.chapterId,
              name: attempt.chapterName || pretty(attempt.chapterId),
              subjectId: attempt.subjectId || "reasoning",
            }
          : null,
        topic: attempt.topicId
          ? {
              id: attempt.topicId,
              name: attempt.topicName || pretty(attempt.topicId),
            }
          : null,
        examLevel: (attempt.examLevel || "prelims").toLowerCase(),
        reattempt: {
          attemptId: attempt.id,
          bookName: getRawBook(attempt),
          setName: getRawSet(attempt),
          startQuestion: attempt.startQuestion ?? 1,
          endQuestion: attempt.endQuestion ?? attempt.totalQuestions ?? 10,
          timeLimitMins: attempt.timeLimitMins ?? 0,
          timerMode: attempt.timerMode || "negative",
        },
      },
    });
  };

  /* ------------------------------- data -------------------------------- */
  const byLevel = useMemo(
    () =>
      history.filter(
        (a) => level === "all" || (a.examLevel || "prelims").toLowerCase() === level
      ),
    [history, level]
  );

  const tree = useMemo(() => buildTree(byLevel), [byLevel]);

  const subjectNode = subjectId ? tree.find((s) => s.id === subjectId) : null;
  const chapterNode =
    subjectNode && chapterId ? subjectNode.chapters.find((c) => c.id === chapterId) : null;

  const notFound = (view >= 1 && !subjectNode) || (view === 2 && !chapterNode);

  // Attempts in scope for the current level
  const scoped = useMemo(() => {
    if (view === 2) return chapterNode?.list || [];
    if (view === 1) return subjectNode?.list || [];
    return byLevel;
  }, [view, chapterNode, subjectNode, byLevel]);

  const overall = useMemo(() => aggregate(scoped), [scoped]);

  // Oldest -> newest, last N attempts with at least one attempted question
  const trend = useMemo(
    () =>
      [...scoped]
        .filter((a) => attemptedOf(a) > 0)
        .sort((a, b) => toMillis(a.submittedAt) - toMillis(b.submittedAt))
        .slice(-TREND_POINTS),
    [scoped]
  );

  const topicRows = useMemo(() => {
    const map = new Map();
    scoped.forEach((a) => {
      const key = a.topicId || a.topicName;
      if (!key) return;
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: a.topicName || pretty(a.topicId),
          chapter: a.chapterName || "",
          list: [],
        });
      }
      map.get(key).list.push(a);
    });
    return [...map.values()]
      .map((t) => {
        const agg = aggregate(t.list);
        return { ...t, ...agg, status: statusOf(agg.accuracy, agg.attempted) };
      })
      .filter((t) => t.attempted > 0);
  }, [scoped]);

  const weakTopics = useMemo(
    () =>
      topicRows
        .filter((t) => t.status.tone === "rose")
        .sort((a, b) => a.accuracy - b.accuracy),
    [topicRows]
  );

  const strongTopics = useMemo(
    () =>
      topicRows
        .filter((t) => t.status.tone === "emerald")
        .sort((a, b) => b.accuracy - a.accuracy)
        .slice(0, 3),
    [topicRows]
  );

  /* ------------------------------ header ------------------------------- */
  let title = "Statistics";
  let subtitle = "Pick a subject, then a chapter, then open any test.";
  const crumbs = [{ label: "Statistics", onClick: () => go({}) }];

  if (view >= 1 && subjectNode) {
    title = subjectNode.name;
    subtitle = `${subjectNode.chapters.length} ${
      subjectNode.chapters.length === 1 ? "chapter" : "chapters"
    }, ${subjectNode.list.length} saved ${subjectNode.list.length === 1 ? "test" : "tests"}`;
    crumbs.push({
      label: subjectNode.name,
      onClick: () => go({ subject: subjectNode.id }),
    });
  }
  if (view === 2 && chapterNode) {
    title = chapterNode.name;
    subtitle = `${subjectNode.name}, ${chapterNode.tests.length} saved ${
      chapterNode.tests.length === 1 ? "test" : "tests"
    }`;
    crumbs.push({ label: chapterNode.name });
  }

  /* ----------------------------- render ----------------------------- */
  return (
    <main className="flex w-full min-w-0 flex-1 flex-col gap-4 px-4 py-4 text-slate-700 sm:px-6 lg:gap-5 lg:px-8 lg:py-5 2xl:px-12">
      {/* Title bar */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {view > 0 && (
            <button
              type="button"
              onClick={goUp}
              aria-label={view === 2 ? "Back to chapters" : "Back to subjects"}
              className={`mt-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-emerald-200 hover:bg-emerald-50/60 hover:text-emerald-800 sm:px-3 sm:text-sm ${focusRing}`}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span className="hidden sm:inline">{view === 2 ? "Chapters" : "Subjects"}</span>
            </button>
          )}
          <div className="min-w-0">
            {view > 0 && !notFound && <Breadcrumb items={crumbs} />}
            <h1 className="truncate text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
              {notFound ? "Not found" : title}
            </h1>
            <p className="truncate text-xs text-slate-500">
              {notFound ? "This item has no saved tests for the selected exam level." : subtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate("/scorecards")}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 shadow-2xs transition-colors hover:border-emerald-300 hover:bg-emerald-100 ${focusRing}`}
        >
          <FileText size={15} aria-hidden="true" />
          <span>Score Cards</span>
        </button>
      </div>

      {loading && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 py-24 text-sm font-medium text-slate-500"
        >
          <Loader2 size={18} className="animate-spin" aria-hidden="true" />
          Loading your statistics...
        </div>
      )}

      {!loading && error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && history.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <BarChart3 size={28} className="mx-auto text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 text-base font-extrabold">No attempts yet</h2>
          <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">
            Finish one practice set and grade it. Your statistics appear here.
          </p>
          <button
            type="button"
            onClick={() => navigate("/practice/setup")}
            className={`mt-5 inline-flex items-center rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-emerald-700 ${focusRing}`}
          >
            Start practice
          </button>
        </div>
      )}

      {!loading && history.length > 0 && (
        <>
          {/* Exam level filter (kept in the URL, so it survives Back) */}
          <Chips
            label="Filter by exam level"
            options={[
              { value: "all", label: "All levels" },
              { value: "prelims", label: "Prelims" },
              { value: "mains", label: "Mains" },
            ]}
            value={level}
            onChange={changeLevel}
          />

          {byLevel.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              No attempts match this filter.
            </p>
          ) : notFound ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <p className="text-sm text-slate-500">
                Nothing saved here for this exam level. It may have been deleted.
              </p>
              <button
                type="button"
                onClick={goUp}
                className={`mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 ${focusRing}`}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                Go back
              </button>
            </div>
          ) : (
            <>
              {/* Summary tiles for whatever level we are on */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatTile
                  icon={Target}
                  label="Accuracy"
                  value={overall.accuracy == null ? "--" : `${overall.accuracy}%`}
                  hint={`${overall.correct} right of ${overall.attempted} attempted`}
                />
                <StatTile
                  icon={ListChecks}
                  label="Attempted"
                  value={overall.attempted}
                  hint={`${overall.attempts} sets`}
                />
                <StatTile
                  icon={Timer}
                  label="Time per Q"
                  value={overall.secPerQ == null ? "--" : `${overall.secPerQ}s`}
                  hint={`${fmtDuration(overall.seconds)} total`}
                />
                <StatTile
                  icon={AlertTriangle}
                  label="Ungraded"
                  value={overall.ungraded}
                  hint="Counted as attempted"
                />
              </div>

              <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-5">
                {/* ------------------------ LEFT: the level's main list ------------------------ */}
                <div className="min-w-0 space-y-4 lg:col-span-7 xl:col-span-8">
                  {view === 0 && (
                    <>
                      <Card
                        title="Subjects"
                        subtitle="Lowest accuracy first. Tap a subject to see its chapters."
                      >
                        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-3">
                          {tree.map((s) => (
                            <DrillCard
                              key={s.id}
                              name={s.name}
                              agg={s}
                              count={s.chapters.length}
                              countLabel={s.chapters.length === 1 ? "chapter" : "chapters"}
                              onOpen={() => go({ subject: s.id })}
                            />
                          ))}
                        </div>
                      </Card>

                      <Card
                        title="Weak topics"
                        subtitle={`Below ${WEAK_BELOW}% accuracy with ${MIN_ATTEMPTED}+ attempted questions. Revise these first.`}
                      >
                        <WeakTopics
                          topics={weakTopics}
                          onReattempt={handleReattempt}
                          gridClass="xl:grid-cols-2"
                        />
                      </Card>
                    </>
                  )}

                  {view === 1 && subjectNode && (
                    <Card
                      title="Chapters"
                      subtitle="Lowest accuracy first. Tap a chapter to see its saved tests."
                    >
                      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-3">
                        {subjectNode.chapters.map((c) => (
                          <DrillCard
                            key={c.id}
                            name={c.name}
                            agg={c}
                            count={c.tests.length}
                            countLabel={c.tests.length === 1 ? "test" : "tests"}
                            onOpen={() => go({ subject: subjectNode.id, chapter: c.id })}
                          />
                        ))}
                      </div>
                    </Card>
                  )}

                  {view === 2 && chapterNode && (
                    <Card
                      title="Score cards"
                      subtitle="Latest first. Tap a test to see its score details."
                    >
                      <div className="grid gap-3 md:grid-cols-2">
                        {chapterNode.tests.map((a) => (
                          <TestCard
                            key={a.id}
                            attempt={a}
                            onOpen={openTest}
                            onReattempt={handleReattempt}
                          />
                        ))}
                      </div>
                    </Card>
                  )}
                </div>

                {/* ------------------------ RIGHT: insights ------------------------ */}
                <div className="min-w-0 space-y-4 lg:col-span-5 xl:col-span-4">
                  {view === 1 && (
                    <Card
                      title="Weak topics"
                      subtitle={`In ${subjectNode?.name}, below ${WEAK_BELOW}% accuracy.`}
                    >
                      <WeakTopics topics={weakTopics} onReattempt={handleReattempt} />
                    </Card>
                  )}

                  {view === 2 && chapterNode && (
                    <Card title="Topic wise score" subtitle="Lowest accuracy first.">
                      <TopicBars topics={chapterNode.topics} />
                    </Card>
                  )}

                  <Card
                    title="Accuracy trend"
                    subtitle={`Last ${trend.length} attempted sets. Dotted red line = ${WEAK_BELOW}%.`}
                  >
                    {trend.length > 0 ? (
                      <TrendChart attempts={trend} />
                    ) : (
                      <p className="text-sm text-slate-500">
                        Attempt at least one set to see the trend.
                      </p>
                    )}
                  </Card>

                  {view === 0 && (
                    <Card title="Last 7 days" subtitle="Questions attempted per day.">
                      <WeekBars attempts={scoped} />
                    </Card>
                  )}

                  {view === 0 && strongTopics.length > 0 && (
                    <Card
                      title="Strong topics"
                      subtitle={`${STRONG_FROM}%+ accuracy. Revise once a week to keep them.`}
                    >
                      <ul className="divide-y divide-slate-100">
                        {strongTopics.map((t) => (
                          <li
                            key={t.key}
                            className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                          >
                            <p className="truncate text-sm font-semibold">{t.name}</p>
                            <span className="shrink-0 text-sm font-extrabold tabular-nums text-emerald-700">
                              {t.accuracy}%
                            </span>
                          </li>
                        ))}
                      </ul>
                    </Card>
                  )}
                </div>
              </div>
            </>
          )}
        </>
      )}
    </main>
  );
}