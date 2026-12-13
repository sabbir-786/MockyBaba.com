import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { savePracticeAttempt } from "../services/examService";
import { syncUserLeaderboard } from "../services/leaderboardService";
import { formatClock, loadSession, saveSession } from "../utils/mockSession.js";

const OPTIONS = ["A", "B", "C", "D", "E"];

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

export default function PracticeGrading() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();

  const [session, setSession] = useState(() => loadSession());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showUngradedModal, setShowUngradedModal] = useState(false);

  // Lock body scroll so only the grading list scrolls
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    if (!session) {
      navigate("/practice/setup", { replace: true });
    }
  }, [session, navigate]);

  if (!session) return null;

  const { startQuestion, endQuestion, answers = {}, meta = {} } = session;
  const autoSubmitted = Boolean(location.state?.autoSubmitted);
  const isMains = String(meta.examLevel || "").toLowerCase() === "mains";

  // After an auto-submit the timer is over, so going back to edit is not allowed
  const sheetLocked =
    session.timerMode === "autosubmit" &&
    session.timeRemaining != null &&
    session.timeRemaining <= 0;

  const totalQuestions = Math.max(0, endQuestion - startQuestion + 1);
  const attemptedQs = [];
  for (let q = startQuestion; q <= endQuestion; q += 1) {
    if (answers[q]?.userAnswer) attemptedQs.push(q);
  }

  const unattemptedCount = Math.max(0, totalQuestions - attemptedQs.length);
  const gradedCount = attemptedQs.filter(
    (q) => answers[q]?.correctAnswer
  ).length;
  const ungradedCount = Math.max(0, attemptedQs.length - gradedCount);
  const progressPct =
    attemptedQs.length > 0
      ? Math.round((gradedCount / attemptedQs.length) * 100)
      : 100;

  const setActual = (q, opt) => {
    const prev = answers[q] || { userAnswer: null, correctAnswer: null };
    const next = {
      ...session,
      answers: {
        ...answers,
        [q]: {
          ...prev,
          correctAnswer: prev.correctAnswer === opt ? null : opt,
        },
      },
    };
    saveSession(next);
    setSession(next);
  };

  const scrollToQuestion = (q) => {
    const el = document.getElementById(`grade-row-${q}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const saveAndContinue = async () => {
    setShowUngradedModal(false);
    setSaving(true);
    setError("");
    try {
      const attemptId = await savePracticeAttempt(
        currentUser?.uid,
        session,
        session.attemptId || null
      );
      const next = { ...session, attemptId, savedAt: Date.now() };
      saveSession(next);
      setSession(next);

      // Runs in the background: a sync failure won't count as a save failure
      if (currentUser) {
        syncUserLeaderboard(currentUser).catch((err) => {
          console.error("Leaderboard sync failed:", err);
        });
      }

      navigate("/practice/result");
    } catch (err) {
      console.error("Failed to save practice attempt:", err);
      setError(
        "Result save nahi ho paya (internet ya Firestore rules check karo). Dobara try karo."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = () => {
    if (ungradedCount > 0) {
      setShowUngradedModal(true);
      return;
    }
    saveAndContinue();
  };

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#f6f8fc] font-sans text-slate-900 antialiased">
      {/* Steady Top Header */}
      <header className="z-40 shrink-0 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            {!sheetLocked && (
              <button
                type="button"
                onClick={() => navigate("/practice/sheet")}
                disabled={saving}
                aria-label="Back to Answer Sheet"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-[#354b9c]/30 hover:bg-[#ebf1fc] hover:text-[#354b9c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c] disabled:cursor-not-allowed disabled:opacity-50 sm:px-3 sm:text-sm"
              >
                <ArrowLeft size={15} aria-hidden="true" />
                <span className="hidden sm:inline">Sheet</span>
              </button>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-extrabold tracking-tight text-[#17295c] sm:text-base">
                  Select Actual Answers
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
                {meta.topicName ? `${meta.topicName} · ` : ""}
                Graded{" "}
                <strong className="font-semibold text-slate-800 tabular-nums">
                  {gradedCount}/{attemptedQs.length}
                </strong>{" "}
                attempted ({progressPct}%)
              </p>
            </div>
          </div>

          {/* Mobile/Tablet Compact Progress Pill */}
          <span className="shrink-0 rounded-xl border border-[#354b9c]/20 bg-[#ebf1fc] px-3 py-1.5 text-xs font-extrabold tabular-nums text-[#354b9c] lg:hidden">
            {progressPct}%
          </span>

          {/* Desktop Quick Context Pills */}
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
          aria-label="Grading progress"
        >
          <div
            className="h-full bg-[#1f8f8b] transition-all duration-300 motion-reduce:transition-none"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Main Steady Area: Only the Grading Rows Scroll */}
      <main className="mx-auto flex w-full max-w-6xl min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row lg:gap-8">
          {/* Desktop Left Steady Control Panel */}
          <aside className="hidden min-h-0 shrink-0 lg:flex lg:w-80 lg:flex-col lg:gap-4 xl:w-88">
            <div className="shrink-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
              {/* Navy Progress Banner */}
              <div className="bg-[#17295c] px-5 py-4 text-center text-white">
                <div className="flex items-center justify-between text-[11px] font-bold tracking-[0.12em] text-white/80 uppercase">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 size={13} aria-hidden="true" />
                    Answer Key
                  </span>
                  {session.timeSpent != null && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] tracking-normal text-white tabular-nums">
                      <Clock size={11} aria-hidden="true" />
                      {formatClock(session.timeSpent)}
                    </span>
                  )}
                </div>

                <div className="mt-2.5 text-5xl font-black tracking-tight tabular-nums">
                  {progressPct}%
                </div>
                <p className="mt-1 text-xs font-medium text-white/75">
                  {gradedCount} of {attemptedQs.length} attempted graded
                </p>
              </div>

              <div className="space-y-3.5 p-4">
                {/* Stats Grid */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-slate-100 bg-slate-50 px-2 py-2">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Graded
                    </p>
                    <p className="mt-0.5 text-lg font-extrabold text-[#354b9c] tabular-nums">
                      {gradedCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 px-2 py-2">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Left
                    </p>
                    <p className="mt-0.5 text-lg font-extrabold text-slate-800 tabular-nums">
                      {ungradedCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 px-2 py-2">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Skipped
                    </p>
                    <p className="mt-0.5 text-lg font-extrabold text-slate-400 tabular-nums">
                      {unattemptedCount}
                    </p>
                  </div>
                </div>

                {/* Save Error Alert (Desktop) */}
                {error && (
                  <div
                    role="alert"
                    className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
                  >
                    <div className="flex items-start gap-2 font-medium">
                      <AlertCircle
                        size={15}
                        className="mt-0.5 shrink-0 text-rose-600"
                        aria-hidden="true"
                      />
                      <span>{error}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate("/practice/result")}
                      className="inline-flex w-full cursor-pointer items-center justify-center rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100/60"
                    >
                      Save kiye bina result dekho
                    </button>
                  </div>
                )}

                {/* Finish CTA */}
                <button
                  type="button"
                  onClick={handleFinish}
                  disabled={saving}
                  aria-busy={saving}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1f8f8b] px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#197a77] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f8f8b] disabled:cursor-not-allowed disabled:opacity-65"
                >
                  {saving ? (
                    <>
                      <Loader2
                        size={16}
                        className="animate-spin"
                        aria-hidden="true"
                      />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={16} aria-hidden="true" />
                      <span>Finish &amp; View Results</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Quick-Jump Palette for Attempted Questions */}
            {attemptedQs.length > 0 && (
              <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
                <div className="mb-2.5 flex shrink-0 items-center justify-between">
                  <span className="text-xs font-extrabold tracking-wide text-slate-700 uppercase">
                    Attempted Palette
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400">
                    Tap to jump
                  </span>
                </div>
                <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-6 gap-1.5 overflow-y-auto pr-0.5">
                  {attemptedQs.map((q) => {
                    const isGraded = Boolean(answers[q]?.correctAnswer);
                    return (
                      <button
                        key={q}
                        type="button"
                        onClick={() => scrollToQuestion(q)}
                        className={`flex h-8 cursor-pointer items-center justify-center rounded-lg border text-xs font-bold tabular-nums transition-colors ${
                          isGraded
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
            )}
          </aside>

          {/* Right Side: Steady Alerts + Scrollable Grading OMR Sheet */}
          <section className="flex min-h-0 w-full min-w-0 flex-1 flex-col gap-3">
            {autoSubmitted && (
              <div
                role="status"
                className="flex shrink-0 items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900 sm:text-sm"
              >
                <Clock
                  size={16}
                  className="shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <span>Time up! Aapke answers auto-submit ho gaye.</span>
              </div>
            )}

            {/* Mobile/Tablet Save Error Alert */}
            {error && (
              <div
                role="alert"
                className="shrink-0 space-y-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 lg:hidden"
              >
                <div className="flex items-start gap-2 font-medium">
                  <AlertCircle
                    size={16}
                    className="mt-0.5 shrink-0 text-rose-600"
                    aria-hidden="true"
                  />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/practice/result")}
                  className="inline-flex cursor-pointer items-center rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100/60"
                >
                  Save kiye bina result dekho
                </button>
              </div>
            )}

            {/* Steady Card Wrapper + Scrollable Rows */}
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
              {/* Steady Column Header */}
              <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-2.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase sm:px-6">
                <span className="w-12 sm:w-14">Q. No</span>
                <span className="flex-1 text-center">
                  Tap actual answer from your book&apos;s answer key
                </span>
              </div>

              {/* Scrollable Question Rows */}
              <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
                {Array.from({ length: totalQuestions }, (_, i) => {
                  const q = startQuestion + i;
                  const data = answers[q];
                  const userAns = data?.userAnswer || null;
                  const actualAns = data?.correctAnswer || null;

                  if (!userAns) {
                    return (
                      <div
                        key={q}
                        id={`grade-row-${q}`}
                        className="flex items-center justify-between gap-4 bg-slate-50/40 px-4 py-3 text-slate-400 sm:px-6"
                      >
                        <div className="flex w-12 shrink-0 items-center gap-1.5 sm:w-14">
                          <span
                            className="size-1.5 rounded-full bg-slate-200"
                            aria-hidden="true"
                          />
                          <span className="text-sm font-bold tabular-nums sm:text-base">
                            {q}
                          </span>
                        </div>
                        <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-400">
                          Unattempted
                        </span>
                      </div>
                    );
                  }

                  const isGraded = Boolean(actualAns);

                  return (
                    <div
                      key={q}
                      id={`grade-row-${q}`}
                      className={`flex items-center gap-4 px-4 py-3.5 transition-colors sm:gap-6 sm:px-6 sm:py-4 ${
                        isGraded
                          ? "bg-[#ebf1fc]/45"
                          : "bg-white hover:bg-slate-50/60"
                      }`}
                    >
                      <div className="flex w-12 shrink-0 items-center gap-1.5 sm:w-14">
                        <span
                          className={`size-1.5 rounded-full ${
                            isGraded ? "bg-[#1f8f8b]" : "bg-slate-200"
                          }`}
                          aria-hidden="true"
                        />
                        <span
                          className={`text-sm font-extrabold tabular-nums sm:text-base ${
                            isGraded ? "text-[#354b9c]" : "text-slate-800"
                          }`}
                        >
                          {q}
                        </span>
                      </div>

                      <div
                        className="grid flex-1 grid-cols-5 place-items-center gap-3 sm:gap-6 md:gap-8"
                        role="group"
                        aria-label={`Actual answer for Question ${q}`}
                      >
                        {OPTIONS.map((opt) => {
                          const selected = actualAns === opt;

                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={saving}
                              aria-pressed={selected}
                              onClick={() => setActual(q, opt)}
                              className={`flex size-10 cursor-pointer items-center justify-center rounded-full border-2 text-sm font-extrabold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c] active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 sm:size-11 ${
                                selected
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
              {gradedCount} of {attemptedQs.length} graded
            </p>
            <p className="truncate">
              {ungradedCount === 0
                ? "Ready to view final results"
                : `${ungradedCount} left ungraded`}
            </p>
          </div>

          <button
            type="button"
            onClick={handleFinish}
            disabled={saving}
            aria-busy={saving}
            className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-[#1f8f8b] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#197a77] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f8f8b] disabled:cursor-not-allowed disabled:opacity-65"
          >
            {saving ? (
              <>
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Finish &amp; Results</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Ungraded Questions Confirmation Modal */}
      {showUngradedModal && (
        <Modal
          titleId="ungraded-title"
          title="Kuch questions ungraded hain"
          message={`${ungradedCount} question ka actual answer select nahi kiya. Ye attempted me count honge par correct me nahi, isliye accuracy kam ho sakti hai.`}
          icon={AlertTriangle}
          iconClass="bg-amber-100 text-amber-700"
        >
          <button
            type="button"
            autoFocus
            onClick={() => setShowUngradedModal(false)}
            className="cursor-pointer rounded-xl bg-[#354b9c] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#2c3f85]"
          >
            Wapas jaake grade karo
          </button>
          <button
            type="button"
            onClick={saveAndContinue}
            className="cursor-pointer rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Continue anyway
          </button>
        </Modal>
      )}
    </div>
  );
}