import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Pause,
  Play,
} from "lucide-react";
import {
  clearSession,
  formatClock,
  loadSession,
  saveSession,
} from "../utils/mockSession.js";

const OPTIONS = ["A", "B", "C", "D", "E"];
const BACK_GUARD = "practiceSheetGuard";

const isTimeUp = (s) =>
  s.timerMode === "autosubmit" &&
  s.timeRemaining != null &&
  s.timeRemaining <= 0;

// sheetOpen stays true unless the sheet was submitted. So if it is still true
// on load, the sheet was closed or refreshed in between: start it paused.
const restoreSession = () => {
  const saved = loadSession();
  return saved?.sheetOpen ? { ...saved, paused: true } : saved;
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

export default function PracticeSheet() {
  const navigate = useNavigate();
  const [session, setSession] = useState(restoreSession);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const sessionRef = useRef(session);
  const finishedRef = useRef(false);
  const hasSession = Boolean(session);
  const paused = Boolean(session?.paused);
  // Timer is stopped while paused or while the leave warning is open
  const stopped = paused || showLeaveModal;

  const commit = useCallback((next) => {
    sessionRef.current = next;
    saveSession(next);
    setSession(next);
  }, []);

  // No session (refresh after clearing, direct URL) -> back to setup
  useEffect(() => {
    if (!hasSession) navigate("/practice/setup", { replace: true });
  }, [hasSession, navigate]);

  // Mark the sheet as open. If auto-submit time is already over, don't reopen it.
  useEffect(() => {
    if (!hasSession) return;
    const cur = sessionRef.current;
    if (isTimeUp(cur)) {
      finishedRef.current = true;
      commit({ ...cur, paused: false, sheetOpen: false });
      navigate("/practice/grading", {
        replace: true,
        state: { autoSubmitted: true },
      });
      return;
    }
    commit({ ...cur, sheetOpen: true });
  }, [hasSession, commit, navigate]);

  // Browser/tab close (or refresh): save the sheet as paused
  useEffect(() => {
    if (!hasSession) return undefined;
    const pauseOnExit = () => {
      if (finishedRef.current) return;
      commit({ ...sessionRef.current, paused: true });
    };
    window.addEventListener("pagehide", pauseOnExit);
    return () => window.removeEventListener("pagehide", pauseOnExit);
  }, [hasSession, commit]);

  // Browser/phone Back button: stay on the sheet and show the warning
  useEffect(() => {
    if (!hasSession) return undefined;
    const addGuard = () =>
      window.history.pushState(
        { ...window.history.state, [BACK_GUARD]: true },
        ""
      );

    if (!window.history.state?.[BACK_GUARD]) addGuard();

    const handlePopState = () => {
      if (finishedRef.current) return;
      addGuard();
      setShowLeaveModal(true);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [hasSession]);

  // Timer: counts real elapsed seconds so background tab throttling stays accurate
  useEffect(() => {
    if (!hasSession || stopped) return undefined;
    let last = Date.now();

    const id = setInterval(() => {
      if (finishedRef.current) return;

      const now = Date.now();
      const delta = Math.floor((now - last) / 1000);
      if (delta <= 0) return;
      last += delta * 1000;

      const cur = sessionRef.current;
      const next = { ...cur, timeSpent: (cur.timeSpent || 0) + delta };
      if (cur.timeRemaining != null) {
        next.timeRemaining = cur.timeRemaining - delta;
      }
      commit(next);

      if (isTimeUp(next)) {
        finishedRef.current = true;
        commit({ ...next, paused: false, sheetOpen: false });
        navigate("/practice/grading", {
          replace: true,
          state: { autoSubmitted: true },
        });
      }
    }, 1000);

    return () => clearInterval(id);
  }, [hasSession, stopped, commit, navigate]);

  if (!session) return null;

  const { startQuestion, endQuestion, answers = {}, meta = {} } = session;
  const total = Math.max(0, endQuestion - startQuestion + 1);
  const answeredCount = Object.values(answers).filter(
    (a) => a?.userAnswer
  ).length;
  const unansweredCount = Math.max(0, total - answeredCount);
  const progressPct = total > 0 ? Math.round((answeredCount / total) * 100) : 0;

  const limited = session.timeLimitMins > 0;
  const clockSeconds = limited ? session.timeRemaining : session.timeSpent;
  const overtime = limited && session.timeRemaining < 0;
  const isMains = String(meta.examLevel || "").toLowerCase() === "mains";
  const timerLabel = !limited
    ? "Time Elapsed"
    : overtime
      ? "Overtime"
      : "Time Remaining";

  const setPaused = (value) => {
    commit({ ...sessionRef.current, paused: value });
  };

  const setAnswer = (q, opt) => {
    if (stopped) return;
    const cur = sessionRef.current;
    const prev = cur.answers?.[q] || { userAnswer: null, correctAnswer: null };
    const nextAnswer = {
      ...prev,
      userAnswer: prev.userAnswer === opt ? null : opt,
    };
    commit({ ...cur, answers: { ...cur.answers, [q]: nextAnswer } });
  };

  const leavePractice = () => {
    finishedRef.current = true;
    clearSession();
    navigate("/practice/setup", { replace: true });
  };

  const submit = () => {
    if (stopped) return;
    finishedRef.current = true;
    commit({ ...sessionRef.current, paused: false, sheetOpen: false });
    // replace removes the extra Back-guard entry from history
    navigate("/practice/grading", { replace: true });
  };

  const questionNumbers = [];
  for (let q = startQuestion; q <= endQuestion; q += 1) {
    questionNumbers.push(q);
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-brand-bg font-sans text-brand-navy antialiased">
      {/* Sticky Light Header */}
      <header className="sticky top-0 z-40 border-b border-brand-navy/10 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setShowLeaveModal(true)}
              aria-label="Back to setup"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-brand-navy/10 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-brand-blue/30 hover:bg-brand-soft hover:text-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none sm:px-3 sm:text-sm"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span className="hidden sm:inline">Back</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-extrabold tracking-tight text-brand-navy sm:text-base">
                  {meta.topicName || "OMR Practice Sheet"}
                </h1>
                {meta.examLevel && (
                  <span
                    className={`hidden shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-[0.12em] sm:inline-flex ${
                      isMains
                        ? "border-violet-200 bg-violet-50 text-violet-700"
                        : "border-brand-blue/20 bg-brand-soft text-brand-blue"
                    }`}
                  >
                    {isMains ? "MAINS" : "PRELIMS"}
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-slate-500">
                Q{startQuestion}–Q{endQuestion} · Marked{" "}
                <strong className="font-semibold text-brand-navy">
                  {answeredCount}/{total}
                </strong>
              </p>
            </div>
          </div>

          {/* Mobile/Tablet Compact Timer Controls (hidden on lg+ where Big Clock is on the left) */}
          <div className="flex shrink-0 items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setPaused(true)}
              aria-label="Pause timer"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-brand-navy/10 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 motion-reduce:transition-none sm:px-3 sm:text-sm"
            >
              <Pause size={16} aria-hidden="true" />
              <span className="hidden sm:inline">Pause</span>
            </button>

            <div
              role="timer"
              aria-live="off"
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold tabular-nums shadow-2xs sm:text-sm ${
                !limited
                  ? "border-brand-navy/10 bg-brand-bg text-brand-navy"
                  : overtime
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : "border-brand-blue/20 bg-brand-soft text-brand-blue"
              }`}
            >
              {overtime ? (
                <AlertTriangle
                  size={15}
                  className="shrink-0 text-rose-600"
                  aria-hidden="true"
                />
              ) : (
                <Clock
                  size={15}
                  className={`shrink-0 ${limited ? "text-brand-blue" : "text-slate-400"}`}
                  aria-hidden="true"
                />
              )}
              <span>{formatClock(clockSeconds)}</span>
            </div>
          </div>
        </div>

        {/* Thin Progress Bar */}
        <div
          className="h-1 w-full bg-brand-soft"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Questions answered progress"
        >
          <div
            className="h-full bg-linear-to-r from-brand-blue to-violet-500 transition-all duration-300 motion-reduce:transition-none"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Main Content: Left Big Sticky Timer + Right Vertical OMR List */}
      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 pb-28 pt-5 sm:px-6 sm:pt-6 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-10">
          {/* Left Side: Big Sticky Timer Clock (Desktop) */}
          <aside className="hidden shrink-0 lg:sticky lg:top-24 lg:block lg:w-80 xl:w-96">
            <div
              className={`rounded-3xl border p-6 shadow-sm transition-colors ${
                overtime
                  ? "border-rose-200 bg-rose-50/70"
                  : "border-brand-navy/10 bg-white"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-bold tracking-[0.14em] uppercase ${
                    overtime
                      ? "text-rose-600"
                      : limited
                        ? "text-brand-blue"
                        : "text-slate-500"
                  }`}
                >
                  {overtime ? (
                    <AlertTriangle size={14} aria-hidden="true" />
                  ) : (
                    <Clock size={14} aria-hidden="true" />
                  )}
                  {timerLabel}
                </span>

                {session.timerMode === "autosubmit" && limited && (
                  <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[10px] font-bold text-brand-blue">
                    Auto-submit
                  </span>
                )}
              </div>

              {/* Big Digital Clock */}
              <div
                role="timer"
                aria-live="off"
                className={`mt-4 rounded-2xl border px-4 py-6 text-center font-black tracking-tight tabular-nums ${
                  !limited
                    ? "border-brand-navy/10 bg-brand-bg text-brand-navy"
                    : overtime
                      ? "border-rose-200 bg-white text-rose-700"
                      : "border-brand-blue/15 bg-brand-soft/60 text-brand-blue"
                }`}
              >
                <span className="text-5xl xl:text-6xl">
                  {formatClock(clockSeconds)}
                </span>
              </div>

              {/* Pause Button */}
              <button
                type="button"
                onClick={() => setPaused(true)}
                aria-label="Pause timer"
                className="mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-brand-navy/10 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-2xs transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 motion-reduce:transition-none"
              >
                <Pause size={16} aria-hidden="true" />
                <span>Pause Timer</span>
              </button>

              {/* Progress Summary */}
              <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-brand-navy/10 pt-5 text-center">
                <div className="rounded-2xl bg-brand-bg px-3 py-2.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Marked
                  </p>
                  <p className="mt-0.5 text-xl font-extrabold text-brand-blue tabular-nums">
                    {answeredCount}
                  </p>
                </div>
                <div className="rounded-2xl bg-brand-bg px-3 py-2.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Left
                  </p>
                  <p className="mt-0.5 text-xl font-extrabold text-brand-navy tabular-nums">
                    {unansweredCount}
                  </p>
                </div>
              </div>

              {/* Optional Book / Set Context */}
              {(meta.bookName || meta.setName) && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-brand-navy/10 pt-4 text-xs font-medium text-slate-500">
                  {meta.bookName && (
                    <span className="rounded-full border border-brand-navy/10 bg-brand-bg px-3 py-1">
                      Book:{" "}
                      <strong className="text-brand-navy">{meta.bookName}</strong>
                    </span>
                  )}
                  {meta.setName && (
                    <span className="rounded-full border border-brand-navy/10 bg-brand-bg px-3 py-1">
                      Set:{" "}
                      <strong className="text-brand-navy">{meta.setName}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          </aside>

          {/* Right Side: Strictly Vertical Number-Wise OMR Rows */}
          <section className="w-full max-w-2xl min-w-0 flex-1">
            {/* Book / Set Context on Mobile/Tablet */}
            {(meta.bookName || meta.setName) && (
              <div className="mb-4 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 lg:hidden">
                {meta.bookName && (
                  <span className="rounded-full border border-brand-navy/10 bg-white px-3 py-1">
                    Book:{" "}
                    <strong className="text-brand-navy">{meta.bookName}</strong>
                  </span>
                )}
                {meta.setName && (
                  <span className="rounded-full border border-brand-navy/10 bg-white px-3 py-1">
                    Set:{" "}
                    <strong className="text-brand-navy">{meta.setName}</strong>
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              {questionNumbers.map((q) => {
                const selected = answers[q]?.userAnswer || null;
                const isAnswered = Boolean(selected);

                return (
                  <div
                    key={q}
                    className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 shadow-2xs transition-colors motion-reduce:transition-none sm:px-5 sm:py-3.5 ${
                      isAnswered
                        ? "border-brand-blue/30 bg-brand-soft/50"
                        : "border-brand-navy/10 bg-white"
                    }`}
                  >
                    <span
                      className={`w-12 shrink-0 text-sm font-extrabold tabular-nums sm:w-14 sm:text-base ${
                        isAnswered ? "text-brand-blue" : "text-brand-navy"
                      }`}
                    >
                      Q{q}.
                    </span>

                    <div
                      className="grid flex-1 grid-cols-5 gap-2 sm:gap-3"
                      role="group"
                      aria-label={`Options for Question ${q}`}
                    >
                      {OPTIONS.map((opt) => {
                        const active = selected === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setAnswer(q, opt)}
                            className={`flex h-10 w-full cursor-pointer items-center justify-center rounded-xl border text-sm font-bold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue active:scale-95 motion-reduce:transition-none sm:h-11 ${
                              active
                                ? "border-brand-blue bg-brand-blue text-white shadow-sm shadow-brand-blue/20"
                                : "border-brand-navy/10 bg-brand-bg text-slate-700 hover:border-brand-blue/40 hover:bg-brand-soft hover:text-brand-blue"
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </main>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-brand-navy/10 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="min-w-0 text-xs text-slate-500">
            <p className="font-bold text-brand-navy">
              {answeredCount} of {total} marked
            </p>
            <p className="truncate">
              {unansweredCount === 0
                ? "All questions answered"
                : `${unansweredCount} left unattempted`}
            </p>
          </div>

          <button
            type="button"
            onClick={submit}
            className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-brand-blue px-5 py-3 text-sm font-bold text-white shadow-sm shadow-brand-blue/20 transition-colors hover:bg-brand-blue/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none"
          >
            <CheckCircle2 size={17} aria-hidden="true" />
            <span>Submit &amp; Grade</span>
          </button>
        </div>
      </div>

      {/* Pause popup */}
      {paused && !showLeaveModal && (
        <Modal
          titleId="pause-title"
          title="Practice paused"
          message={`Timer ruka hua hai: ${formatClock(clockSeconds)}. Marked: ${answeredCount}/${total}.`}
          icon={Pause}
          iconClass="bg-amber-100 text-amber-700"
        >
          <button
            type="button"
            autoFocus
            onClick={() => setPaused(false)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-blue px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-blue/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none"
          >
            <Play size={16} aria-hidden="true" />
            <span>Resume</span>
          </button>
          <button
            type="button"
            onClick={() => setShowLeaveModal(true)}
            className="rounded-xl border border-brand-navy/10 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-brand-bg motion-reduce:transition-none"
          >
            Practice chhodo
          </button>
        </Modal>
      )}

      {/* Leave warning popup */}
      {showLeaveModal && (
        <Modal
          titleId="leave-title"
          title="Warning: Practice chhodni hai?"
          message={`Wapas jaoge to ye practice delete ho jayegi: ${answeredCount} marked answers aur timer. Ye wapas nahi aayega.`}
          icon={AlertTriangle}
          iconClass="bg-rose-100 text-rose-700"
        >
          <button
            type="button"
            autoFocus
            onClick={() => setShowLeaveModal(false)}
            className="rounded-xl bg-brand-blue px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-blue/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none"
          >
            Nahi, yahin raho
          </button>
          <button
            type="button"
            onClick={leavePractice}
            className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm font-bold text-rose-700 transition-colors hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 motion-reduce:transition-none"
          >
            Haan, delete karke wapas jao
          </button>
        </Modal>
      )}
    </div>
  );
}