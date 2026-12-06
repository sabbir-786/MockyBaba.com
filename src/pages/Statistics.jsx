import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useNavigationType } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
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
import usePersistedState from "../hooks/usePersistedState";
import useScrollRestore from "../hooks/useScrollRestore";

/* ------------------------------------------------------------------ */
/* Tunable thresholds                                                  */
/* ------------------------------------------------------------------ */
const WEAK_BELOW = 60; // accuracy % under this = weak
const STRONG_FROM = 80; // accuracy % from this = strong
const MIN_ATTEMPTED = 5; // topic needs this many attempted Qs before it is judged
const SLOW_SEC_PER_Q = 75; // sec/question above this = slow
const TREND_POINTS = 10; // attempts shown in the trend chart

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";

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

/* ------------------------------------------------------------------ */
/* Small UI pieces                                                     */
/* ------------------------------------------------------------------ */
function Card({ title, subtitle, action, children }) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {action}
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
        className={`h-full rounded-full transition-all duration-300 ${TONES[tone].bar}`}
        style={{ width: `${accuracy ?? 0}%` }}
      />
    </div>
  );
}

/** One-line numbers shown under every subject / chapter row. */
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
      <span>{agg.attempts} sets</span>
      {agg.secPerQ != null && <span>{agg.secPerQ}s per Q</span>}
    </p>
  );
}

/** Expandable row used for subject and chapter levels. */
function GroupRow({ name, agg, expanded, onToggle, count, countLabel, size = "lg", children }) {
  const st = statusOf(agg.accuracy, agg.attempted);
  const isLg = size === "lg";
  return (
    <div
      className={
        isLg
          ? "rounded-xl border border-slate-200 bg-white p-3.5"
          : "rounded-lg border border-slate-200/80 bg-slate-50/60 p-3"
      }
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className={`flex w-full items-start justify-between gap-3 text-left ${focusRing}`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`truncate font-bold ${isLg ? "text-sm" : "text-[13px]"}`}>{name}</p>
            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TONES[st.tone].chip}`}
            >
              {st.label}
            </span>
          </div>
          <div className="mt-2">
            <AccuracyBar accuracy={agg.accuracy} tone={st.tone} />
          </div>
          <ScoreLine agg={agg} />
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className={`font-extrabold tabular-nums ${isLg ? "text-base" : "text-sm"}`}>
            {agg.accuracy == null ? "--" : `${agg.accuracy}%`}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
            {count} {countLabel}
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={`transition-transform motion-reduce:transition-none ${
                expanded ? "rotate-180" : ""
              }`}
            />
          </span>
        </div>
      </button>
      {expanded && <div className="mt-3 space-y-2.5">{children}</div>}
    </div>
  );
}

/** One saved test. Click opens the same page as Score Cards > View. */
function TestRow({ attempt: a, onOpen }) {
  const attempted = attemptedOf(a);
  const accuracy = calcAccuracy(a.correctAnswers || 0, attempted);
  const st = statusOf(accuracy, MIN_ATTEMPTED);
  const bookLabel = getBookLabel(a);
  const setLabel = getSetLabel(a);
  const ms = toMillis(a.submittedAt || a.startedAt);

  return (
    <button
      type="button"
      onClick={() => onOpen(a)}
      title="Open score details"
      className={`flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200/80 bg-white p-3 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50/40 motion-reduce:transition-none ${focusRing}`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="truncate text-[13px] font-bold text-slate-800">
            {a.topicName || (a.topicId ? pretty(a.topicId) : "Practice set")}
          </p>
          {bookLabel && (
            <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
              <BookOpen size={10} className="shrink-0" aria-hidden="true" />
              <span className="truncate">{bookLabel}</span>
            </span>
          )}
          {setLabel && (
            <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800">
              <Hash size={10} className="shrink-0" aria-hidden="true" />
              <span className="truncate">{setLabel}</span>
            </span>
          )}
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500">
          <span>{fmtDateTime(ms)}</span>
          <span>
            Score:{" "}
            <strong className="font-semibold text-slate-700">
              {trim1(scoreOf(a))}/{a.totalQuestions || 0}
            </strong>
          </span>
          <span>
            <strong className="font-semibold text-emerald-700">{a.correctAnswers || 0}</strong>{" "}
            right
          </span>
          <span>
            <strong className="font-semibold text-rose-700">{a.wrongAnswers || 0}</strong> wrong
          </span>
          {a.timeTakenSeconds > 0 && <span>{fmtDuration(a.timeTakenSeconds)}</span>}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
            accuracy != null ? TONES[st.tone].chip : TONES.slate.chip
          }`}
        >
          {accuracy == null ? "--" : `${accuracy}%`}
        </span>
        <ChevronRight size={16} className="text-slate-400" aria-hidden="true" />
      </div>
    </button>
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

      {/* Weak line */}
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

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
export default function Statistics() {
  const navigate = useNavigate();
  const navType = useNavigationType();
  const { currentUser } = useAuth();

  // Restore filters / open rows / scroll only when coming BACK to this page
  const restore = navType === "POP";
  const uid = currentUser?.uid || "anon";

  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [subject, setSubject] = usePersistedState(`stats:${uid}:subject`, "all", restore);
  const [level, setLevel] = usePersistedState(`stats:${uid}:level`, "all", restore);
  const [openRows, setOpenRows] = usePersistedState(`stats:${uid}:open`, [], restore);

  useScrollRestore(`stats:${uid}:scroll`, !loading, restore);

  const openSet = useMemo(() => new Set(openRows), [openRows]);

  const toggleRow = (key) =>
    setOpenRows((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!currentUser?.uid) {
        setLoading(false);
        return;
      }
      try {
        const data = await getUserExamHistory(currentUser.uid);
        if (!cancelled) setHistory(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Failed to load statistics:", err);
        if (!cancelled)
          setError("Statistics load nahi hui. Internet ya Firestore rules check karo.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid]);

  // Same page and same data as Score Cards > View. `from` drives the Back button.
  const handleOpenTest = (attempt) =>
    navigate(`/statistics/${attempt.id}`, {
      state: { attempt, from: "/statistics" },
    });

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

  const subjectOptions = useMemo(() => {
    const ids = [...new Set(history.map((a) => a.subjectId).filter(Boolean))];
    return [
      { value: "all", label: "All subjects" },
      ...ids.map((id) => ({ value: id, label: pretty(id) })),
    ];
  }, [history]);

  const filtered = useMemo(
    () =>
      history.filter(
        (a) =>
          (subject === "all" || a.subjectId === subject) &&
          (level === "all" || (a.examLevel || "prelims").toLowerCase() === level)
      ),
    [history, subject, level]
  );

  const overall = useMemo(() => aggregate(filtered), [filtered]);

  // Oldest -> newest, last N attempts with at least one attempted question
  const trend = useMemo(
    () =>
      [...filtered]
        .filter((a) => attemptedOf(a) > 0)
        .sort((a, b) => toMillis(a.submittedAt) - toMillis(b.submittedAt))
        .slice(-TREND_POINTS),
    [filtered]
  );

  /**
   * Subject -> Chapter tree. Each chapter carries:
   *  - its own aggregate (score, accuracy, speed)
   *  - topics: compact per-topic accuracy
   *  - tests: every saved test of that chapter, latest first
   */
  const subjectTree = useMemo(() => {
    const subjects = new Map();

    filtered.forEach((a) => {
      const sId = a.subjectId || "unknown";
      if (!subjects.has(sId)) {
        subjects.set(sId, { id: sId, name: pretty(sId), list: [], chapters: new Map() });
      }
      const s = subjects.get(sId);
      s.list.push(a);

      const cKey = a.chapterId || a.chapterName || "other";
      if (!s.chapters.has(cKey)) {
        s.chapters.set(cKey, {
          key: `${sId}/${cKey}`,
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
          key: `${c.key}/${tKey}`,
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
        return { id: s.id, name: s.name, ...aggregate(s.list), chapters };
      })
      .sort(byAccuracyAsc);
  }, [filtered]);

  const topicRows = useMemo(() => {
    const map = new Map();
    filtered.forEach((a) => {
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
  }, [filtered]);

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

  const expandAll = () => {
    const all = [];
    subjectTree.forEach((s) => {
      all.push(s.id);
      s.chapters.forEach((c) => all.push(c.key));
    });
    setOpenRows(all);
  };

  const collapseAll = () => setOpenRows([]);

  /* ----------------------------- render ----------------------------- */
  return (
    <main className="flex w-full min-w-0 flex-1 flex-col gap-4 px-4 py-4 text-slate-700 sm:px-6 lg:gap-5 lg:px-8 lg:py-5 2xl:px-12">
      {/* Page Title Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
            Statistics
          </h1>
          <p className="truncate text-xs text-slate-500">Accuracy, speed and weak topics</p>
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
          {/* Filters: one row on laptop */}
          <div className="flex flex-wrap items-center gap-x-8 gap-y-2.5">
            <Chips
              label="Filter by subject"
              options={subjectOptions}
              value={subject}
              onChange={setSubject}
            />
            <Chips
              label="Filter by exam level"
              options={[
                { value: "all", label: "All levels" },
                { value: "prelims", label: "Prelims" },
                { value: "mains", label: "Mains" },
              ]}
              value={level}
              onChange={setLevel}
            />
          </div>

          {filtered.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              No attempts match this filter.
            </p>
          ) : (
            <>
              {/* Summary tiles */}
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

              {/* Two columns on laptop: lists left, charts right. Stacks below lg. */}
              <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-5">
                {/* LEFT: weak topics + subject/chapter/test tree */}
                <div className="min-w-0 space-y-4 lg:col-span-7 xl:col-span-8">
                  <Card
                    title="Weak topics"
                    subtitle={`Below ${WEAK_BELOW}% accuracy with ${MIN_ATTEMPTED}+ attempted questions. Revise these first.`}
                  >
                    {weakTopics.length === 0 ? (
                      <p className="flex items-center gap-2 text-sm font-medium text-emerald-700">
                        <CheckCircle2 size={16} aria-hidden="true" />
                        No weak topic found yet. Keep practising to get more data.
                      </p>
                    ) : (
                      <ul className="grid gap-3 xl:grid-cols-2">
                        {weakTopics.map((t) => {
                          const slow = t.secPerQ != null && t.secPerQ > SLOW_SEC_PER_Q;
                          return (
                            <li
                              key={t.key}
                              className="min-w-0 rounded-xl border border-rose-200/80 bg-rose-50/30 p-3.5"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-bold">{t.name}</p>
                                  {t.chapter && (
                                    <p className="truncate text-xs text-slate-500">{t.chapter}</p>
                                  )}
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
                                  {slow
                                    ? "Slow and inaccurate: concept gap"
                                    : "Fast but wrong: careless or trap"}
                                </span>
                              </div>
                              <BookSetList list={t.list} onReattempt={handleReattempt} />
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </Card>

                  <Card
                    title="Subject, chapter and test wise score"
                    subtitle="Lowest accuracy first. Open a subject, then a chapter, then tap any test to see its score details."
                    action={
                      <div className="flex shrink-0 items-center gap-3 text-xs font-bold text-emerald-700">
                        <button type="button" onClick={expandAll} className="hover:text-emerald-800">
                          Expand all
                        </button>
                        <button
                          type="button"
                          onClick={collapseAll}
                          className="hover:text-emerald-800"
                        >
                          Collapse
                        </button>
                      </div>
                    }
                  >
                    <div className="space-y-3">
                      {subjectTree.map((s) => (
                        <GroupRow
                          key={s.id}
                          name={s.name}
                          agg={s}
                          count={s.chapters.length}
                          countLabel={s.chapters.length === 1 ? "chapter" : "chapters"}
                          expanded={openSet.has(s.id)}
                          onToggle={() => toggleRow(s.id)}
                        >
                          {s.chapters.map((c) => (
                            <GroupRow
                              key={c.key}
                              size="sm"
                              name={c.name}
                              agg={c}
                              count={c.tests.length}
                              countLabel={c.tests.length === 1 ? "test" : "tests"}
                              expanded={openSet.has(c.key)}
                              onToggle={() => toggleRow(c.key)}
                            >
                              {/* Topic accuracy at a glance */}
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] font-semibold text-slate-500">
                                  Topics:
                                </span>
                                {c.topics.map((t) => {
                                  const st = statusOf(t.accuracy, t.attempted);
                                  return (
                                    <span
                                      key={t.key}
                                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TONES[st.tone].chip}`}
                                    >
                                      {t.name}: {t.accuracy == null ? "--" : `${t.accuracy}%`}
                                    </span>
                                  );
                                })}
                              </div>

                              {/* Every saved test of this chapter */}
                              <ul className="grid gap-2 xl:grid-cols-2">
                                {c.tests.map((a) => (
                                  <li key={a.id} className="min-w-0">
                                    <TestRow attempt={a} onOpen={handleOpenTest} />
                                  </li>
                                ))}
                              </ul>
                            </GroupRow>
                          ))}
                        </GroupRow>
                      ))}
                    </div>
                  </Card>
                </div>

                {/* RIGHT: trend, last 7 days, strong topics */}
                <div className="min-w-0 space-y-4 lg:col-span-5 xl:col-span-4">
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

                  <Card title="Last 7 days" subtitle="Questions attempted per day.">
                    <WeekBars attempts={filtered} />
                  </Card>

                  {strongTopics.length > 0 && (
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