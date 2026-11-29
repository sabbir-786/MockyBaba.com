import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  BarChart3,
  Clock,
  Eye,
  FileText,
  Hash,
  Loader2,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { deleteExamAttempt, getUserExamHistory } from "../services/examService";
import { syncUserLeaderboard } from "../services/leaderboardService";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const WEAK_BELOW = 60;
const STRONG_FROM = 80;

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

const fmtDateTime = (ms) =>
  ms
    ? new Date(ms).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : "Just now";

const getAccuracyTone = (accuracy, graded) => {
  if (graded <= 0 || accuracy == null) {
    return "border-slate-200 bg-slate-50 text-slate-600";
  }
  if (accuracy < WEAK_BELOW) {
    return "border-rose-200 bg-rose-50 text-rose-800";
  }
  if (accuracy >= STRONG_FROM) {
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  }
  return "border-amber-200 bg-amber-50 text-amber-800";
};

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
            className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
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

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
export default function ScoreCard() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [subject, setSubject] = useState("all");
  const [level, setLevel] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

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

  const handleDeleteAttempt = async (attemptId) => {
    if (!attemptId) return;
    setDeletingId(attemptId);
    setError("");
    try {
      await deleteExamAttempt(attemptId);
      setHistory((prev) => prev.filter((item) => item.id !== attemptId));
      setConfirmDeleteId(null);

      if (currentUser) {
        syncUserLeaderboard(currentUser).catch((err) => {
          console.error("Leaderboard sync failed:", err);
        });
      }
    } catch (err) {
      console.error("Failed to delete attempt:", err);
      setError("Score delete nahi hua. Internet ya Firestore rules check karo.");
    } finally {
      setDeletingId(null);
    }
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

  const subjectOptions = useMemo(() => {
    const ids = [...new Set(history.map((a) => a.subjectId).filter(Boolean))];
    return [
      { value: "all", label: "All subjects" },
      ...ids.map((id) => ({ value: id, label: pretty(id) })),
    ];
  }, [history]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return history.filter((a) => {
      const subjectOk = subject === "all" || a.subjectId === subject;
      const levelOk =
        level === "all" || (a.examLevel || "prelims").toLowerCase() === level;
      if (!subjectOk || !levelOk) return false;
      if (!q) return true;

      const haystack = [
        a.topicName,
        a.chapterName,
        a.subjectId,
        getRawBook(a),
        getRawSet(a),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [history, subject, level, searchTerm]);

  const resetFilters = () => {
    setSubject("all");
    setLevel("all");
    setSearchTerm("");
  };

  return (
    <main className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
      {/* Page Title Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
            Score Cards
          </h1>
          <p className="truncate text-xs text-slate-500">
            All saved exams ({history.length})
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/statistics")}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-emerald-200 hover:bg-emerald-50/60 hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
        >
          <BarChart3 size={15} aria-hidden="true" />
          <span>Statistics</span>
        </button>
      </div>

      {loading && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 py-24 text-sm font-medium text-slate-500"
        >
          <Loader2 size={18} className="animate-spin" aria-hidden="true" />
          Loading your score cards...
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
          <FileText size={28} className="mx-auto text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 text-base font-extrabold">No exams saved yet</h2>
          <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">
            Complete a practice set and save your score. Every exam appears here.
          </p>
          <button
            type="button"
            onClick={() => navigate("/practice/setup")}
            className="mt-5 inline-flex items-center rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            Start practice
          </button>
        </div>
      )}

      {!loading && history.length > 0 && (
        <>
          {/* Search & Filters */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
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
                placeholder="Search by topic, chapter, book or set..."
                aria-label="Search saved exams"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>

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

          {/* Count bar */}
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>
              Showing {filtered.length} of {history.length}{" "}
              {history.length === 1 ? "exam" : "exams"}
            </span>
            {(subject !== "all" || level !== "all" || searchTerm) && (
              <button
                type="button"
                onClick={resetFilters}
                className="font-bold text-emerald-700 hover:text-emerald-800"
              >
                Reset filters
              </button>
            )}
          </div>

          {/* All Exams List */}
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <p className="text-sm text-slate-500">No saved exams match your filter.</p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-3 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <ul className="space-y-3">
              {filtered.map((a) => {
                const graded = (a.correctAnswers || 0) + (a.wrongAnswers || 0);
                const isMains = (a.examLevel || "prelims").toLowerCase() === "mains";
                const isConfirming = confirmDeleteId === a.id;
                const isDeleting = deletingId === a.id;
                const bookLabel = getBookLabel(a);
                const setLabel = getSetLabel(a);

                return (
                  <li
                    key={a.id}
                    className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs transition-colors hover:border-slate-300"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      {/* Left: Exam metadata */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            {pretty(a.subjectId)}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider ${
                              isMains
                                ? "border-amber-200 bg-amber-50 text-amber-700"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {isMains ? "MAINS" : "PRELIMS"}
                          </span>
                          {bookLabel && (
                            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                              {bookLabel}
                            </span>
                          )}
                          {setLabel && (
                            <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                              {setLabel}
                            </span>
                          )}
                        </div>

                        <h2 className="mt-1.5 truncate text-sm font-extrabold text-slate-900 sm:text-base">
                          {a.topicName || a.chapterName || "Practice set"}
                        </h2>
                        {a.chapterName && a.topicName && (
                          <p className="truncate text-xs text-slate-500">{a.chapterName}</p>
                        )}

                        {/* Stats strip */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                            <Clock size={12} aria-hidden="true" />
                            {fmtDateTime(toMillis(a.submittedAt || a.startedAt))}
                          </span>

                          {a.startQuestion != null && a.endQuestion != null && (
                            <span className="inline-flex items-center gap-1">
                              <Hash size={12} aria-hidden="true" />
                              Q{a.startQuestion}–{a.endQuestion}
                            </span>
                          )}

                          <span>
                            Score:{" "}
                            <strong className="font-bold text-slate-800">
                              {a.score != null
                                ? a.score
                                : `${a.correctAnswers || 0}/${a.totalQuestions || 0}`}
                            </strong>
                          </span>

                          <span>
                            <strong className="font-semibold text-emerald-700">
                              {a.correctAnswers || 0}
                            </strong>{" "}
                            right ·{" "}
                            <strong className="font-semibold text-rose-700">
                              {a.wrongAnswers || 0}
                            </strong>{" "}
                            wrong
                          </span>

                          <span>
                            {fmtDuration(a.timeTakenSeconds)}
                            {a.overtimeSeconds > 0 ? " (overtime)" : ""}
                          </span>
                        </div>
                      </div>

                      {/* Right: Accuracy pill */}
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-extrabold tabular-nums ${getAccuracyTone(
                          a.accuracy,
                          graded
                        )}`}
                      >
                        {graded > 0 ? `${a.accuracy}%` : "Ungraded"}
                      </span>
                    </div>

                    {/* Action Footer */}
                    <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() => handleReattempt(a)}
                        title="Reattempt (replaces this saved score)"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 transition-colors hover:border-amber-300 hover:bg-amber-100"
                      >
                        <RotateCcw size={14} aria-hidden="true" />
                        <span>Reattempt</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/statistics/${a.id}`, { state: { attempt: a } })
                        }
                        title="View score details"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
                      >
                        <Eye size={14} aria-hidden="true" />
                        <span>View</span>
                      </button>

                      {isConfirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleDeleteAttempt(a.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
                          >
                            {isDeleting ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              "Confirm Delete"
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(a.id)}
                          aria-label="Delete saved exam"
                          title="Delete score"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 size={14} aria-hidden="true" />
                          <span className="hidden sm:inline">Delete</span>
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </main>
  );
}