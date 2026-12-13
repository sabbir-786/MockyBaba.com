import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Layers,
  RefreshCw,
  Target,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getUserExamHistory } from "../services/examService";
import {
  getChapterById,
  getTopicsByChapterAndLevel,
  SUBJECT_META,
} from "../services/topicService";
import studyBg from "../assets/math-background.svg";
import heroBg from "../assets/hero.svg";

const EXAM_KEY = "bankExamTrack";
const EXAMS = [
  { id: "clerk", label: "Clerk" },
  { id: "po", label: "PO" },
];

const loadExam = () => {
  try {
    return localStorage.getItem(EXAM_KEY) === "po" ? "po" : "clerk";
  } catch {
    return "clerk";
  }
};

const isForExam = (topic, exam) =>
  !topic.track || topic.track === "both" || topic.track === exam;

// Which exam a saved attempt belongs to.
// Old data has no Clerk/PO saved, so all of it counts as Clerk Prelims.
const trackOf = (a) => {
  const saved = String(a?.track || a?.examTrack || "").toLowerCase();
  return saved === "po" || saved === "clerk" ? saved : "";
};
const examOf = (a) => trackOf(a) || "clerk";
const levelOf = (a) =>
  trackOf(a) && String(a?.examLevel || "").toLowerCase() === "mains"
    ? "mains"
    : "prelims";

const formatNumber = (value) => new Intl.NumberFormat("en-IN").format(value);

const toMillis = (ts) => {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  const parsed = Date.parse(ts);
  return Number.isNaN(parsed) ? 0 : parsed;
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

function computeLevelStats(attempts, chapterId, level) {
  const normalizedLevel = level.toLowerCase();
  const matching = attempts.filter(
    (item) =>
      item.chapterId === chapterId && levelOf(item) === normalizedLevel
  );

  let questionsAttempted = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let totalTimeSeconds = 0;

  for (const attempt of matching) {
    questionsAttempted += Math.max(0, Number(attempt.attemptedQuestions ?? 0));
    totalCorrect += Math.max(0, Number(attempt.correctAnswers ?? 0));
    totalWrong += Math.max(0, Number(attempt.wrongAnswers ?? 0));
    totalTimeSeconds += Math.max(0, Number(attempt.timeTakenSeconds ?? 0));
  }

  const graded = totalCorrect + totalWrong;
  const accuracy = graded > 0 ? Math.round((totalCorrect / graded) * 100) : null;
  const avgTimePerQuestion =
    questionsAttempted > 0
      ? Math.round(totalTimeSeconds / questionsAttempted)
      : null;

  return {
    attemptsCount: matching.length,
    questionsAttempted,
    totalCorrect,
    totalWrong,
    accuracy,
    avgTimePerQuestion,
  };
}

function computeLastExam(attempts, chapterId, level = null) {
  const normalizedLevel = level ? level.toLowerCase() : null;
  const matching = attempts
    .filter((item) => {
      if (item.chapterId !== chapterId) return false;
      if (normalizedLevel && levelOf(item) !== normalizedLevel) {
        return false;
      }
      return true;
    })
    .sort((a, b) => toMillis(b.submittedAt) - toMillis(a.submittedAt));

  return matching[0] || null;
}

function MetricTile({ icon: Icon, label, value, accentClass, highlight = false }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white/95 p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
        <Icon size={15} className={`shrink-0 ${accentClass}`} aria-hidden="true" />
        <span>{label}</span>
      </div>
      <p
        className={`mt-2 text-2xl font-extrabold tracking-tight tabular-nums ${
          highlight ? "text-[#1f8f8b]" : "text-slate-900"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div
      className="animate-pulse space-y-6 motion-reduce:animate-none"
      aria-busy="true"
      aria-label="Loading chapter overview"
    >
      <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200/80 bg-white p-2">
        <div className="h-16 rounded-xl bg-slate-100" />
        <div className="h-16 rounded-xl bg-slate-100" />
      </div>
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6">
        <div className="h-5 w-28 rounded-full bg-slate-100" />
        <div className="mt-3 h-7 w-64 rounded-lg bg-slate-100" />
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="h-20 rounded-xl bg-slate-100" />
          <div className="h-20 rounded-xl bg-slate-100" />
          <div className="h-20 rounded-xl bg-slate-100" />
          <div className="h-20 rounded-xl bg-slate-100" />
        </div>
      </div>
    </div>
  );
}

export default function ChapterDashboard() {
  const { chapterId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();

  const initialChapter = location.state?.chapter || null;

  const [chapter, setChapter] = useState(initialChapter);
  const [attempts, setAttempts] = useState([]);
  const [allPrelimsTopics, setPrelimsTopics] = useState([]);
  const [allMainsTopics, setMainsTopics] = useState([]);
  const [exam, setExam] = useState(loadExam);
  const [activeLevel, setActiveLevel] = useState("prelims");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem(EXAM_KEY, exam);
    } catch {
      /* storage blocked: ignore */
    }
  }, [exam]);

  useEffect(() => {
    let isMounted = true;

    async function loadChapterData() {
      setLoading(true);
      setLoadError(false);
      try {
        const chapterData = initialChapter || (await getChapterById(chapterId));
        const prelimsAllowed = chapterData?.prelimsAvailable !== false;
        const mainsAllowed = chapterData?.mainsAvailable !== false;

        const [pTopics, mTopics, history] = await Promise.all([
          prelimsAllowed
            ? getTopicsByChapterAndLevel(chapterId, "prelims")
            : Promise.resolve([]),
          mainsAllowed
            ? getTopicsByChapterAndLevel(chapterId, "mains")
            : Promise.resolve([]),
          currentUser?.uid
            ? getUserExamHistory(currentUser.uid)
            : Promise.resolve([]),
        ]);

        if (isMounted) {
          setChapter(
            chapterData || {
              id: chapterId,
              subjectId: location.state?.subjectId || "reasoning",
              order: 1,
              name: chapterId.replace(/_/g, " "),
              prelimsAvailable: true,
              mainsAvailable: true,
            }
          );
          setPrelimsTopics(Array.isArray(pTopics) ? pTopics : []);
          setMainsTopics(Array.isArray(mTopics) ? mTopics : []);
          setAttempts(Array.isArray(history) ? history : []);

          if (!prelimsAllowed && mainsAllowed) {
            setActiveLevel("mains");
          } else {
            setActiveLevel("prelims");
          }
        }
      } catch (err) {
        console.error("Failed to load chapter dashboard:", err);
        if (isMounted) setLoadError(true);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadChapterData();
    return () => {
      isMounted = false;
    };
  }, [chapterId, currentUser?.uid, initialChapter, location.state?.subjectId, reloadKey]);

  const subjectId = (
    chapter?.subjectId ||
    location.state?.subjectId ||
    "reasoning"
  ).toLowerCase();
  const subjectName = SUBJECT_META[subjectId]?.name || subjectId;

  // Same card colours as the Home page
  const cardAccent =
    subjectId === "aptitude"
      ? "border-amber-200 hover:border-amber-400"
      : "border-emerald-200 hover:border-emerald-400";

  const prelimsAvailable = chapter?.prelimsAvailable !== false;
  const mainsAvailable = chapter?.mainsAvailable !== false;

  const prelimsTopics = useMemo(
    () => allPrelimsTopics.filter((t) => isForExam(t, exam)),
    [allPrelimsTopics, exam]
  );

  const mainsTopics = useMemo(
    () => allMainsTopics.filter((t) => isForExam(t, exam)),
    [allMainsTopics, exam]
  );

  // Only the attempts saved for the selected exam
  const examAttempts = useMemo(
    () => attempts.filter((a) => examOf(a) === exam),
    [attempts, exam]
  );

  const prelimsStats = useMemo(
    () => computeLevelStats(examAttempts, chapterId, "prelims"),
    [examAttempts, chapterId]
  );

  const mainsStats = useMemo(
    () => computeLevelStats(examAttempts, chapterId, "mains"),
    [examAttempts, chapterId]
  );

  const prelimsLastExam = useMemo(
    () => computeLastExam(examAttempts, chapterId, "prelims"),
    [examAttempts, chapterId]
  );

  const mainsLastExam = useMemo(
    () => computeLastExam(examAttempts, chapterId, "mains"),
    [examAttempts, chapterId]
  );

  const isPrelims = activeLevel === "prelims";
  const examLabel = exam === "po" ? "PO" : "Clerk";
  const currentStats = isPrelims ? prelimsStats : mainsStats;
  const currentLastExam = isPrelims ? prelimsLastExam : mainsLastExam;
  const currentTopics = isPrelims ? prelimsTopics : mainsTopics;
  const isCurrentLevelAvailable = isPrelims ? prelimsAvailable : mainsAvailable;
  const chapterNum = String(chapter?.order || 1).padStart(2, "0");

  const openTopicsPage = () =>
    navigate(`/chapter/${chapterId}/${activeLevel}/topics`, {
      state: { subjectId, chapter, track: exam },
    });

  const formatScoreValue = (examItem) => {
    if (!examItem) return "—";
    if (examItem.score != null) return examItem.score;
    return `${examItem.correctAnswers ?? 0}/${examItem.totalQuestions ?? 0}`;
  };

  return (
    <div className="relative flex min-h-screen min-h-dvh w-full flex-col bg-[#f6f8fc] font-sans text-slate-900 antialiased">
      {/* Fixed, softly blurred study background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -inset-2 z-0 bg-cover bg-center bg-no-repeat opacity-70 blur-[2px]"
        style={{ backgroundImage: `url(${studyBg})` }}
      />

      <div className="relative z-10 flex min-h-screen min-h-dvh w-full flex-col">
        {/* Sticky Header */}
        <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md supports-[backdrop-filter]:bg-white/80">
          <div className="flex w-full items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8 2xl:px-12">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <button
                type="button"
                onClick={() => navigate(`/subject/${subjectId}`)}
                aria-label={`Back to ${subjectName}`}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-[#354b9c]/40 hover:bg-slate-50 hover:text-[#354b9c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c] motion-reduce:transition-none sm:text-sm"
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span className="hidden sm:inline">Back</span>
              </button>

              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-[0.14em] text-[#354b9c]">
                  <Layers size={12} aria-hidden="true" />
                  CHAPTER {chapterNum}
                </span>
                <h1 className="truncate text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                  {chapter?.name || "Loading chapter..."}
                </h1>
              </div>
            </div>

            {/* CLERK | PO Switch */}
            <div
              role="group"
              aria-label="Target exam"
              className="relative grid w-40 shrink-0 grid-cols-2 rounded-full border border-slate-200 bg-slate-100 p-1 shadow-inner sm:w-48"
            >
              {/* Sliding highlight */}
              <span
                aria-hidden="true"
                className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full shadow-md transition-all duration-300 ease-out motion-reduce:transition-none ${
                  exam === "po" ? "translate-x-full bg-[#354b9c]" : "translate-x-0 bg-[#1f8f8b]"
                }`}
              />
              {EXAMS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={exam === id}
                  onClick={() => setExam(id)}
                  className={`relative z-10 cursor-pointer rounded-full py-2 text-sm font-extrabold transition-colors focus-visible:outline-2 focus-visible:outline-[#354b9c] ${
                    exam === id ? "text-white" : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="w-full min-w-0 flex-1 px-4 pb-12 pt-5 sm:px-6 sm:pt-6 lg:px-8 2xl:px-12">
          {loadError && (
            <div
              role="alert"
              className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
            >
              <span>Could not load chapter details. Please try again.</span>
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                className="inline-flex cursor-pointer items-center gap-1.5 font-semibold underline underline-offset-4 hover:text-amber-700"
              >
                <RefreshCw size={15} aria-hidden="true" /> Retry
              </button>
            </div>
          )}

          {loading ? (
            <LoadingSkeleton />
          ) : (
            <div className="space-y-6">
              {/* PRELIMS | MAINS Level Selector */}
              <div
                role="tablist"
                aria-label="Exam level"
                className="grid grid-cols-2 gap-2.5 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-sm shadow-slate-900/5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isPrelims}
                  disabled={!prelimsAvailable}
                  onClick={() => setActiveLevel("prelims")}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 px-4 py-3.5 text-center transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c] disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none ${
                    isPrelims
                      ? "border-[#354b9c] bg-[#354b9c] text-white shadow-sm"
                      : "border-transparent bg-transparent text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span className="text-sm font-extrabold tracking-wide sm:text-base">
                    {examLabel.toUpperCase()} PRELIMS
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      isPrelims ? "text-blue-100" : "text-slate-600"
                    }`}
                  >
                    {prelimsAvailable
                      ? `${prelimsTopics.length} Topics · ${
                          prelimsStats.accuracy === null
                            ? "Not graded"
                            : `${prelimsStats.accuracy}% Accuracy`
                        }${
                          prelimsLastExam
                            ? ` · Last: ${formatScoreValue(prelimsLastExam)}`
                            : ""
                        }`
                      : "Not applicable"}
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={!isPrelims}
                  disabled={!mainsAvailable}
                  onClick={() => setActiveLevel("mains")}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 px-4 py-3.5 text-center transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c] disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none ${
                    !isPrelims
                      ? "border-[#354b9c] bg-[#354b9c] text-white shadow-sm"
                      : "border-transparent bg-transparent text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span className="text-sm font-extrabold tracking-wide sm:text-base">
                    {examLabel.toUpperCase()} MAINS
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      !isPrelims ? "text-blue-100" : "text-slate-600"
                    }`}
                  >
                    {mainsAvailable
                      ? `${mainsTopics.length} Topics · ${
                          mainsStats.accuracy === null
                            ? "Not graded"
                            : `${mainsStats.accuracy}% Accuracy`
                        }${
                          mainsLastExam
                            ? ` · Last: ${formatScoreValue(mainsLastExam)}`
                            : ""
                        }`
                      : "Not applicable"}
                  </span>
                </button>
              </div>

              {/* Active Level Performance Card (navy, like Home banner) */}
              {isCurrentLevelAvailable ? (
                <section
                  className="overflow-hidden rounded-2xl bg-[#17295c] bg-cover bg-center shadow-md shadow-slate-900/15"
                  style={{ backgroundImage: `url(${heroBg})` }}
                >
                  <div className="p-5 sm:p-7">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <span className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold tracking-[0.14em] text-white">
                          {examLabel.toUpperCase()} {activeLevel.toUpperCase()} LEVEL
                        </span>
                        <h2 className="mt-3 text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                          {chapter?.name} — {examLabel}{" "}
                          {isPrelims ? "Prelims" : "Mains"}
                        </h2>
                        <p className="mt-1 text-sm text-slate-300">
                          Statistics and topics for {examLabel}{" "}
                          {isPrelims ? "Prelims" : "Mains"}.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={openTopicsPage}
                        className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-teal-400/30 bg-[#3a7d8c] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#336e7b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300 motion-reduce:transition-none sm:w-auto sm:shrink-0"
                      >
                        <span>View All {currentTopics.length} Topics</span>
                        <ArrowRight size={16} aria-hidden="true" />
                      </button>
                    </div>

                    {/* Independent Metrics Grid */}
                    <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
                      <MetricTile
                        icon={BookOpen}
                        label="Attempts"
                        value={formatNumber(currentStats.attemptsCount)}
                        accentClass="text-[#354b9c]"
                      />
                      <MetricTile
                        icon={CheckCircle2}
                        label="Questions Solved"
                        value={formatNumber(currentStats.questionsAttempted)}
                        accentClass="text-[#354b9c]"
                      />
                      <MetricTile
                        icon={Target}
                        label="Accuracy"
                        value={
                          currentStats.accuracy === null
                            ? "—"
                            : `${currentStats.accuracy}%`
                        }
                        accentClass="text-[#354b9c]"
                        highlight={(currentStats.accuracy ?? 0) >= 75}
                      />
                      <MetricTile
                        icon={Clock}
                        label="Avg Time / Q"
                        value={
                          currentStats.avgTimePerQuestion === null
                            ? "—"
                            : `${currentStats.avgTimePerQuestion}s`
                        }
                        accentClass="text-[#354b9c]"
                      />
                    </div>

                    {/* Last Exam Score Strip */}
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-white/95 px-4 py-3.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-blue-200/80 bg-white text-[#354b9c]">
                          <Award size={18} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                            Last Exam Score
                          </p>
                          {currentLastExam ? (
                            <p className="truncate text-sm font-bold text-slate-900">
                              {formatScoreValue(currentLastExam)}{" "}
                              <span className="font-medium text-slate-500">
                                · {currentLastExam.topicName || chapter?.name} ·{" "}
                                {fmtDateTime(toMillis(currentLastExam.submittedAt))}
                              </span>
                            </p>
                          ) : (
                            <p className="text-sm font-medium text-slate-500">
                              No exam attempted yet for this chapter
                            </p>
                          )}
                        </div>
                      </div>

                      {currentLastExam && (
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/statistics/${currentLastExam.id}`, {
                              state: { attempt: currentLastExam },
                            })
                          }
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c] motion-reduce:transition-none"
                        >
                          <span>View Details</span>
                          <ArrowRight size={14} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </section>
              ) : (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center text-sm text-slate-500 shadow-sm shadow-slate-900/5">
                  This chapter is not available for {activeLevel.toUpperCase()}.
                </div>
              )}

              {/* Topics Preview: the whole card is clickable */}
              {isCurrentLevelAvailable && currentTopics.length > 0 && (
                <section aria-labelledby="topics-preview-heading" className="pt-1">
                  <h3
                    id="topics-preview-heading"
                    className="mb-4 text-lg font-extrabold tracking-tight text-slate-900"
                  >
                    {examLabel} {isPrelims ? "Prelims" : "Mains"} Topics Preview
                  </h3>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                    {currentTopics.map((topic, idx) => (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={openTopicsPage}
                        className={`group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border bg-white p-4 text-left shadow-sm shadow-slate-900/5 transition-all hover:-translate-y-0.5 hover:shadow-md hover:shadow-slate-900/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c] motion-reduce:transform-none motion-reduce:transition-none ${cardAccent}`}
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold tracking-[0.14em] text-slate-400">
                            TOPIC {String(idx + 1).padStart(2, "0")}
                          </p>
                          <p className="mt-1 truncate text-sm font-bold text-slate-900 transition-colors group-hover:text-[#354b9c]">
                            {topic.name}
                          </p>
                          <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                            <Clock
                              size={12}
                              className="shrink-0 text-slate-400"
                              aria-hidden="true"
                            />
                            <span>
                              Timer: {topic.defaultTimePerQuestionSeconds}s / Q
                            </span>
                          </p>
                        </div>

                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-blue-200/80 bg-[#ebf1fc] text-[#354b9c] transition-colors group-hover:border-[#354b9c] group-hover:bg-[#354b9c] group-hover:text-white">
                          <ArrowRight size={16} aria-hidden="true" />
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}