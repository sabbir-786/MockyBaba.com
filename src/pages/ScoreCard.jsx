import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useNavigationType } from "react-router-dom";
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  CalendarDays,
  Check,
  Clock,
  Eye,
  FileText,
  Hash,
  Loader2,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  deleteExamAttempt,
  getUserExamHistory,
  updateExamAttemptMeta,
  updateExamAttemptTrack,
} from "../services/examService";
import { syncUserLeaderboard } from "../services/leaderboardService";
import usePersistedState from "../hooks/usePersistedState";
import useScrollRestore from "../hooks/useScrollRestore";

/* ------------------------------------------------------------------ */
/* Constants & helpers                                                 */
/* ------------------------------------------------------------------ */
const WEAK_BELOW = 60;
const STRONG_FROM = 80;
const DAY_MS = 24 * 60 * 60 * 1000;

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";

const DAY_OPTIONS = [
  { value: "all", label: "All days" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "week", label: "Last 7 days" },
];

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

const examLabelOf = (a) => EXAM_OPTIONS.find((o) => o.value === examKeyOf(a)).label;

const toMillis = (ts) => {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  const parsed = Date.parse(ts);
  return Number.isNaN(parsed) ? 0 : parsed;
};

const attemptMs = (attempt) =>
  toMillis(attempt?.submittedAt || attempt?.startedAt) || Date.now();

const pad = (n) => String(n).padStart(2, "0");

// Local-date key, same format as <input type="date"> value (YYYY-MM-DD)
const dayKey = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

const fmtFullDay = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const relativeDay = (key) => {
  if (key === dayKey(Date.now())) return "Today";
  if (key === dayKey(Date.now() - DAY_MS)) return "Yesterday";
  return null;
};

const fmtTime = (ms) =>
  new Date(ms).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

const fmtDuration = (sec) => {
  const s = Math.round(sec || 0);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
};

const pretty = (s) =>
  String(s || "Unknown")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

// Only prettify slug-like values ("rs-aggarwal"); keep names the user typed as-is.
const looksLikeSlug = (s) => /^[a-z0-9]+([-_][a-z0-9]+)*$/.test(s);
const niceName = (raw) => (raw ? (looksLikeSlug(raw) ? pretty(raw) : raw) : null);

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

const getBookLabel = (attempt) => niceName(getRawBook(attempt));
const getSetLabel = (attempt) => niceName(getRawSet(attempt));

const solvedOf = (a) =>
  Number(a.attemptedQuestions) ||
  (Number(a.correctAnswers) || 0) + (Number(a.wrongAnswers) || 0);

// Accuracy = (Correct Answers ÷ Total Attempted Questions) × 100
const calcAccuracy = (correct, attempted) =>
  attempted > 0 ? Math.round((correct / attempted) * 100) : null;

// Always calculated from the counts, so a stored (old) accuracy value is ignored
const accuracyOf = (a) => calcAccuracy(Number(a.correctAnswers) || 0, solvedOf(a));

const summarize = (items) => {
  const result = { exams: items.length, solved: 0, correct: 0, wrong: 0, subjects: {} };
  items.forEach((a) => {
    result.solved += solvedOf(a);
    result.correct += Number(a.correctAnswers) || 0;
    result.wrong += Number(a.wrongAnswers) || 0;
    const name = pretty(a.subjectId);
    result.subjects[name] = (result.subjects[name] || 0) + 1;
  });
  result.accuracy = calcAccuracy(result.correct, result.solved);
  return result;
};

const accuracyPill = (accuracy) => {
  if (accuracy == null) return "border-slate-200 bg-slate-50 text-slate-600";
  if (accuracy < WEAK_BELOW) return "border-rose-200 bg-rose-50 text-rose-800";
  if (accuracy >= STRONG_FROM) return "border-emerald-200 bg-emerald-50 text-emerald-800";
  return "border-amber-200 bg-amber-50 text-amber-800";
};

const accuracyBar = (accuracy) => {
  if (accuracy == null) return "bg-slate-300";
  if (accuracy < WEAK_BELOW) return "bg-rose-400";
  if (accuracy >= STRONG_FROM) return "bg-emerald-500";
  return "bg-amber-400";
};

/* ------------------------------------------------------------------ */
/* Small components                                                    */
/* ------------------------------------------------------------------ */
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
            className={`min-h-9 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors motion-reduce:transition-none ${focusRing} ${
              active
                ? "border-emerald-300 bg-emerald-100/80 text-emerald-900"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function FilterRow({ label, children }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      {children}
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

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 transition-colors focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20";

/* ------------------------------------------------------------------ */
/* Day summary header                                                  */
/* ------------------------------------------------------------------ */
function DayHeader({ dayKeyValue, summary }) {
  const relative = relativeDay(dayKeyValue);
  const subjectText = Object.entries(summary.subjects)
    .map(([name, count]) => `${name} (${count})`)
    .join(", ");

  return (
    <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800 sm:text-base">
            <CalendarDays size={16} className="shrink-0 text-emerald-700" aria-hidden="true" />
            {relative || fmtFullDay(dayKeyValue)}
          </h2>
          {relative && <p className="mt-0.5 text-xs text-slate-500">{fmtFullDay(dayKeyValue)}</p>}
        </div>

        <dl className="grid grid-cols-3 gap-2 text-center sm:gap-3">
          <div className="rounded-xl bg-white/80 px-3 py-1.5">
            <dt className="text-[11px] text-slate-500">Exams</dt>
            <dd className="text-sm font-semibold tabular-nums text-slate-800">{summary.exams}</dd>
          </div>
          <div className="rounded-xl bg-white/80 px-3 py-1.5">
            <dt className="text-[11px] text-slate-500">Solved</dt>
            <dd className="text-sm font-semibold tabular-nums text-slate-800">{summary.solved}</dd>
          </div>
          <div className="rounded-xl bg-white/80 px-3 py-1.5">
            <dt className="text-[11px] text-slate-500">Accuracy</dt>
            <dd className="text-sm font-semibold tabular-nums text-slate-800">
              {summary.accuracy == null ? "—" : `${summary.accuracy}%`}
            </dd>
          </div>
        </dl>
      </div>

      <p className="mt-2.5 text-xs text-slate-600">
        <span className="font-medium text-slate-700">Exams given: </span>
        {subjectText}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Single exam card (owns its own edit + delete state)                 */
/* ------------------------------------------------------------------ */
function AttemptCard({ attempt: a, onReattempt, onView, onSaveMeta, onDelete, onMove }) {
  const [editing, setEditing] = useState(false);
  const [book, setBook] = useState("");
  const [setName, setSetName] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [localError, setLocalError] = useState("");

  const accuracy = accuracyOf(a);
  const isMains = examKeyOf(a).endsWith("mains");
  const bookLabel = getBookLabel(a);
  const setLabel = getSetLabel(a);
  const ms = toMillis(a.submittedAt || a.startedAt);

  const nextTrack = examKeyOf(a).startsWith("po") ? "clerk" : "po";

  const handleMove = async () => {
    setLocalError("");
    try {
      await onMove(a.id, nextTrack);
    } catch (err) {
      console.error("Failed to move attempt:", err);
      setLocalError("Could not move. Check your internet or Firestore rules.");
    }
  };

  const startEdit = () => {
    setBook(bookLabel || "");
    setSetName(setLabel || "");
    setLocalError("");
    setEditing(true);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const nextBook = book.trim();
    const nextSet = setName.trim();

    if (nextBook === (bookLabel || "") && nextSet === (setLabel || "")) {
      setEditing(false);
      return;
    }

    setSaving(true);
    setLocalError("");
    try {
      await onSaveMeta(a.id, { bookName: nextBook, setName: nextSet });
      setEditing(false);
    } catch (err) {
      console.error("Failed to update book/set:", err);
      setLocalError("Could not save. Check your internet or Firestore rules.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setLocalError("");
    try {
      await onDelete(a.id);
    } catch (err) {
      console.error("Failed to delete attempt:", err);
      setLocalError("Could not delete. Check your internet or Firestore rules.");
      setDeleting(false);
    }
  };

  return (
    <li className="min-w-0 rounded-2xl border border-slate-200 bg-white/90 p-4 sm:p-5">
      {/* Title + accuracy */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-slate-800 sm:text-base">
            {a.topicName || a.chapterName || "Practice set"}
          </h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span>{pretty(a.subjectId)}</span>
            {a.chapterName && a.topicName && <span className="truncate">{a.chapterName}</span>}
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                isMains
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              {examLabelOf(a)}
            </span>
          </p>
        </div>

        <span
          className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums ${accuracyPill(
            accuracy
          )}`}
        >
          {accuracy == null ? "—" : `${accuracy}%`}
        </span>
      </div>

      {/* Accuracy bar */}
      <div
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"
        role="img"
        aria-label={accuracy == null ? "No attempted questions" : `Accuracy ${accuracy}%`}
      >
        <div
          className={`h-full rounded-full transition-all motion-reduce:transition-none ${accuracyBar(
            accuracy
          )}`}
          style={{ width: `${accuracy ?? 0}%` }}
        />
      </div>

      {/* Book & set (view or edit) */}
      {editing ? (
        <form
          onSubmit={handleSave}
          className="mt-3.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-slate-600">
              Book name
              <input
                type="text"
                value={book}
                onChange={(e) => setBook(e.target.value)}
                maxLength={60}
                placeholder="e.g. Arihant Reasoning"
                className={`mt-1 ${inputClass}`}
              />
            </label>
            <label className="block text-xs font-medium text-slate-600">
              Set name
              <input
                type="text"
                value={setName}
                onChange={(e) => setSetName(e.target.value)}
                maxLength={60}
                placeholder="e.g. Set 4"
                className={`mt-1 ${inputClass}`}
              />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              disabled={saving}
              className={`min-h-10 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50 ${focusRing}`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 ${focusRing}`}
            >
              {saving ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <Check size={14} aria-hidden="true" />
              )}
              Save
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          {bookLabel && (
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-indigo-100 bg-indigo-50/70 px-2.5 py-1 text-xs font-medium text-indigo-900">
              <BookOpen size={12} className="shrink-0" aria-hidden="true" />
              <span className="truncate">{bookLabel}</span>
            </span>
          )}
          {setLabel && (
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-sky-100 bg-sky-50/70 px-2.5 py-1 text-xs font-medium text-sky-900">
              <Hash size={12} className="shrink-0" aria-hidden="true" />
              <span className="truncate">{setLabel}</span>
            </span>
          )}
          <button
            type="button"
            onClick={startEdit}
            className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 ${focusRing}`}
          >
            <Pencil size={12} aria-hidden="true" />
            {bookLabel || setLabel ? "Edit book / set" : "Add book / set"}
          </button>
        </div>
      )}

      {/* Stats */}
      <div className="mt-3.5 grid grid-cols-4 gap-2">
        <MiniStat
          label="Score"
          value={a.score != null ? a.score : `${a.correctAnswers || 0}/${a.totalQuestions || 0}`}
        />
        <MiniStat label="Right" value={a.correctAnswers || 0} valueClass="text-emerald-700" />
        <MiniStat label="Wrong" value={a.wrongAnswers || 0} valueClass="text-rose-700" />
        <MiniStat label="Time" value={fmtDuration(a.timeTakenSeconds)} />
      </div>

      {localError && (
        <p role="alert" className="mt-3 flex items-center gap-1.5 text-xs text-rose-700">
          <AlertCircle size={13} className="shrink-0" aria-hidden="true" />
          {localError}
        </p>
      )}

      {/* Footer */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-slate-100 pt-3">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Clock size={12} aria-hidden="true" />
            {ms ? fmtTime(ms) : "Just now"}
          </span>
          {a.startQuestion != null && a.endQuestion != null && (
            <span>
              Q{a.startQuestion}–{a.endQuestion}
            </span>
          )}
          {a.overtimeSeconds > 0 && <span className="text-amber-700">Overtime</span>}
        </p>

        {confirming ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-600">Delete this score?</span>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
            >
              {deleting ? (
                <Loader2 size={12} className="animate-spin" aria-hidden="true" />
              ) : (
                "Delete"
              )}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setConfirming(false)}
              className={`min-h-9 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 ${focusRing}`}
            >
              Cancel
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleMove}
              className={`inline-flex min-h-9 items-center rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 ${focusRing}`}
            >
              Move to {nextTrack === "po" ? "PO" : "Clerk"}
            </button>
            <button
              type="button"
              onClick={() => onReattempt(a)}
              title="Reattempt (replaces this saved score)"
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100/70 ${focusRing}`}
            >
              <RotateCcw size={14} aria-hidden="true" />
              Reattempt
            </button>
            <button
              type="button"
              onClick={() => onView(a)}
              title="View score details"
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 ${focusRing}`}
            >
              <Eye size={14} aria-hidden="true" />
              View
            </button>
            <button
              type="button"
              onClick={() => setConfirming(true)}
              aria-label="Delete saved exam"
              title="Delete score"
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 ${focusRing}`}
            >
              <Trash2 size={14} aria-hidden="true" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          </div>
        )}
      </div>
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
export default function ScoreCard() {
  const navigate = useNavigate();
  const navType = useNavigationType();
  const { currentUser } = useAuth();

  // Restore filters / search / scroll only when coming BACK to this page
  const restore = navType === "POP";
  const uid = currentUser?.uid || "anon";

  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [dayFilter, setDayFilter] = usePersistedState(`cards:${uid}:day`, "all", restore);
  const [customDate, setCustomDate] = usePersistedState(`cards:${uid}:date`, "", restore);
  const [subject, setSubject] = usePersistedState(`cards:${uid}:subject`, "all", restore);
  const [exam, setExam] = usePersistedState(`cards:${uid}:exam`, "all", restore);
  const [searchTerm, setSearchTerm] = usePersistedState(`cards:${uid}:search`, "", restore);

  useScrollRestore(`cards:${uid}:scroll`, !loading, restore);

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
        console.error("Failed to load score cards:", err);
        if (!cancelled) {
          setError("Score cards load nahi hue. Internet ya Firestore rules check karo.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid]);

  /* Handlers passed to cards (they throw on failure; cards show the error) */
  const handleDeleteAttempt = async (attemptId) => {
    if (!attemptId) return;
    await deleteExamAttempt(attemptId);
    setHistory((prev) => prev.filter((item) => item.id !== attemptId));

    if (currentUser) {
      syncUserLeaderboard(currentUser).catch((err) => {
        console.error("Leaderboard sync failed:", err);
      });
    }
  };

  const handleSaveMeta = async (attemptId, { bookName, setName }) => {
    await updateExamAttemptMeta(attemptId, { bookName, setName });
    setHistory((prev) =>
      prev.map((item) => (item.id === attemptId ? { ...item, bookName, setName } : item))
    );
  };

  const handleMove = async (attemptId, track) => {
    await updateExamAttemptTrack(attemptId, track);
    setHistory((prev) =>
      prev.map((item) => (item.id === attemptId ? { ...item, track } : item))
    );
  };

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

  // `from` tells the details page where its Back button should return to
  const handleView = (attempt) =>
    navigate(`/statistics/${attempt.id}`, {
      state: { attempt, from: "/scorecards" },
    });

  /* Filters */
  const subjectOptions = useMemo(() => {
    const ids = [...new Set(history.map((a) => a.subjectId).filter(Boolean))];
    return [
      { value: "all", label: "All subjects" },
      ...ids.map((id) => ({ value: id, label: pretty(id) })),
    ];
  }, [history]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const todayStart = startOfToday();
    const todayKey = dayKey(Date.now());
    const yesterdayKey = dayKey(Date.now() - DAY_MS);

    const matchesDay = (ms) => {
      switch (dayFilter) {
        case "today":
          return dayKey(ms) === todayKey;
        case "yesterday":
          return dayKey(ms) === yesterdayKey;
        case "week":
          return ms >= todayStart - 6 * DAY_MS;
        case "custom":
          return customDate ? dayKey(ms) === customDate : true;
        default:
          return true;
      }
    };

    return history
      .filter((a) => {
        if (!matchesDay(attemptMs(a))) return false;
        if (subject !== "all" && a.subjectId !== subject) return false;
        if (exam !== "all" && examKeyOf(a) !== exam) return false;
        if (!q) return true;

        const haystack = [a.topicName, a.chapterName, a.subjectId, getRawBook(a), getRawSet(a)]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((x, y) => attemptMs(y) - attemptMs(x));
  }, [history, dayFilter, customDate, subject, exam, searchTerm]);

  const groups = useMemo(() => {
    const map = new Map();
    filtered.forEach((a) => {
      const key = dayKey(attemptMs(a));
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(a);
    });
    return [...map.entries()].map(([key, items]) => ({
      key,
      items,
      summary: summarize(items),
    }));
  }, [filtered]);

  const overall = useMemo(() => summarize(filtered), [filtered]);

  const hasActiveFilter =
    dayFilter !== "all" || subject !== "all" || exam !== "all" || Boolean(searchTerm);

  const resetFilters = () => {
    setDayFilter("all");
    setCustomDate("");
    setSubject("all");
    setExam("all");
    setSearchTerm("");
  };

  const pickDayChip = (value) => {
    setDayFilter(value);
    setCustomDate("");
  };

  const pickCustomDate = (value) => {
    setCustomDate(value);
    setDayFilter(value ? "custom" : "all");
  };

  return (
    <main className="flex w-full min-w-0 flex-1 flex-col gap-4 px-4 py-4 text-slate-700 sm:px-6 lg:gap-5 lg:px-8 lg:py-5 2xl:px-12">
      {/* Title bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight text-slate-800 sm:text-2xl">
            Score Cards
          </h1>
          <p className="truncate text-sm text-slate-500">
            {history.length} saved {history.length === 1 ? "exam" : "exams"}, grouped by day
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/statistics")}
          className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 ${focusRing}`}
        >
          <BarChart3 size={15} aria-hidden="true" />
          Statistics
        </button>
      </div>

      {loading && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 py-24 text-sm text-slate-500"
        >
          <Loader2 size={18} className="animate-spin" aria-hidden="true" />
          Loading your score cards...
        </div>
      )}

      {!loading && error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && history.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 py-14 text-center">
          <FileText size={28} className="mx-auto text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-slate-800">No exams saved yet</h2>
          <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">
            Complete a practice set and save your score. Every exam appears here.
          </p>
          <button
            type="button"
            onClick={() => navigate("/practice/setup")}
            className={`mt-5 inline-flex min-h-11 items-center rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 ${focusRing}`}
          >
            Start practice
          </button>
        </div>
      )}

      {!loading && history.length > 0 && (
        /* Laptop: filters in a left sidebar, results on the right. Stacks below lg. */
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-5">
          {/* Search & filters (sticky on laptop; adjust lg:top-20 to your navbar height) */}
          <aside className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white/80 p-4 lg:sticky lg:top-20 lg:col-span-4 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto xl:col-span-3">
            <div className="relative">
              <Search
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search topic, chapter, book or set..."
                aria-label="Search saved exams"
                className={`${inputClass} pl-10 pr-10`}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>

            <FilterRow label="Day">
              <div className="flex flex-wrap items-center gap-2">
                <Chips
                  label="Filter by day"
                  options={DAY_OPTIONS}
                  value={dayFilter}
                  onChange={pickDayChip}
                />
                <label
                  className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${
                    dayFilter === "custom"
                      ? "border-emerald-300 bg-emerald-100/80 text-emerald-900"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  <CalendarDays size={13} aria-hidden="true" />
                  <span className="sr-only">Pick a date</span>
                  <input
                    type="date"
                    value={customDate}
                    max={dayKey(Date.now())}
                    onChange={(e) => pickCustomDate(e.target.value)}
                    className="bg-transparent text-xs font-semibold focus:outline-none"
                  />
                </label>
              </div>
            </FilterRow>

            <FilterRow label="Subject">
              <Chips
                label="Filter by subject"
                options={subjectOptions}
                value={subject}
                onChange={setSubject}
              />
            </FilterRow>

            <FilterRow label="Exam">
              <Chips
                label="Filter by exam"
                options={EXAM_OPTIONS}
                value={exam}
                onChange={setExam}
              />
            </FilterRow>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className={`min-h-10 w-full rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-emerald-700 hover:bg-slate-100 ${focusRing}`}
              >
                Reset filters
              </button>
            )}
          </aside>

          {/* Results */}
          <div className="min-w-0 space-y-4 lg:col-span-8 xl:col-span-9">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
              <span>
                {filtered.length} of {history.length} {history.length === 1 ? "exam" : "exams"}
                {filtered.length > 0 && (
                  <>
                    , {overall.solved} questions solved
                    {overall.accuracy != null && `, ${overall.accuracy}% accuracy`}
                  </>
                )}
              </span>
            </div>

            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white/80 p-8 text-center">
                <p className="text-sm text-slate-500">No saved exams match your filter.</p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className={`mt-3 min-h-10 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 ${focusRing}`}
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="space-y-7">
                {groups.map((group) => (
                  <section key={group.key} aria-label={`Exams on ${fmtFullDay(group.key)}`}>
                    <DayHeader dayKeyValue={group.key} summary={group.summary} />
                    {/* 1 column on phones, 2 on laptops, 3 on very wide screens */}
                    <ul className="mt-3 grid grid-cols-1 items-start gap-3 md:grid-cols-2 2xl:grid-cols-3">
                      {group.items.map((a) => (
                        <AttemptCard
                          key={a.id}
                          attempt={a}
                          onReattempt={handleReattempt}
                          onView={handleView}
                          onSaveMeta={handleSaveMeta}
                          onDelete={handleDeleteAttempt}
                          onMove={handleMove}
                        />
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}