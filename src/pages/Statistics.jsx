import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  FileText,
  ListChecks,
  Loader2,
  Plus,
  RotateCcw,
  Target,
  Timer,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getUserExamHistory } from "../services/examService";
import useScrollRestore from "../hooks/useScrollRestore";
import SubjectCardStatics, { ChapterCollapseList } from "./SubjectCardStatics";
import banner from "../assets/hero.svg";

/* ------------------------------------------------------------------ */
/* Tunable thresholds                                                  */
/* ------------------------------------------------------------------ */
const WEAK_BELOW = 60; // accuracy % under this = weak
const STRONG_FROM = 80; // accuracy % from this = strong
const MIN_ATTEMPTED = 5; // needs this many attempted Qs before it is judged
const SLOW_SEC_PER_Q = 75; // sec/question above this = slow
const TREND_POINTS = 10; // attempts shown in the trend chart

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c]";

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
    bar: "bg-[#1f8f8b]",
    chip: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  amber: {
    bar: "bg-amber-400",
    chip: "border-amber-200 bg-amber-50 text-amber-800",
  },
  rose: {
    bar: "bg-rose-500",
    chip: "border-rose-200 bg-rose-50 text-rose-700",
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

/** One saved attempt in the shape SubjectCardStatics shows as a small score card. */
const toCardTest = (a) => {
  const correct = a.correctAnswers || 0;
  const hasRange = a.startQuestion != null && a.endQuestion != null;
  return {
    id: a.id,
    raw: a, // the original attempt, used to open details / reattempt
    title: a.topicName || (a.topicId ? pretty(a.topicId) : "Practice set"),
    series: getBookLabel(a),
    setName: getSetLabel(a),
    range: hasRange ? `${a.startQuestion} To ${a.endQuestion}` : null,
    date: toMillis(a.submittedAt || a.startedAt) || null,
    marks: scoreOf(a),
    totalQ: a.totalQuestions || 0,
    correct,
    wrong: a.wrongAnswers || 0,
    time: a.timeTakenSeconds || 0,
    accuracy: calcAccuracy(correct, attemptedOf(a)),
  };
};

// Same filter as the Score Cards page
const EXAM_OPTIONS = [
  { value: "all", label: "All exams" },
  { value: "clerk-prelims", label: "Clerk Prelims" },
  { value: "clerk-mains", label: "Clerk Mains" },
  { value: "po-prelims", label: "PO Prelims" },
  { value: "po-mains", label: "PO Mains" },
];

// Old data has no Clerk/PO saved, so all of it counts as Clerk Prelims.
const examKeyOf = (a) => {
  const track = String(a?.track || a?.examTrack || "").toLowerCase();
  if (track !== "clerk" && track !== "po") return "clerk-prelims";
  const level = (a.examLevel || "prelims").toLowerCase() === "mains" ? "mains" : "prelims";
  return `${track}-${level}`;
};

/* ------------------------------------------------------------------ */
/* Small UI pieces                                                     */
/* ------------------------------------------------------------------ */
function Card({ title, subtitle, children }) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm shadow-slate-900/5 sm:p-5">
      <div className="border-b border-slate-100 pb-3">
        <h2 className="text-sm font-extrabold tracking-tight text-[#17295c] sm:text-base">
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function StatTile({ icon: Icon, label, value, hint, tone = "blue" }) {
  const iconTone =
    tone === "teal"
      ? "bg-teal-50 text-[#1f8f8b]"
      : tone === "amber"
        ? "bg-amber-50 text-amber-700"
        : tone === "navy"
          ? "bg-slate-100 text-[#17295c]"
          : "bg-[#ebf1fc] text-[#354b9c]";

  const valueTone =
    tone === "teal"
      ? "text-[#1f8f8b]"
      : tone === "amber"
        ? "text-amber-700"
        : tone === "blue"
          ? "text-[#354b9c]"
          : "text-[#17295c]";

  return (
    <div className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm shadow-slate-900/5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold tracking-wide text-slate-500 uppercase">
          {label}
        </span>
        <span
          className={`flex size-8 shrink-0 items-center justify-center rounded-xl ${iconTone}`}
        >
          <Icon size={16} aria-hidden="true" />
        </span>
      </div>
      <p className={`mt-2 text-2xl font-extrabold tabular-nums tracking-tight ${valueTone}`}>
        {value}
      </p>
      {hint && <p className="mt-0.5 truncate text-xs font-medium text-slate-500">{hint}</p>}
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
            className={`min-h-8 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors ${focusRing} ${
              active
                ? "border-[#354b9c] bg-[#354b9c] text-white shadow-xs"
                : "border-slate-200 bg-white text-slate-600 hover:border-[#354b9c]/40 hover:bg-[#ebf1fc] hover:text-[#354b9c]"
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
    <ul className="mt-2.5 divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white">
      {rows.map((r) => {
        const st = statusOf(r.accuracy, MIN_ATTEMPTED);
        return (
          <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="rounded-lg border border-[#354b9c]/15 bg-[#ebf1fc] px-2 py-0.5 text-[10px] font-bold text-[#17295c]">
                {r.book}
              </span>
              <span className="rounded-lg border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-[#1f8f8b]">
                {r.set}
              </span>
              {r.attempts > 1 && (
                <span className="text-[10px] font-semibold text-slate-400">{r.attempts}x</span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2 text-xs">
              <span className="text-slate-500">
                Score:{" "}
                <strong className="font-bold text-[#17295c] tabular-nums">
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
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 transition-colors hover:border-amber-300 hover:bg-amber-100"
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
      <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-3 text-sm font-semibold text-emerald-800">
        <CheckCircle2 size={17} className="shrink-0 text-[#1f8f8b]" aria-hidden="true" />
        <span>No weak topic found yet. Keep practising to build more data.</span>
      </div>
    );
  }
  return (
    <ul className={`grid gap-3 ${gridClass}`}>
      {topics.map((t) => {
        const slow = t.secPerQ != null && t.secPerQ > SLOW_SEC_PER_Q;
        return (
          <li
            key={t.key}
            className="min-w-0 rounded-xl border border-rose-200/90 bg-rose-50/35 p-3.5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-[#17295c]">{t.name}</p>
                {t.chapter && (
                  <p className="truncate text-xs font-medium text-slate-500">{t.chapter}</p>
                )}
              </div>
              <span className="shrink-0 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-sm font-extrabold tabular-nums text-rose-700">
                {t.accuracy}%
              </span>
            </div>
            <div className="mt-2.5">
              <AccuracyBar accuracy={t.accuracy} tone="rose" />
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-medium text-slate-600">
              <span className="tabular-nums">
                {t.correct}/{t.attempted} correct
              </span>
              <span className="tabular-nums">{t.secPerQ}s / Q</span>
              <span className="tabular-nums">{t.attempts} sets</span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                  slow ? TONES.amber.chip : TONES.rose.chip
                }`}
              >
                {slow ? "Slow & inaccurate: concept gap" : "Fast but wrong: careless / trap"}
              </span>
            </div>
            <BookSetList list={t.list} onReattempt={onReattempt} />
          </li>
        );
      })}
    </ul>
  );
}

/** Accuracy per attempt, oldest -> newest. Plain SVG, no chart library. */
function TrendChart({ attempts }) {
  const W = 320;
  const H = 136;
  const padX = 24;
  const padTop = 12;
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

  const lineCoords = points.map((p) => `${p.cx},${p.cy}`).join(" ");
  const areaCoords =
    points.length > 1
      ? `${points[0].cx},${y(0)} ${lineCoords} ${points[points.length - 1].cx},${y(0)}`
      : "";

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label={`Accuracy over last ${attempts.length} attempts: ${points
        .map((p) => `${p.v}%`)
        .join(", ")}`}
    >
      <defs>
        <linearGradient id="trendAreaFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#354b9c" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#354b9c" stopOpacity="0.01" />
        </linearGradient>
      </defs>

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
        stroke="#fb7185"
        strokeDasharray="2 3"
      />

      {areaCoords && <polygon points={areaCoords} fill="url(#trendAreaFill)" />}

      {points.length > 1 && (
        <polyline
          fill="none"
          stroke="#354b9c"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={lineCoords}
        />
      )}

      {points.map((p, i) => (
        <g key={i}>
          <circle cx={p.cx} cy={p.cy} r="4" fill="#fff" stroke="#354b9c" strokeWidth="2.2" />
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
            <span className="text-[10px] font-bold tabular-nums text-[#17295c]">
              {d.count || ""}
            </span>
            <div
              className={`w-full rounded-t-lg transition-all ${
                d.count ? "bg-[#1f8f8b] hover:bg-[#197a77]" : "bg-[#f6f8fc]"
              }`}
              style={{ height: `${Math.max(6, (d.count / max) * 100)}%` }}
              title={`${d.label}: ${d.count} questions`}
            />
            <span className="text-[10px] font-semibold text-slate-500">{d.label}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
        <strong className="font-bold text-[#17295c] tabular-nums">{total}</strong> questions in{" "}
        <strong className="font-bold text-[#354b9c] tabular-nums">{activeDays}/7</strong> active
        days
      </p>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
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

  const exam = params.get("exam") || "all";
  const subjectId = params.get("subject");
  const view = subjectId ? 1 : 0;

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
    const ex = next.exam ?? exam;
    if (ex !== "all") p.set("exam", ex);
    if (next.subject) p.set("subject", next.subject);
    const s = p.toString();
    return s ? `/statistics?${s}` : "/statistics";
  };

  // Opening a subject pushes a history entry and marks it as an in-page drill
  const go = (next) => navigate(buildUrl(next), { state: { drill: true } });

  const goUp = () => {
    if (view === 0) {
      if (location.key !== "default") navigate(-1);
      else navigate("/");
    } else if (location.state?.drill) {
      navigate(-1);
    } else {
      navigate(buildUrl({}), { replace: true });
    }
  };

  const changeExam = (ex) =>
    navigate(buildUrl({ exam: ex, subject: subjectId }), {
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
  const filtered = useMemo(
    () => history.filter((a) => exam === "all" || examKeyOf(a) === exam),
    [history, exam]
  );

  const tree = useMemo(() => buildTree(filtered), [filtered]);

  // Same tree, with every chapter's tests turned into small score cards
  const cardSubjects = useMemo(
    () =>
      tree.map((s) => ({
        ...s,
        chapters: s.chapters.map((c) => ({ ...c, tests: c.tests.map(toCardTest) })),
      })),
    [tree]
  );

  const subjectNode = subjectId ? tree.find((s) => s.id === subjectId) : null;
  const cardSubject = subjectId ? cardSubjects.find((s) => s.id === subjectId) : null;
  const notFound = view === 1 && !subjectNode;

  // Attempts in scope for the current page
  const scoped = useMemo(
    () => (view === 1 ? subjectNode?.list || [] : filtered),
    [view, subjectNode, filtered]
  );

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
  let subtitle = "Tap a subject to open its chapters and score cards.";
  if (view === 1 && subjectNode) {
    const n = subjectNode.chapters.length;
    const t = subjectNode.list.length;
    title = subjectNode.name;
    subtitle = `${n} ${n === 1 ? "chapter" : "chapters"}, ${t} saved ${
      t === 1 ? "test" : "tests"
    }. Tap a chapter to show its score cards.`;
  }

  /* ----------------------------- render ----------------------------- */
  return (
    <main className="flex w-full min-w-0 flex-1 flex-col gap-5 bg-[#f6f8fc] px-4 py-4 text-slate-700 sm:px-6 lg:px-8 lg:py-5 2xl:px-12">
      {/* Header Banner */}
      <section
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#17295c] bg-cover bg-right px-5 py-5 text-white shadow-md shadow-slate-900/10 sm:px-6"
        style={{ backgroundImage: `url(${banner})` }}
      >
        <div className="flex min-w-0 items-start gap-3">
          <button
            type="button"
            onClick={goUp}
            aria-label={view === 0 ? "Go back" : "Back to subjects"}
            className={`mt-0.5 inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-2.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 sm:px-3 sm:text-sm ${focusRing}`}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span className="hidden sm:inline">{view === 0 ? "Back" : "Subjects"}</span>
          </button>

          <div className="min-w-0">
            <span className="inline-flex rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold tracking-[0.14em] uppercase">
              {view === 0 ? "Performance Insights" : "Subject Breakdown"}
            </span>
            <h1 className="mt-1 truncate text-xl font-extrabold tracking-tight sm:text-2xl">
              {notFound ? "Not found" : title}
            </h1>
            <p className="mt-0.5 text-xs text-slate-300 sm:text-sm">
              {notFound ? "This subject has no saved tests for the selected exam." : subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/scorecards")}
            className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 ${focusRing}`}
          >
            <FileText size={15} aria-hidden="true" />
            <span>Score Cards</span>
          </button>

          <button
            type="button"
            onClick={() => navigate("/practice/setup")}
            className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-[#1f8f8b] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#197a77] ${focusRing}`}
          >
            <Plus size={15} aria-hidden="true" />
            <span>New Practice</span>
          </button>
        </div>
      </section>

      {loading && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 py-24 text-sm font-medium text-slate-500"
        >
          <Loader2 size={18} className="animate-spin text-[#354b9c]" aria-hidden="true" />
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
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center shadow-sm">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[#ebf1fc] text-[#354b9c]">
            <BarChart3 size={24} aria-hidden="true" />
          </div>
          <h2 className="mt-3.5 text-base font-extrabold text-[#17295c]">No attempts yet</h2>
          <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">
            Finish one practice set and grade it. Your statistics appear here.
          </p>
          <button
            type="button"
            onClick={() => navigate("/practice/setup")}
            className={`mt-5 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-[#1f8f8b] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#197a77] ${focusRing}`}
          >
            <Plus size={16} aria-hidden="true" />
            Start practice
          </button>
        </div>
      )}

      {!loading && history.length > 0 && (
        <>
          {/* Exam filter (kept in the URL, so it survives Back) */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-sm shadow-slate-900/5">
            <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Filter Exam
            </span>
            <Chips
              label="Filter by exam"
              options={EXAM_OPTIONS}
              value={exam}
              onChange={changeExam}
            />
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
              <p className="text-sm font-medium text-slate-500">
                No attempts match this exam filter.
              </p>
              <button
                type="button"
                onClick={() => changeExam("all")}
                className={`mt-3 min-h-9 cursor-pointer rounded-xl border border-[#354b9c]/20 bg-[#ebf1fc] px-4 py-2 text-xs font-bold text-[#354b9c] transition-colors hover:bg-[#354b9c] hover:text-white ${focusRing}`}
              >
                Show all exams
              </button>
            </div>
          ) : notFound ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
              <p className="text-sm font-medium text-slate-500">
                Nothing saved here for this exam. It may have been deleted.
              </p>
              <button
                type="button"
                onClick={goUp}
                className={`mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-[#354b9c]/30 hover:bg-[#ebf1fc] hover:text-[#354b9c] ${focusRing}`}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                Go back
              </button>
            </div>
          ) : (
            <>
              {/* Summary tiles for whatever page we are on */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatTile
                  icon={Target}
                  label="Accuracy"
                  tone="blue"
                  value={overall.accuracy == null ? "--" : `${overall.accuracy}%`}
                  hint={`${overall.correct} right of ${overall.attempted} attempted`}
                />
                <StatTile
                  icon={ListChecks}
                  label="Attempted"
                  tone="navy"
                  value={overall.attempted}
                  hint={`${overall.attempts} sets`}
                />
                <StatTile
                  icon={Timer}
                  label="Time per Q"
                  tone="teal"
                  value={overall.secPerQ == null ? "--" : `${overall.secPerQ}s`}
                  hint={`${fmtDuration(overall.seconds)} total`}
                />
                <StatTile
                  icon={AlertTriangle}
                  label="Ungraded"
                  tone="amber"
                  value={overall.ungraded}
                  hint="Counted as attempted"
                />
              </div>

              <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-12">
                {/* ------------------------ LEFT: subjects, or the subject's chapters ------------------------ */}
                <div className="min-w-0 space-y-5 lg:col-span-7 xl:col-span-8">
                  {view === 0 && (
                    <>
                      <SubjectCardStatics
                        subjects={cardSubjects}
                        onSelectSubject={(id) => go({ subject: id })}
                      />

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

                  {view === 1 && cardSubject && (
                    <ChapterCollapseList
                      subject={cardSubject}
                      onSelectTest={(t) => openTest(t.raw)}
                      onReattempt={(t) => handleReattempt(t.raw)}
                    />
                  )}
                </div>

                {/* ------------------------ RIGHT: insights ------------------------ */}
                <div className="min-w-0 space-y-5 lg:col-span-5 xl:col-span-4">
                  {view === 1 && (
                    <Card
                      title="Weak topics"
                      subtitle={`In ${subjectNode?.name}, below ${WEAK_BELOW}% accuracy.`}
                    >
                      <WeakTopics topics={weakTopics} onReattempt={handleReattempt} />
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
                            <p className="truncate text-sm font-bold text-[#17295c]">{t.name}</p>
                            <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-emerald-700">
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