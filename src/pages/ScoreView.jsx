import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  MinusCircle,
  RotateCcw,
  Trash2,
  XCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  deleteExamAttempt,
  getExamAttempt,
  updateExamAttemptTrack,
} from "../services/examService";
import { syncUserLeaderboard } from "../services/leaderboardService";

const WEAK_BELOW = 60;
const STRONG_FROM = 80;
const MIN_GRADED = 5;

const BACK_LABELS = {
  "/statistics": "Statistics",
  "/scorecards": "Score Cards",
};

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
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : "Just now";

// Old data has no Clerk/PO saved, so it counts as Clerk Prelims.
const examOf = (a) => {
  const saved = String(a?.track || a?.examTrack || "").toLowerCase();
  if (saved !== "clerk" && saved !== "po") {
    return { track: "clerk", mains: false, label: "Clerk Prelims" };
  }
  const mains = String(a?.examLevel || "").toLowerCase() === "mains";
  return {
    track: saved,
    mains,
    label: `${saved === "po" ? "PO" : "Clerk"} ${mains ? "Mains" : "Prelims"}`,
  };
};

const statusOf = (accuracy, graded) => {
  if (accuracy == null || graded < MIN_GRADED)
    return { label: "Not enough data", tone: "slate" };
  if (accuracy < WEAK_BELOW) return { label: "Weak", tone: "rose" };
  if (accuracy >= STRONG_FROM) return { label: "Strong", tone: "emerald" };
  return { label: "Average", tone: "amber" };
};

const TONES = {
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-800",
  amber: "border-amber-200 bg-amber-50 text-amber-800",
  rose: "border-rose-200 bg-rose-50 text-rose-800",
  slate: "border-brand-navy/10 bg-brand-bg text-slate-600",
};

const STATE_BADGE = {
  right: {
    label: "Right",
    cls: "border-emerald-200 bg-emerald-50 text-emerald-700",
    card: "border-emerald-200/90 bg-white",
    icon: CheckCircle2,
  },
  wrong: {
    label: "Wrong",
    cls: "border-rose-200 bg-rose-50 text-rose-700",
    card: "border-rose-200/90 bg-white",
    icon: XCircle,
  },
  ungraded: {
    label: "Ungraded",
    cls: "border-amber-200 bg-amber-50 text-amber-700",
    card: "border-amber-200/90 bg-white",
    icon: AlertTriangle,
  },
  skipped: {
    label: "Skipped",
    cls: "border-brand-navy/10 bg-brand-bg text-slate-500",
    card: "border-brand-navy/10 bg-white/60",
    icon: MinusCircle,
  },
};

function Modal({ titleId, title, message, icon: Icon, iconClass, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-navy/40 px-4 backdrop-blur-md">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-sm rounded-3xl border border-brand-navy/10 bg-white p-6 text-center shadow-xl shadow-brand-navy/10"
      >
        <div
          className={`mx-auto flex size-12 items-center justify-center rounded-full ${iconClass}`}
        >
          <Icon size={22} aria-hidden="true" />
        </div>
        <h2 id={titleId} className="mt-3 text-lg font-extrabold text-brand-navy">
          {title}
        </h2>
        <p className="mt-1.5 text-sm text-slate-500">{message}</p>
        <div className="mt-5 flex flex-col gap-2.5">{children}</div>
      </div>
    </div>
  );
}

export default function ScoreView() {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();

  // Where the user came from: "/statistics" or "/scorecards"
  const from = location.state?.from;
  const backLabel = BACK_LABELS[from] || "Score Cards";

  const [attempt, setAttempt] = useState(() => location.state?.attempt || null);
  const [loading, setLoading] = useState(!location.state?.attempt);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [moving, setMoving] = useState(false);

  const goBack = () => {
    if (location.key !== "default") navigate(-1);
    else navigate(from || "/scorecards", { replace: true });
  };

  useEffect(() => {
    if (attempt?.id === attemptId) return;
    let cancelled = false;
    setLoading(true);
    setError("");

    (async () => {
      try {
        const data = await getExamAttempt(attemptId);
        if (!cancelled) {
          if (!data) setError("Score record nahi mila. Shayad delete ho gaya ho.");
          else setAttempt(data);
        }
      } catch (err) {
        console.error("Failed to load score:", err);
        if (!cancelled)
          setError("Score load nahi hua. Internet ya Firestore rules check karo.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attemptId, attempt?.id]);

  const questionRows = useMemo(() => {
    if (!attempt?.answers || typeof attempt.answers !== "object") return [];
    return Object.entries(attempt.answers)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([q, data]) => {
        const userAnswer = data?.userAnswer || null;
        const correctAnswer = data?.correctAnswer || null;
        let state = "skipped";
        if (userAnswer) {
          if (
            data?.result === "right" ||
            (correctAnswer && userAnswer === correctAnswer)
          ) {
            state = "right";
          } else if (
            data?.result === "wrong" ||
            (correctAnswer && userAnswer !== correctAnswer)
          ) {
            state = "wrong";
          } else {
            state = "ungraded";
          }
        }
        return { q, userAnswer, correctAnswer, state };
      });
  }, [attempt]);

  const visibleRows = useMemo(() => {
    if (filter === "all") return questionRows;
    return questionRows.filter((r) => r.state === filter);
  }, [questionRows, filter]);

  const skippedCount = questionRows.filter((r) => r.state === "skipped").length;

  const handleReattempt = () => {
    if (!attempt) return;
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

  const handleMove = async () => {
    if (!attempt?.id) return;
    const track = examOf(attempt).track === "po" ? "clerk" : "po";
    setMoving(true);
    setError("");
    try {
      await updateExamAttemptTrack(attempt.id, track);
      setAttempt((prev) => ({ ...prev, track }));
    } catch (err) {
      console.error("Failed to move attempt:", err);
      setError("Exam change nahi hua. Internet ya Firestore rules check karo.");
    } finally {
      setMoving(false);
    }
  };

  const handleDelete = async () => {
    if (!attempt?.id) return;
    setDeleting(true);
    setError("");
    try {
      await deleteExamAttempt(attempt.id);

      if (currentUser) {
        syncUserLeaderboard(currentUser).catch((err) => {
          console.error("Leaderboard sync failed:", err);
        });
      }

      goBack();
    } catch (err) {
      console.error("Failed to delete attempt:", err);
      setError("Score delete nahi hua. Internet ya Firestore rules check karo.");
      setConfirmDelete(false);
      setDeleting(false);
    }
  };

  const correct = attempt?.correctAnswers || 0;
  const wrong = attempt?.wrongAnswers || 0;
  const ungraded = attempt?.ungradedQuestions || 0;
  const attempted = Number(attempt?.attemptedQuestions) || correct + wrong;
  const total = attempt?.totalQuestions || 0;
  const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : null;
  const secPerQ =
    attempted > 0 ? Math.round((attempt?.timeTakenSeconds || 0) / attempted) : null;
  const st = statusOf(accuracy, Math.max(attempted, MIN_GRADED));
  const bookLabel = getBookLabel(attempt);
  const setLabel = getSetLabel(attempt);
  const exam = examOf(attempt);
  const isMains = exam.mains;

  return (
    <main className="flex w-full min-w-0 flex-1 flex-col gap-5 bg-brand-bg px-4 pb-12 pt-4 font-sans text-brand-navy antialiased sm:px-6 lg:px-8 lg:pt-5 2xl:px-12">
      {/* Page Title & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={goBack}
            aria-label={`Back to ${backLabel}`}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-brand-navy/10 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-brand-blue/30 hover:bg-brand-soft hover:text-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none sm:px-3 sm:text-sm"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span className="hidden sm:inline">{backLabel}</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-lg font-extrabold tracking-tight text-brand-navy sm:text-xl">
                {attempt?.topicName || attempt?.chapterName || "Score Details"}
              </h1>
              {attempt && (
                <span
                  className={`hidden shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-[0.12em] sm:inline-flex ${
                    isMains
                      ? "border-violet-200 bg-violet-50 text-violet-700"
                      : "border-brand-blue/20 bg-brand-soft text-brand-blue"
                  }`}
                >
                  {exam.label.toUpperCase()}
                </span>
              )}
            </div>
            {attempt && (
              <p className="flex items-center gap-1 truncate text-xs text-slate-500">
                <Clock size={11} aria-hidden="true" />
                <span>Attempted on {fmtDateTime(toMillis(attempt.submittedAt))}</span>
              </p>
            )}
          </div>
        </div>

        {attempt && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleMove}
              disabled={moving}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800 transition-colors hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50"
            >
              {moving && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
              <span>Move to {exam.track === "po" ? "Clerk" : "PO"}</span>
            </button>

            <button
              type="button"
              onClick={handleReattempt}
              title="Reattempt (replaces this saved score)"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 shadow-2xs transition-colors hover:border-amber-300 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 motion-reduce:transition-none"
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Reattempt</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete saved score"
              title="Delete score"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 motion-reduce:transition-none"
            >
              <Trash2 size={14} aria-hidden="true" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          </div>
        )}
      </div>

      {loading && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 py-24 text-sm font-medium text-slate-500"
        >
          <Loader2 size={18} className="animate-spin text-brand-blue" aria-hidden="true" />
          Loading score...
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

      {!loading && attempt && (
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8 xl:gap-10">
          {/* Left Column: Sticky Summary Panel */}
          <aside
            className={`w-full shrink-0 ${
              questionRows.length > 0
                ? "lg:sticky lg:top-24 lg:w-96 xl:w-[26rem]"
                : "max-w-xl"
            }`}
          >
            <section className="rounded-3xl border border-brand-navy/10 bg-white p-5 shadow-sm sm:p-6">
              {/* Metadata Pills */}
              <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                {attempt.subjectId && (
                  <span className="rounded-full border border-brand-navy/10 bg-brand-bg px-2.5 py-0.5 text-brand-navy">
                    {pretty(attempt.subjectId)}
                  </span>
                )}
                <span className="rounded-full border border-brand-navy/10 bg-brand-bg px-2.5 py-0.5 text-brand-navy">
                  {exam.label}
                </span>
                {bookLabel && (
                  <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-indigo-800">
                    Book: {bookLabel}
                  </span>
                )}
                {setLabel && (
                  <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-sky-800">
                    Set: {setLabel}
                  </span>
                )}
                <span
                  className={`rounded-full border px-2.5 py-0.5 ${
                    accuracy != null ? TONES[st.tone] : TONES.slate
                  }`}
                >
                  {st.label}
                </span>
              </div>

              {/* Big Accuracy Highlight */}
              <div className="mt-4 rounded-2xl border border-brand-blue/15 bg-brand-soft/60 px-4 py-5 text-center">
                <span className="block text-[11px] font-bold tracking-[0.14em] text-brand-blue uppercase">
                  Accuracy
                </span>
                <span className="mt-1 block text-5xl font-black tracking-tight text-brand-blue tabular-nums">
                  {accuracy != null ? `${accuracy}%` : "—"}
                </span>
                <p className="mt-1 text-xs font-semibold text-brand-navy/70">
                  {correct} correct out of {attempted} attempted
                </p>
              </div>

              {/* Saved Score & Time Taken */}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-brand-navy/10 bg-brand-bg p-3.5">
                  <p className="text-xs font-semibold text-slate-500">Saved Score</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-brand-navy">
                    {attempt.score != null ? attempt.score : `${correct}/${total}`}
                  </p>
                </div>
                <div className="rounded-2xl border border-brand-navy/10 bg-brand-bg p-3.5">
                  <p className="text-xs font-semibold text-slate-500">Time Taken</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-brand-navy">
                    {fmtDuration(attempt.timeTakenSeconds)}
                  </p>
                  {secPerQ != null && (
                    <p className="mt-0.5 text-xs text-slate-500">
                      {secPerQ}s/Q{attempt.overtimeSeconds > 0 ? " (overtime)" : ""}
                    </p>
                  )}
                </div>
              </div>

              {/* 4-Stat Grid */}
              <div className="mt-3 grid grid-cols-2 gap-2.5 text-center sm:grid-cols-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-brand-navy/10 bg-brand-bg p-2.5">
                  <p className="text-base font-extrabold tabular-nums text-brand-navy">
                    {attempted}/{total}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500">Attempted</p>
                </div>
                <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-2.5">
                  <p className="text-base font-extrabold tabular-nums text-emerald-700">
                    {correct}
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-700/80">Correct</p>
                </div>
                <div className="rounded-2xl border border-rose-200/80 bg-rose-50/60 p-2.5">
                  <p className="text-base font-extrabold tabular-nums text-rose-700">
                    {wrong}
                  </p>
                  <p className="text-[11px] font-semibold text-rose-700/80">Wrong</p>
                </div>
                <div className="rounded-2xl border border-brand-navy/10 bg-brand-bg p-2.5">
                  <p className="text-base font-extrabold tabular-nums text-slate-600">
                    {ungraded}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500">Ungraded</p>
                </div>
              </div>
            </section>
          </aside>

          {/* Right Column: Vertical Sequential Question Breakdown */}
          {questionRows.length > 0 && (
            <section className="min-w-0 flex-1" aria-labelledby="score-breakdown-heading">
              {/* Sticky Breakdown Header */}
              <div className="sticky top-[65px] z-30 -mx-1 mb-4 flex flex-col gap-3 bg-brand-bg/95 px-1 py-3 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2
                    id="score-breakdown-heading"
                    className="text-lg font-extrabold tracking-tight text-brand-navy"
                  >
                    Question Breakdown
                  </h2>
                  <p className="text-xs text-slate-500">
                    Showing {visibleRows.length} of {questionRows.length} questions
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Filter questions"
                  className="flex flex-wrap gap-1.5"
                >
                  {[
                    { value: "all", label: "All", count: questionRows.length },
                    { value: "wrong", label: "Wrong", count: wrong },
                    { value: "right", label: "Right", count: correct },
                    { value: "skipped", label: "Skipped", count: skippedCount },
                  ].map((tab) => {
                    const active = filter === tab.value;
                    return (
                      <button
                        key={tab.value}
                        type="button"
                        onClick={() => setFilter(tab.value)}
                        className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors motion-reduce:transition-none ${
                          active
                            ? "border-brand-blue bg-brand-blue text-white shadow-2xs"
                            : "border-brand-navy/10 bg-white text-slate-600 hover:border-brand-blue/30 hover:bg-brand-soft hover:text-brand-blue"
                        }`}
                      >
                        {tab.label}{" "}
                        <span className={active ? "text-white/80" : "text-slate-400"}>
                          ({tab.count})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {visibleRows.length === 0 ? (
                <div className="rounded-2xl border border-brand-navy/10 bg-white p-10 text-center text-sm text-slate-500 shadow-2xs">
                  No questions in this category.
                </div>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {visibleRows.map(({ q, userAnswer, correctAnswer, state }) => {
                    const badge = STATE_BADGE[state];
                    const BadgeIcon = badge.icon;
                    return (
                      <li
                        key={q}
                        className={`flex min-w-0 items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs shadow-2xs sm:px-5 sm:py-3.5 sm:text-sm ${badge.card}`}
                      >
                        <span className="w-12 shrink-0 font-extrabold tabular-nums text-brand-navy">
                          Q{q}.
                        </span>
                        <div className="flex flex-1 items-center gap-4 text-slate-600 sm:gap-6">
                          <span>
                            Yours:{" "}
                            <strong
                              className={`font-extrabold ${
                                state === "wrong"
                                  ? "text-rose-600"
                                  : state === "right"
                                    ? "text-emerald-600"
                                    : "text-brand-navy"
                              }`}
                            >
                              {userAnswer || "--"}
                            </strong>
                          </span>
                          <span>
                            Actual:{" "}
                            <strong className="font-extrabold text-emerald-700">
                              {correctAnswer || "--"}
                            </strong>
                          </span>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}
                        >
                          <BadgeIcon size={12} aria-hidden="true" />
                          <span>{badge.label}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <Modal
          titleId="delete-score-title"
          title="Score delete karna hai?"
          message="Ye saved score permanently delete ho jayega aur aapke statistics aur leaderboard se bhi hat jayega."
          icon={Trash2}
          iconClass="bg-rose-100 text-rose-700"
        >
          <button
            type="button"
            autoFocus
            disabled={deleting}
            onClick={() => setConfirmDelete(false)}
            className="cursor-pointer rounded-xl bg-brand-blue px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-blue/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:opacity-50 motion-reduce:transition-none"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm font-bold text-rose-700 transition-colors hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:opacity-50 motion-reduce:transition-none"
          >
            {deleting ? (
              <>
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                <span>Deleting...</span>
              </>
            ) : (
              <span>Haan, delete karo</span>
            )}
          </button>
        </Modal>
      )}
    </main>
  );
}