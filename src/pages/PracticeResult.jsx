import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Clock,
  Home,
  MinusCircle,
  Plus,
  XCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { buildAttemptFromSession } from "../services/examService";
import {
  clearSession,
  formatDuration,
  loadSession,
} from "../utils/mockSession.js";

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

function SummaryStat({ label, value, tone = "default" }) {
  const toneClass =
    tone === "emerald"
      ? "text-emerald-600"
      : tone === "rose"
        ? "text-rose-600"
        : tone === "brand"
          ? "text-brand-blue"
          : "text-brand-navy";

  return (
    <div className="rounded-2xl border border-brand-navy/10 bg-brand-bg px-3 py-3 text-center">
      <p
        className={`text-xl font-extrabold tracking-tight tabular-nums sm:text-2xl ${toneClass}`}
      >
        {value}
      </p>
      <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{label}</p>
    </div>
  );
}

export default function PracticeResult() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const [session] = useState(() => loadSession());
  const [filter, setFilter] = useState("all"); // all | wrong | right | skip | ungraded
  const [pendingNav, setPendingNav] = useState(null);

  useEffect(() => {
    if (!session) {
      navigate("/practice/setup", { replace: true });
    }
  }, [session, navigate]);

  const attempt = useMemo(() => {
    if (!session) return null;
    return buildAttemptFromSession(currentUser?.uid || "", session);
  }, [currentUser?.uid, session]);

  const breakdown = useMemo(() => {
    if (!attempt) return [];
    const list = [];
    for (let q = attempt.startQuestion; q <= attempt.endQuestion; q += 1) {
      const a = attempt.answers?.[q] || {};
      let kind = "skip";
      if (a.userAnswer && a.result === "right") kind = "right";
      else if (a.userAnswer && a.result === "wrong") kind = "wrong";
      else if (a.userAnswer) kind = "ungraded";

      list.push({
        q,
        kind,
        userAnswer: a.userAnswer || null,
        correctAnswer: a.correctAnswer || null,
      });
    }
    return list;
  }, [attempt]);

  if (!session || !attempt) return null;

  const saved = Boolean(session.attemptId);
  const meta = session.meta || {};
  const isMains = String(meta.examLevel || "").toLowerCase() === "mains";

  // Accuracy = (Correct Answers ÷ Total Attempted Questions) × 100
  const accuracy =
    attempt.attemptedQuestions > 0
      ? Math.round((attempt.correctAnswers / attempt.attemptedQuestions) * 100)
      : null;

  const confirmLeave = (target) => {
    clearSession();
    navigate(target.path, target.navOptions);
  };

  const leaveTo = (path, navOptions) => {
    if (!saved) {
      setPendingNav({ path, navOptions });
      return;
    }
    confirmLeave({ path, navOptions });
  };

  const openSavedScore = () => {
    if (!session.attemptId) return;
    leaveTo(`/statistics/${session.attemptId}`, {
      state: {
        attempt: {
          id: session.attemptId,
          ...attempt,
          submittedAt: session.savedAt || Date.now(),
        },
      },
    });
  };

  const subtitle = [
    meta.topicName,
    meta.chapterName,
    meta.bookName,
    meta.setName,
  ]
    .filter(Boolean)
    .join(" · ");

  const filteredRows =
    filter === "all"
      ? breakdown
      : breakdown.filter((item) => item.kind === filter);

  const filterOptions = [
    { key: "all", label: "All", count: breakdown.length },
    { key: "wrong", label: "Wrong", count: attempt.wrongAnswers },
    { key: "right", label: "Correct", count: attempt.correctAnswers },
    { key: "skip", label: "Unattempted", count: attempt.unattemptedQuestions },
  ];

  return (
    <div className="flex min-h-screen w-full flex-col bg-brand-bg font-sans text-brand-navy antialiased">
      {/* Sticky Full-Width Light Header */}
      <header className="sticky top-0 z-40 border-b border-brand-navy/10 bg-white/90 backdrop-blur-md">
        <div className="flex w-full items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8 2xl:px-12">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => navigate("/practice/grading")}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-brand-navy/10 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-brand-blue/30 hover:bg-brand-soft hover:text-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none sm:px-3 sm:text-sm"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Grading</span>
            </button>

            <button
              type="button"
              onClick={() => leaveTo("/")}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-brand-navy/10 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-brand-blue/30 hover:bg-brand-soft hover:text-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none sm:px-3 sm:text-sm"
            >
              <Home size={16} aria-hidden="true" />
              <span className="hidden sm:inline">Home</span>
            </button>
          </div>

          <div className="flex min-w-0 items-center gap-2">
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
            <span className="truncate text-sm font-extrabold tracking-tight text-brand-navy sm:text-base">
              Detailed Analysis
            </span>
          </div>
        </div>
      </header>

      {/* Full-Screen Aligned Content: Left Sticky Summary + Right Breakdown */}
      <main className="w-full min-w-0 flex-1 px-4 pb-14 pt-5 sm:px-6 sm:pt-6 lg:px-8 2xl:px-12">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8 xl:gap-10">
          {/* Left Column: Sticky Performance Summary & Actions */}
          <aside className="w-full shrink-0 lg:sticky lg:top-24 lg:w-96 xl:w-[26rem]">
            <section className="rounded-3xl border border-brand-navy/10 bg-white p-5 shadow-sm sm:p-6">
              {/* Status Badges */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-navy/10 bg-brand-bg px-3 py-1 text-xs font-semibold text-brand-navy">
                  <Clock
                    size={14}
                    className="text-brand-blue"
                    aria-hidden="true"
                  />
                  <span>{formatDuration(attempt.timeTakenSeconds)}</span>
                  {attempt.overtimeSeconds > 0 && (
                    <span className="font-bold text-rose-600">
                      (+{formatDuration(attempt.overtimeSeconds)})
                    </span>
                  )}
                </span>

                {saved ? (
                  <button
                    type="button"
                    onClick={openSavedScore}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
                  >
                    <CheckCircle2
                      size={14}
                      className="text-emerald-600"
                      aria-hidden="true"
                    />
                    <span>Saved · View</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                    <AlertTriangle
                      size={14}
                      className="text-amber-600"
                      aria-hidden="true"
                    />
                    <span>Not saved</span>
                  </span>
                )}
              </div>

              {/* Title */}
              <div className="mt-4">
                <h1 className="text-xl font-extrabold tracking-tight text-brand-navy sm:text-2xl">
                  Performance Summary
                </h1>
                <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                  {subtitle || "Book Practice"}
                </p>
              </div>

              {/* Big Accuracy Highlight */}
              <div className="mt-4 rounded-2xl border border-brand-blue/15 bg-brand-soft/60 px-4 py-5 text-center">
                <span className="block text-[11px] font-bold tracking-[0.14em] text-brand-blue uppercase">
                  Accuracy
                </span>
                <span className="mt-1 block text-5xl font-black tracking-tight text-brand-blue tabular-nums">
                  {accuracy == null ? "—" : `${accuracy}%`}
                </span>
                <p className="mt-1 text-xs font-semibold text-brand-navy/70">
                  {attempt.correctAnswers} correct out of{" "}
                  {attempt.attemptedQuestions} attempted
                </p>
              </div>

              {/* 6-Stat Grid */}
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                <SummaryStat label="Total" value={attempt.totalQuestions} />
                <SummaryStat
                  label="Attempted"
                  value={attempt.attemptedQuestions}
                />
                <SummaryStat
                  label="Skipped"
                  value={attempt.unattemptedQuestions}
                />
                <SummaryStat
                  label="Correct"
                  value={attempt.correctAnswers}
                  tone="emerald"
                />
                <SummaryStat
                  label="Wrong"
                  value={attempt.wrongAnswers}
                  tone="rose"
                />
                <SummaryStat
                  label="Accuracy"
                  value={accuracy == null ? "—" : `${accuracy}%`}
                  tone="brand"
                />
              </div>

              {/* Action Buttons */}
              <div className="mt-5 flex flex-col gap-2.5 border-t border-brand-navy/10 pt-5">
                <button
                  type="button"
                  onClick={() => leaveTo("/practice/setup")}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-blue px-5 py-3 text-sm font-bold text-white shadow-sm shadow-brand-blue/20 transition-colors hover:bg-brand-blue/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none"
                >
                  <Plus size={18} aria-hidden="true" />
                  <span>Start New Practice</span>
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => leaveTo("/statistics")}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-brand-navy/10 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition-colors hover:border-brand-blue/30 hover:bg-brand-soft hover:text-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none"
                  >
                    <BarChart3 size={16} aria-hidden="true" />
                    <span>Statistics</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate("/practice/grading")}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-brand-navy/10 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition-colors hover:border-brand-blue/30 hover:bg-brand-soft hover:text-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none"
                  >
                    <ArrowLeft size={16} aria-hidden="true" />
                    <span>Grading</span>
                  </button>
                </div>
              </div>
            </section>
          </aside>

          {/* Right Column: Full-Width Question Breakdown */}
          <section
            className="min-w-0 flex-1"
            aria-labelledby="breakdown-heading"
          >
            {/* Sticky Question Breakdown Header */}
            <div className="sticky top-[58px] z-30 -mx-1 mb-4 flex flex-col gap-3 bg-brand-bg/95 px-1 py-3 backdrop-blur-md sm:top-[63px] sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2
                  id="breakdown-heading"
                  className="text-lg font-extrabold tracking-tight text-brand-navy"
                >
                  Question Breakdown
                </h2>
                <p className="text-xs text-slate-500">
                  Showing {filteredRows.length} of {breakdown.length} questions
                </p>
              </div>

              <div
                role="group"
                aria-label="Filter questions"
                className="flex flex-wrap gap-1.5"
              >
                {filterOptions.map((opt) => {
                  const active = filter === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setFilter(opt.key)}
                      className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors motion-reduce:transition-none ${
                        active
                          ? "border-brand-blue bg-brand-blue text-white shadow-2xs"
                          : "border-brand-navy/10 bg-white text-slate-600 hover:border-brand-blue/30 hover:bg-brand-soft hover:text-brand-blue"
                      }`}
                    >
                      {opt.label}{" "}
                      <span
                        className={active ? "text-white/80" : "text-slate-400"}
                      >
                        ({opt.count})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredRows.length === 0 ? (
              <div className="rounded-2xl border border-brand-navy/10 bg-white p-10 text-center text-sm text-slate-500 shadow-2xs">
                No questions in this category.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {filteredRows.map(({ q, kind, userAnswer, correctAnswer }) => {
                  const cardStyle =
                    kind === "right"
                      ? "border-emerald-200/90 bg-white"
                      : kind === "wrong"
                        ? "border-rose-200/90 bg-white"
                        : kind === "ungraded"
                          ? "border-amber-200/90 bg-white"
                          : "border-brand-navy/10 bg-white/60";

                  const badgeConfig =
                    kind === "right"
                      ? {
                          cls: "border-emerald-200 bg-emerald-50 text-emerald-700",
                          icon: CheckCircle2,
                          text: "Correct",
                        }
                      : kind === "wrong"
                        ? {
                            cls: "border-rose-200 bg-rose-50 text-rose-700",
                            icon: XCircle,
                            text: "Wrong",
                          }
                        : kind === "ungraded"
                          ? {
                              cls: "border-amber-200 bg-amber-50 text-amber-700",
                              icon: AlertTriangle,
                              text: "Not Graded",
                            }
                          : {
                              cls: "border-brand-navy/10 bg-brand-bg text-slate-500",
                              icon: MinusCircle,
                              text: "Unattempted",
                            };

                  const BadgeIcon = badgeConfig.icon;

                  return (
                    <article
                      key={q}
                      className={`rounded-2xl border p-4 shadow-2xs ${cardStyle}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-extrabold tabular-nums text-brand-navy sm:text-base">
                          Q{q}.
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeConfig.cls}`}
                        >
                          <BadgeIcon size={13} aria-hidden="true" />
                          <span>{badgeConfig.text}</span>
                        </span>
                      </div>

                      {userAnswer && (
                        <div className="mt-3 grid grid-cols-2 gap-2.5">
                          <div className="rounded-xl border border-brand-navy/10 bg-brand-bg px-3.5 py-2.5">
                            <span className="block text-[11px] font-medium text-slate-500">
                              Your Answer
                            </span>
                            <span
                              className={`mt-0.5 block text-base font-extrabold ${
                                kind === "wrong"
                                  ? "text-rose-600"
                                  : kind === "right"
                                    ? "text-emerald-600"
                                    : "text-brand-navy"
                              }`}
                            >
                              {userAnswer}
                            </span>
                          </div>

                          <div className="rounded-xl border border-brand-navy/10 bg-brand-bg px-3.5 py-2.5">
                            <span className="block text-[11px] font-medium text-slate-500">
                              Actual Answer
                            </span>
                            <span className="mt-0.5 block text-base font-extrabold text-emerald-700">
                              {correctAnswer || "?"}
                            </span>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Unsaved Result Confirmation Modal */}
      {pendingNav && (
        <Modal
          titleId="unsaved-leave-title"
          title="Result saved nahi hua hai"
          message="Ye result abhi save nahi hua hai. Agar aap abhi bahar jaoge to ye session clear ho jayega. Phir bhi jaana hai?"
          icon={AlertTriangle}
          iconClass="bg-amber-100 text-amber-700"
        >
          <button
            type="button"
            autoFocus
            onClick={() => setPendingNav(null)}
            className="cursor-pointer rounded-xl bg-brand-blue px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-blue/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue motion-reduce:transition-none"
          >
            Nahi, yahin raho
          </button>
          <button
            type="button"
            onClick={() => confirmLeave(pendingNav)}
            className="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm font-bold text-rose-700 transition-colors hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 motion-reduce:transition-none"
          >
            Haan, chhod ke jao
          </button>
        </Modal>
      )}
    </div>
  );
}