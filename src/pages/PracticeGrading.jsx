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

const TRACK_KEY = "bankExamTrack"; // same key as the Clerk/PO switch

const readLastTrack = () => {
  try {
    return localStorage.getItem(TRACK_KEY) || "";
  } catch {
    return "";
  }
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

export default function PracticeGrading() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();

  const [session, setSession] = useState(() => loadSession());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showUngradedModal, setShowUngradedModal] = useState(false);
  const [lastTrack, setLastTrack] = useState(readLastTrack);

  useEffect(() => {
    if (!session) {
      navigate("/practice/setup", { replace: true });
    }
  }, [session, navigate]);

  if (!session) return null;

  const { startQuestion, endQuestion, answers = {}, meta = {} } = session;
  const autoSubmitted = Boolean(location.state?.autoSubmitted);
  const isMains = String(meta.examLevel || "").toLowerCase() === "mains";
  const track = meta.track || lastTrack; // "clerk" | "po" | ""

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

  const chooseTrack = (value) => {
    const next = { ...session, meta: { ...meta, track: value } };
    saveSession(next);
    setSession(next);
    setLastTrack(value);
    setError("");
    try {
      localStorage.setItem(TRACK_KEY, value);
    } catch {
      // storage blocked: the choice still applies to this test
    }
  };

  const saveAndContinue = async () => {
    setShowUngradedModal(false);
    setSaving(true);
    setError("");
    try {
      const tracked = { ...session, meta: { ...meta, track } };
      const attemptId = await savePracticeAttempt(
        currentUser?.uid,
        tracked,
        session.attemptId || null
      );
      const next = { ...tracked, attemptId, savedAt: Date.now() };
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
    if (!track) {
      setError("Pehle Clerk ya PO select karo.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (ungradedCount > 0) {
      setShowUngradedModal(true);
      return;
    }
    saveAndContinue();
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-brand-bg font-sans text-brand-navy antialiased">
      {/* Sticky Light Header */}
      <header className="sticky top-0 z-40 border-b border-brand-navy/10 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            {!sheetLocked && (
              <button
                type="button"
                onClick={() => navigate("/practice/sheet")}
                disabled={saving}
                aria-label="Back to Answer Sheet"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-brand-navy/10 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-brand-blue/30 hover:bg-brand-soft hover:text-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none sm:px-3 sm:text-sm"
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span className="hidden sm:inline">Sheet</span>
              </button>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-extrabold tracking-tight text-brand-navy sm:text-base">
                  Select Actual Answers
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
                {meta.topicName ? `${meta.topicName} · ` : ""}
                Graded{" "}
                <strong className="font-semibold text-brand-navy">
                  {gradedCount}/{attemptedQs.length}
                </strong>{" "}
                attempted
              </p>
            </div>
          </div>

          {/* Mobile/Tablet Compact Progress Pill */}
          <span className="shrink-0 rounded-xl border border-brand-blue/20 bg-brand-soft px-3 py-1.5 text-xs font-extrabold tabular-nums text-brand-blue shadow-2xs lg:hidden">
            {progressPct}%
          </span>
        </div>

        {/* Thin Brand Progress Bar */}
        <div
          className="h-1 w-full bg-brand-soft"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Grading progress"
        >
          <div
            className="h-full bg-linear-to-r from-brand-blue to-violet-500 transition-all duration-300 motion-reduce:transition-none"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Main Content: Left Sticky Setup-Style Panel + Right Vertical OMR List */}
      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 pb-28 pt-5 sm:px-6 sm:pt-6 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-10">
          {/* Left Side: Sticky Grading Summary Card (Desktop) */}
          <aside className="hidden shrink-0 lg:sticky lg:top-24 lg:block lg:w-80 xl:w-96">
            <div className="rounded-3xl border border-brand-navy/10 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-[0.14em] text-brand-blue uppercase">
                  <CheckCircle2 size={14} aria-hidden="true" />
                  Answer Key Grading
                </span>
                {session.timeSpent != null && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-brand-navy/10 bg-brand-bg px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-brand-navy">
                    <Clock size={12} className="text-slate-400" aria-hidden="true" />
                    {formatClock(session.timeSpent)}
                  </span>
                )}
              </div>

              {/* Big Brand Readout */}
              <div className="mt-4 rounded-2xl border border-brand-blue/15 bg-brand-soft/60 px-4 py-6 text-center">
                <span className="block text-5xl font-black tracking-tight text-brand-blue tabular-nums xl:text-6xl">
                  {progressPct}%
                </span>
                <p className="mt-1.5 text-xs font-semibold text-brand-navy/70">
                  {gradedCount} of {attemptedQs.length} attempted graded
                </p>
              </div>

              {/* Stats Grid */}
              <div className="mt-5 grid grid-cols-3 gap-2 border-t border-brand-navy/10 pt-5 text-center">
                <div className="rounded-2xl bg-brand-bg px-2 py-2.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Graded
                  </p>
                  <p className="mt-0.5 text-lg font-extrabold text-brand-blue tabular-nums">
                    {gradedCount}
                  </p>
                </div>
                <div className="rounded-2xl bg-brand-bg px-2 py-2.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Left
                  </p>
                  <p className="mt-0.5 text-lg font-extrabold text-brand-navy tabular-nums">
                    {ungradedCount}
                  </p>
                </div>
                <div className="rounded-2xl bg-brand-bg px-2 py-2.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Skipped
                  </p>
                  <p className="mt-0.5 text-lg font-extrabold text-slate-400 tabular-nums">
                    {unattemptedCount}
                  </p>
                </div>
              </div>

              <p className="mt-4 text-xs leading-relaxed text-slate-500">
                Tap the correct answer from your book&apos;s answer key for each
                attempted question.
              </p>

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

          {/* Right Side: Strictly Vertical Number-Wise Grading Rows */}
          <section className="w-full max-w-2xl min-w-0 flex-1">
            {autoSubmitted && (
              <div
                role="status"
                className="mb-4 flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
              >
                <Clock
                  size={17}
                  className="shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <span>Time up! Aapke answers auto-submit ho gaye.</span>
              </div>
            )}

            {/* Which exam this test is saved under */}
            <div className="mb-4 rounded-2xl border border-brand-navy/10 bg-white p-3.5">
              <p className="text-xs font-bold text-brand-navy">
                Ye test kis exam ka hai?
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Select exam">
                {["clerk", "po"].map((value) => (
                  <button
                    key={value}
                    type="button"
                    disabled={saving}
                    aria-pressed={track === value}
                    onClick={() => chooseTrack(value)}
                    className={`cursor-pointer rounded-xl border px-3 py-2.5 text-sm font-bold transition-colors ${
                      track === value
                        ? "border-brand-blue bg-brand-blue text-white"
                        : "border-brand-navy/10 bg-brand-bg text-slate-700 hover:bg-brand-soft"
                    }`}
                  >
                    {value === "po" ? "PO" : "Clerk"} {isMains ? "Mains" : "Prelims"}
                  </button>
                ))}
              </div>
              {!track && error && (
                <p role="alert" className="mt-2 text-xs font-medium text-rose-700">
                  {error}
                </p>
              )}
            </div>

            {/* Mobile/Tablet Book / Set Context & Hint */}
            {(meta.bookName || meta.setName) && (
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 lg:hidden">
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

            <p className="mb-4 text-xs font-medium text-slate-500 lg:hidden">
              Tap the correct answer from your book&apos;s answer key for each
              attempted question.
            </p>

            {/* Questions List */}
            <div className="flex flex-col gap-2.5">
              {Array.from({ length: totalQuestions }, (_, i) => {
                const q = startQuestion + i;
                const data = answers[q];
                const userAns = data?.userAnswer || null;
                const actualAns = data?.correctAnswer || null;

                if (!userAns) {
                  return (
                    <div
                      key={q}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-brand-navy/10 bg-white/60 px-3.5 py-3 text-slate-400 sm:px-5 sm:py-3.5"
                    >
                      <span className="w-12 shrink-0 text-sm font-bold tabular-nums sm:w-14 sm:text-base">
                        Q{q}.
                      </span>
                      <span className="rounded-full border border-brand-navy/10 bg-brand-bg px-3 py-1 text-xs font-semibold text-slate-400">
                        Unattempted
                      </span>
                    </div>
                  );
                }

                const isGraded = Boolean(actualAns);

                return (
                  <div
                    key={q}
                    className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 shadow-2xs transition-colors motion-reduce:transition-none sm:px-5 sm:py-3.5 ${
                      isGraded
                        ? "border-brand-blue/30 bg-brand-soft/50"
                        : "border-brand-navy/10 bg-white"
                    }`}
                  >
                    <span
                      className={`w-12 shrink-0 text-sm font-extrabold tabular-nums sm:w-14 sm:text-base ${
                        isGraded ? "text-brand-blue" : "text-brand-navy"
                      }`}
                    >
                      Q{q}.
                    </span>

                    <div
                      className="grid flex-1 grid-cols-5 gap-2 sm:gap-3"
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
                            className={`flex h-10 w-full cursor-pointer items-center justify-center rounded-xl border text-sm font-bold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none sm:h-11 ${
                              selected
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

            {/* Save Error Alert */}
            {error && track && (
              <div
                role="alert"
                className="mt-5 space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
              >
                <div className="flex items-start gap-2.5 font-medium">
                  <AlertCircle
                    size={18}
                    className="mt-0.5 shrink-0 text-rose-600"
                    aria-hidden="true"
                  />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/practice/result")}
                  className="inline-flex cursor-pointer items-center rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-800 shadow-2xs transition-colors hover:bg-rose-100/60"
                >
                  Save kiye bina result dekho
                </button>
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-brand-navy/10 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="min-w-0 text-xs text-slate-500">
            <p className="font-bold text-brand-navy">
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
            className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-brand-blue px-5 py-3 text-sm font-bold text-white shadow-sm shadow-brand-blue/20 transition-colors hover:bg-brand-blue/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:cursor-not-allowed disabled:opacity-65 motion-reduce:transition-none"
          >
            {saving ? (
              <>
                <Loader2 size={17} className="animate-spin" aria-hidden="true" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={17} aria-hidden="true" />
                <span>Finish &amp; View Results</span>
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
            className="cursor-pointer rounded-xl bg-brand-blue px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-blue/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none"
          >
            Wapas jaake grade karo
          </button>
          <button
            type="button"
            onClick={saveAndContinue}
            className="cursor-pointer rounded-xl border border-brand-navy/10 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-brand-bg motion-reduce:transition-none"
          >
            Continue anyway
          </button>
        </Modal>
      )}
    </div>
  );
}