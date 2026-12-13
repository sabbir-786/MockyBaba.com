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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17295c]/45 px-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl shadow-slate-900/15"
      >
        <div
          className={`mx-auto flex size-12 items-center justify-center rounded-2xl ${iconClass}`}
        >
          <Icon size={22} aria-hidden="true" />
        </div>
        <h2
          id={titleId}
          className="mt-3.5 text-lg font-extrabold tracking-tight text-slate-900"
        >
          {title}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
          {message}
        </p>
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

  // Lock body scroll so only the OMR option list scrolls
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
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

  const scrollToQuestion = (q) => {
    const el = document.getElementById(`q-row-${q}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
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
    navigate("/practice/grading", { replace: true });
  };

  const questionNumbers = [];
  for (let q = startQuestion; q <= endQuestion; q += 1) {
    questionNumbers.push(q);
  }

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#f6f8fc] font-sans text-slate-900 antialiased">
      {/* Steady Top Header */}
      <header className="z-40 shrink-0 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setShowLeaveModal(true)}
              aria-label="Back to setup"
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-[#354b9c]/30 hover:bg-[#ebf1fc] hover:text-[#354b9c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c] sm:px-3 sm:text-sm"
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span className="hidden sm:inline">Exit</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-extrabold tracking-tight text-[#17295c] sm:text-base">
                  {meta.topicName || "OMR Practice Sheet"}
                </h1>
                {meta.examLevel && (
                  <span
                    className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-[0.12em] sm:inline-flex ${
                      isMains
                        ? "bg-teal-50 text-[#1f8f8b]"
                        : "bg-[#ebf1fc] text-[#354b9c]"
                    }`}
                  >
                    {isMains ? "MAINS" : "PRELIMS"}
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-slate-500">
                Q{startQuestion}–Q{endQuestion} ·{" "}
                <strong className="font-semibold text-slate-800 tabular-nums">
                  {answeredCount}/{total}
                </strong>{" "}
                marked ({progressPct}%)
              </p>
            </div>
          </div>

          {/* Mobile/Tablet Compact Timer Controls */}
          <div className="flex shrink-0 items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setPaused(true)}
              aria-label="Pause timer"
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-rose-600 px-2.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 sm:px-3 sm:text-sm"
            >
              <Pause size={15} aria-hidden="true" />
              <span className="hidden sm:inline">Pause</span>
            </button>

            <div
              role="timer"
              aria-live="off"
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold tabular-nums sm:text-sm ${
                !limited
                  ? "border-slate-200 bg-slate-50 text-[#17295c]"
                  : overtime
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : "border-[#354b9c]/20 bg-[#ebf1fc] text-[#354b9c]"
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
                  className={`shrink-0 ${limited ? "text-[#354b9c]" : "text-slate-400"}`}
                  aria-hidden="true"
                />
              )}
              <span>{formatClock(clockSeconds)}</span>
            </div>
          </div>

          {/* Desktop Quick Status Pill */}
          <div className="hidden items-center gap-2 lg:flex">
            {meta.bookName && (
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
                Book: <strong className="text-slate-900">{meta.bookName}</strong>
              </span>
            )}
            {meta.setName && (
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
                Set: <strong className="text-slate-900">{meta.setName}</strong>
              </span>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div
          className="h-1 w-full bg-slate-100"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Questions answered progress"
        >
          <div
            className="h-full bg-[#1f8f8b] transition-all duration-300 motion-reduce:transition-none"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Main Steady Area: Only the OMR Option List Scrolls */}
      <main className="mx-auto flex w-full max-w-6xl min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex min-h-0 flex-1 flex-col gap-5 lg:flex-row lg:gap-8">
          {/* Desktop Left Steady Control Panel */}
          <aside className="hidden min-h-0 shrink-0 lg:flex lg:w-80 lg:flex-col lg:gap-4 xl:w-88">
            {/* Timer Card */}
            <div
              className={`shrink-0 overflow-hidden rounded-2xl border shadow-sm transition-colors ${
                overtime
                  ? "border-rose-200 bg-rose-50/70"
                  : "border-slate-200/90 bg-white"
              }`}
            >
              {/* Navy / Overtime Clock Display */}
              <div
                className={`px-5 py-5 text-center ${
                  overtime
                    ? "bg-rose-600 text-white"
                    : "bg-[#17295c] text-white"
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold tracking-[0.12em] uppercase text-white/80">
                  <span className="inline-flex items-center gap-1.5">
                    {overtime ? (
                      <AlertTriangle size={13} aria-hidden="true" />
                    ) : (
                      <Clock size={13} aria-hidden="true" />
                    )}
                    {timerLabel}
                  </span>
                  {session.timerMode === "autosubmit" && limited && (
                    <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] tracking-normal text-white">
                      Auto-submit
                    </span>
                  )}
                </div>

                <div
                  role="timer"
                  aria-live="off"
                  className="mt-3 text-5xl font-black tracking-tight tabular-nums"
                >
                  {formatClock(clockSeconds)}
                </div>
              </div>

              <div className="p-4">
                {/* Stats */}
                <div className="grid grid-cols-2 gap-2.5 text-center">
                  <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Marked
                    </p>
                    <p className="mt-0.5 text-xl font-extrabold text-[#354b9c] tabular-nums">
                      {answeredCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Remaining
                    </p>
                    <p className="mt-0.5 text-xl font-extrabold text-slate-800 tabular-nums">
                      {unansweredCount}
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-3.5 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setPaused(true)}
                    aria-label="Pause timer"
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
                  >
                    <Pause size={15} aria-hidden="true" />
                    <span>Pause Timer</span>
                  </button>

                  <button
                    type="button"
                    onClick={submit}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1f8f8b] px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#197a77] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f8f8b]"
                  >
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>Submit &amp; Grade</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Quick-Jump Question Palette */}
            <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
              <div className="mb-2.5 flex shrink-0 items-center justify-between">
                <span className="text-xs font-extrabold tracking-wide text-slate-700 uppercase">
                  Question Palette
                </span>
                <span className="text-[11px] font-semibold text-slate-400">
                  Tap to jump
                </span>
              </div>
              <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-6 gap-1.5 overflow-y-auto pr-0.5">
                {questionNumbers.map((q) => {
                  const isAnswered = Boolean(answers[q]?.userAnswer);
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => scrollToQuestion(q)}
                      className={`flex h-8 cursor-pointer items-center justify-center rounded-lg border text-xs font-bold tabular-nums transition-colors ${
                        isAnswered
                          ? "border-[#354b9c] bg-[#354b9c] text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:border-[#354b9c]/40 hover:bg-[#ebf1fc] hover:text-[#354b9c]"
                      }`}
                    >
                      {q}
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Right Side: Steady Card Wrapper + Scrollable OMR Options Field */}
          <section className="flex min-h-0 w-full min-w-0 flex-1 flex-col">
            {/* Mobile Book/Set pills */}
            {(meta.bookName || meta.setName) && (
              <div className="mb-3 flex shrink-0 flex-wrap items-center gap-2 text-xs font-medium text-slate-500 lg:hidden">
                {meta.bookName && (
                  <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                    Book: <strong className="text-slate-900">{meta.bookName}</strong>
                  </span>
                )}
                {meta.setName && (
                  <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                    Set: <strong className="text-slate-900">{meta.setName}</strong>
                  </span>
                )}
              </div>
            )}

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
              {/* Steady OMR Column Header */}
              <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-2.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase sm:px-6">
                <span className="w-12 sm:w-14">Q. No</span>
                <span className="flex-1 text-center">
                  Tap an option to mark · Tap again to clear
                </span>
              </div>

              {/* Scrollable OMR Option Rows */}
              <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
                {questionNumbers.map((q) => {
                  const selected = answers[q]?.userAnswer || null;
                  const isAnswered = Boolean(selected);

                  return (
                    <div
                      key={q}
                      id={`q-row-${q}`}
                      className={`flex items-center gap-4 px-4 py-3.5 transition-colors sm:gap-6 sm:px-6 sm:py-4 ${
                        isAnswered
                          ? "bg-[#ebf1fc]/45"
                          : "bg-white hover:bg-slate-50/60"
                      }`}
                    >
                      <div className="flex w-12 shrink-0 items-center gap-1.5 sm:w-14">
                        <span
                          className={`size-1.5 rounded-full ${
                            isAnswered ? "bg-[#1f8f8b]" : "bg-slate-200"
                          }`}
                          aria-hidden="true"
                        />
                        <span
                          className={`text-sm font-extrabold tabular-nums sm:text-base ${
                            isAnswered ? "text-[#354b9c]" : "text-slate-800"
                          }`}
                        >
                          {q}
                        </span>
                      </div>

                      <div
                        className="grid flex-1 grid-cols-5 place-items-center gap-3 sm:gap-6 md:gap-8"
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
                              className={`flex size-10 cursor-pointer items-center justify-center rounded-full border-2 text-sm font-extrabold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c] active:scale-95 sm:size-11 ${
                                active
                                  ? "border-[#354b9c] bg-[#354b9c] text-white shadow-sm shadow-[#354b9c]/25"
                                  : "border-slate-200 bg-white text-slate-600 hover:border-[#354b9c]/50 hover:bg-[#ebf1fc] hover:text-[#354b9c]"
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
            </div>
          </section>
        </div>
      </main>

      {/* Mobile/Tablet Steady Bottom Submit Bar */}
      <div className="z-30 shrink-0 border-t border-slate-200/80 bg-white/95 backdrop-blur-md lg:hidden">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0 text-xs text-slate-500">
            <p className="font-bold text-slate-900 tabular-nums">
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
            className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-[#1f8f8b] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#197a77] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f8f8b]"
          >
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>Submit &amp; Grade</span>
          </button>
        </div>
      </div>

      {/* Pause Popup */}
      {paused && !showLeaveModal && (
        <Modal
          titleId="pause-title"
          title="Practice paused"
          message={`Timer ruka hua hai: ${formatClock(clockSeconds)}. Marked: ${answeredCount}/${total}.`}
          icon={Pause}
          iconClass="bg-rose-100 text-rose-700"
        >
          <button
            type="button"
            autoFocus
            onClick={() => setPaused(false)}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#354b9c] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#2c3f85]"
          >
            <Play size={16} aria-hidden="true" />
            <span>Resume Practice</span>
          </button>
          <button
            type="button"
            onClick={() => setShowLeaveModal(true)}
            className="cursor-pointer rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Practice chhodo
          </button>
        </Modal>
      )}

      {/* Leave Warning Popup */}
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
            className="cursor-pointer rounded-xl bg-[#354b9c] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#2c3f85]"
          >
            Nahi, yahin raho
          </button>
          <button
            type="button"
            onClick={leavePractice}
            className="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm font-bold text-rose-700 transition-colors hover:bg-rose-100"
          >
            Haan, delete karke wapas jao
          </button>
        </Modal>
      )}
    </div>
  );
}