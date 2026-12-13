import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  History,
  RefreshCw,
  Search,
  Target,
  Timer,
  X,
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

// Same key as ChapterDashboard, so both pages stay in step
const EXAM_KEY = "bankExamTrack";
const EXAMS = [
  { id: "clerk", label: "Clerk" },
  { id: "po", label: "PO" },
];

const loadExam = (fallback) => {
  try {
    const saved = localStorage.getItem(EXAM_KEY);
    if (saved === "clerk" || saved === "po") return saved;
  } catch {
    /* storage blocked: use fallback */
  }
  return fallback === "po" ? "po" : "clerk";
};

const formatNumber = (value) => new Intl.NumberFormat("en-IN").format(value);

function getTimestampMillis(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  const parsed = Date.parse(ts);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatAttemptDate(ts) {
  const ms = getTimestampMillis(ts);
  if (!ms) return "No attempts yet";
  return new Date(ms).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const EMPTY_TOPIC_STATS = {
  attemptsCount: 0,
  questionsAttempted: 0,
  lastAttemptDate: "No attempts yet",
  lastAttemptScore: "—",
  lastAttemptAccuracy: null,
  avgTimePerQuestion: null,
  bestScore: "—",
  latestMs: 0,
};

function buildTopicStatsMap(attempts, level) {
  const normalizedLevel = level.toLowerCase();
  const grouped = new Map();

  for (const item of attempts) {
    if (
      !item.topicId ||
      String(item.examLevel || "").toLowerCase() !== normalizedLevel
    ) {
      continue;
    }
    const list = grouped.get(item.topicId) || [];
    list.push(item);
    grouped.set(item.topicId, list);
  }

  const statsMap = new Map();

  for (const [topicId, matching] of grouped.entries()) {
    matching.sort(
      (a, b) =>
        getTimestampMillis(b.submittedAt || b.startedAt) -
        getTimestampMillis(a.submittedAt || a.startedAt)
    );

    let questionsAttempted = 0;
    let totalTimeSeconds = 0;
    let bestAttempt = matching[0];

    for (const attempt of matching) {
      const attempted = Math.max(0, Number(attempt.attemptedQuestions ?? 0));
      const timeTaken = Math.max(0, Number(attempt.timeTakenSeconds ?? 0));

      questionsAttempted += attempted;
      totalTimeSeconds += timeTaken;

      const currentCorrect = Number(attempt.correctAnswers ?? 0);
      const bestCorrect = Number(bestAttempt.correctAnswers ?? 0);
      const currentAcc = Number(attempt.accuracy ?? 0);
      const bestAcc = Number(bestAttempt.accuracy ?? 0);

      if (
        currentCorrect > bestCorrect ||
        (currentCorrect === bestCorrect && currentAcc > bestAcc)
      ) {
        bestAttempt = attempt;
      }
    }

    const latest = matching[0];
    const avgTimePerQuestion =
      questionsAttempted > 0
        ? Math.round(totalTimeSeconds / questionsAttempted)
        : null;

    statsMap.set(topicId, {
      attemptsCount: matching.length,
      questionsAttempted,
      lastAttemptDate: formatAttemptDate(latest.submittedAt || latest.startedAt),
      lastAttemptScore: `${latest.correctAnswers ?? 0} / ${latest.totalQuestions ?? 0}`,
      lastAttemptAccuracy:
        latest.accuracy !== undefined && latest.accuracy !== null
          ? Number(latest.accuracy)
          : null,
      avgTimePerQuestion,
      bestScore: `${bestAttempt.correctAnswers ?? 0} / ${bestAttempt.totalQuestions ?? 0}`,
      latestMs: getTimestampMillis(latest.submittedAt || latest.startedAt),
    });
  }

  return statsMap;
}

function TopicCardSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
      aria-busy="true"
      aria-label="Loading topics"
    >
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-sm motion-reduce:animate-none"
        >
          <div className="h-4 w-20 rounded-md bg-slate-100" />
          <div className="mt-4 h-6 w-3/4 rounded-md bg-slate-100" />
          <div className="mt-5 h-36 rounded-xl bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

export default function TopicDashboard() {
  const { chapterId, level } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();

  const normalizedLevel =
    (level || "prelims").toLowerCase() === "mains" ? "mains" : "prelims";
  const isPrelims = normalizedLevel === "prelims";
  const levelLabel = isPrelims ? "Prelims" : "Mains";

  const initialChapter = location.state?.chapter || null;

  const [chapter, setChapter] = useState(initialChapter);
  const [topics, setTopics] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [exam, setExam] = useState(() => loadExam(location.state?.track));
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const examLabel = exam === "po" ? "PO" : "Clerk";

  useEffect(() => {
    try {
      localStorage.setItem(EXAM_KEY, exam);
    } catch {
      /* storage blocked: ignore */
    }
  }, [exam]);

  useEffect(() => {
    let isMounted = true;

    async function loadTopicDashboard() {
      setLoading(true);
      setLoadError(false);
      try {
        const [chapterData, topicList, history] = await Promise.all([
          initialChapter
            ? Promise.resolve(initialChapter)
            : getChapterById(chapterId),
          getTopicsByChapterAndLevel(chapterId, normalizedLevel),
          currentUser?.uid
            ? getUserExamHistory(currentUser.uid)
            : Promise.resolve([]),
        ]);

        if (isMounted) {
          setChapter(
            chapterData || {
              id: chapterId,
              subjectId: location.state?.subjectId || "reasoning",
              name: chapterId.replace(/_/g, " "),
            }
          );
          setTopics(Array.isArray(topicList) ? topicList : []);
          setAttempts(Array.isArray(history) ? history : []);
        }
      } catch (err) {
        console.error("Failed to load topic dashboard:", err);
        if (isMounted) setLoadError(true);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadTopicDashboard();
    return () => {
      isMounted = false;
    };
  }, [
    chapterId,
    normalizedLevel,
    currentUser?.uid,
    initialChapter,
    location.state?.subjectId,
    reloadKey,
  ]);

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

  const topicStatsMap = useMemo(
    () => buildTopicStatsMap(attempts, normalizedLevel),
    [attempts, normalizedLevel]
  );

  // Topics that belong to the selected exam
  const examTopics = useMemo(
    () =>
      topics.filter(
        (t) => !t.track || t.track === "both" || t.track === exam
      ),
    [topics, exam]
  );

  // The topic in this chapter + level that the user practiced most recently
  const lastPracticed = useMemo(() => {
    let bestTopic = null;
    let bestMs = 0;
    for (const t of examTopics) {
      const ms = topicStatsMap.get(t.id)?.latestMs ?? 0;
      if (ms > bestMs) {
        bestMs = ms;
        bestTopic = t;
      }
    }
    return bestTopic ? { topic: bestTopic, ms: bestMs } : null;
  }, [examTopics, topicStatsMap]);

  const filteredTopics = useMemo(() => {
    const queryText = searchTerm.trim().toLowerCase();
    if (!queryText) return examTopics;
    return examTopics.filter((t) =>
      String(t.name || "").toLowerCase().includes(queryText)
    );
  }, [examTopics, searchTerm]);

  const openPractice = (topic) =>
    navigate("/practice/setup", {
      state: {
        subjectId,
        chapter,
        topic,
        examLevel: normalizedLevel,
        track: exam,
      },
    });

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
        <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
          <div className="flex w-full items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8 2xl:px-12">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <button
                type="button"
                onClick={() =>
                  navigate(`/chapter/${chapterId}`, {
                    state: { subjectId, chapter },
                  })
                }
                aria-label="Back to chapter"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-[#354b9c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c] sm:text-sm"
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span className="hidden sm:inline">Chapter</span>
              </button>

              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold tracking-[0.14em] text-[#354b9c]">
                  {subjectName.toUpperCase()}
                </p>
                <h1 className="truncate text-base font-extrabold tracking-tight sm:text-lg">
                  {chapter?.name || "Topics"}
                </h1>
              </div>
            </div>

            {/* CLERK | PO Switch */}
            <div
              role="group"
              aria-label="Target exam"
              className="relative grid w-40 shrink-0 grid-cols-2 rounded-full border border-slate-200 bg-slate-100 p-1 shadow-inner sm:w-48"
            >
              <span
                aria-hidden="true"
                className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full shadow-md transition-all duration-300 ease-out motion-reduce:transition-none ${
                  exam === "po"
                    ? "translate-x-full bg-[#354b9c]"
                    : "translate-x-0 bg-[#1f8f8b]"
                }`}
              />
              {EXAMS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={exam === id}
                  onClick={() => setExam(id)}
                  className={`relative z-10 cursor-pointer rounded-full py-2 text-sm font-extrabold transition-colors focus-visible:outline-2 focus-visible:outline-[#354b9c] ${
                    exam === id
                      ? "text-white"
                      : "text-slate-500 hover:text-slate-900"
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
              <span>
                Could not load topics and performance stats. Please try again.
              </span>
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                className="inline-flex cursor-pointer items-center gap-1.5 font-semibold underline underline-offset-4"
              >
                <RefreshCw size={15} aria-hidden="true" /> Retry
              </button>
            </div>
          )}

          {/* Navy banner + Search (like Home) */}
          <section
            className="mb-5 flex flex-col gap-4 rounded-2xl bg-[#17295c] bg-cover bg-center px-5 py-6 text-white shadow-md shadow-slate-900/15 sm:flex-row sm:items-center sm:justify-between sm:px-8"
            style={{ backgroundImage: `url(${heroBg})` }}
          >
            <div className="min-w-0">
              <span className="inline-flex rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold tracking-[0.14em]">
                {examLabel.toUpperCase()} {levelLabel.toUpperCase()} PRACTICE
              </span>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight">
                Topic-Wise Dashboard
              </h2>
              <p className="mt-1 text-sm text-slate-300">
                {formatNumber(examTopics.length)} topics for {examLabel}{" "}
                {levelLabel}. Tap a card to configure practice.
              </p>
            </div>

            <div className="relative w-full shrink-0 sm:w-72">
              <Search
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search topics..."
                aria-label="Search topics"
                className="w-full rounded-xl border border-white/20 bg-white py-2.5 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-300"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-slate-400 hover:text-[#354b9c]"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </section>

          {/* Legend + last practiced reminder */}
          {!loading && examTopics.length > 0 && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-sm">
              <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-slate-600">
                {[
                  ["border-slate-300 bg-white", "Not attempted"],
                  ["border-emerald-300 bg-emerald-100", "Attempted"],
                  ["border-amber-400 bg-amber-200", "Last practiced"],
                ].map(([dot, label]) => (
                  <li key={label} className="flex items-center gap-2">
                    <span
                      className={`size-3 rounded-full border ${dot}`}
                      aria-hidden="true"
                    />
                    {label}
                  </li>
                ))}
              </ul>

              {lastPracticed && (
                <p className="flex min-w-0 items-center gap-2 font-medium text-amber-800">
                  <History size={14} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    Last practiced:{" "}
                    <strong>{lastPracticed.topic.name}</strong> ·{" "}
                    {formatAttemptDate(lastPracticed.ms)}
                  </span>
                </p>
              )}
            </div>
          )}

          {/* Topics Grid */}
          {loading ? (
            <TopicCardSkeleton />
          ) : filteredTopics.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-600 shadow-sm">
              {searchTerm
                ? `No topics found matching "${searchTerm}".`
                : `No topics configured for ${examLabel} ${levelLabel} yet.`}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {filteredTopics.map((topic) => {
                const stats =
                  topicStatsMap.get(topic.id) || EMPTY_TOPIC_STATS;
                const topicNum = String(
                  examTopics.indexOf(topic) + 1
                ).padStart(2, "0");
                const isAttempted = stats.attemptsCount > 0;
                const isLast = lastPracticed?.topic.id === topic.id;

                const cardTone = isLast
                  ? "border-amber-400 bg-amber-50 ring-2 ring-amber-200"
                  : isAttempted
                    ? "border-emerald-300 bg-emerald-50"
                    : `bg-white ${cardAccent}`;

                const metrics = [
                  [CheckCircle2, "Attempted", `${formatNumber(stats.questionsAttempted)} Qs`],
                  [Calendar, "Last Attempt", stats.lastAttemptDate],
                  [Award, "Last Score", stats.lastAttemptScore],
                  [
                    Target,
                    "Last Accuracy",
                    stats.lastAttemptAccuracy !== null
                      ? `${stats.lastAttemptAccuracy}%`
                      : "—",
                  ],
                  [
                    Clock,
                    "Avg Time / Q",
                    stats.avgTimePerQuestion !== null
                      ? `${stats.avgTimePerQuestion}s`
                      : "—",
                  ],
                  [Award, "Best Score", stats.bestScore],
                ];

                return (
                  <article
                    key={topic.id}
                    className={`group relative rounded-2xl border p-5 shadow-sm shadow-slate-900/5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md motion-reduce:transform-none ${cardTone}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold tracking-[0.14em] text-[#354b9c]">
                        TOPIC {topicNum}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                        <Timer size={12} className="text-slate-400" aria-hidden="true" />
                        {topic.defaultTimePerQuestionSeconds
                          ? `${topic.defaultTimePerQuestionSeconds}s / Q`
                          : "No default timer"}
                      </span>
                    </div>

                    <div className="mt-3 flex items-start justify-between gap-3">
                      <h3 className="text-lg font-extrabold tracking-tight">
                        {topic.name}
                      </h3>
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#ebf1fc] text-[#354b9c] transition-colors group-hover:bg-[#354b9c] group-hover:text-white">
                        <ArrowRight size={16} aria-hidden="true" />
                      </span>
                    </div>

                    <p
                      className={`mt-1 text-[11px] font-bold ${
                        isLast
                          ? "text-amber-800"
                          : isAttempted
                            ? "text-emerald-700"
                            : "text-slate-500"
                      }`}
                    >
                      {isLast
                        ? "Last practiced"
                        : isAttempted
                          ? `Attempted · ${formatNumber(stats.attemptsCount)}×`
                          : "Not attempted"}
                    </p>

                    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200/70 pt-4 text-xs">
                      {metrics.map(([Icon, label, value]) => (
                        <div key={label}>
                          <span className="flex items-center gap-1 text-slate-500">
                            <Icon size={12} className="text-slate-400" aria-hidden="true" />
                            {label}
                          </span>
                          <strong className="mt-0.5 block truncate text-sm font-extrabold tabular-nums">
                            {value}
                          </strong>
                        </div>
                      ))}
                    </div>

                    {/* Invisible button that makes the whole card clickable */}
                    <button
                      type="button"
                      onClick={() => openPractice(topic)}
                      aria-label={`Configure and practice ${topic.name}`}
                      className="absolute inset-0 cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c]"
                    />
                  </article>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}