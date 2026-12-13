import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Layers,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getUserExamHistory } from "../services/examService";
import {
  getChaptersBySubject,
  SUBJECT_META,
} from "../services/topicService";
import studyBg from "../assets/math-background.svg";
import heroBg from "../assets/hero.svg";

// Same key as ChapterDashboard and TopicDashboard
const EXAM_KEY = "bankExamTrack";
const EXAMS = [
  { id: "clerk", label: "Clerk" },
  { id: "po", label: "PO" },
];

// Same card colours as the Home page
const SUBJECT_ACCENTS = {
  reasoning: {
    card: "border-emerald-200 hover:border-emerald-400",
    text: "text-emerald-700",
    icon: "group-hover:bg-emerald-600",
  },
  aptitude: {
    card: "border-amber-200 hover:border-amber-400",
    text: "text-amber-700",
    icon: "group-hover:bg-amber-500",
  },
  manual: {
    card: "border-indigo-200 hover:border-indigo-400",
    text: "text-indigo-700",
    icon: "group-hover:bg-indigo-600",
  },
};

const loadExam = () => {
  try {
    return localStorage.getItem(EXAM_KEY) === "po" ? "po" : "clerk";
  } catch {
    return "clerk";
  }
};

// Which exam a saved attempt belongs to.
// Old data has no Clerk/PO saved, so all of it counts as Clerk.
const examOf = (a) => {
  const saved = String(a?.track || a?.examTrack || "").toLowerCase();
  return saved === "po" ? "po" : "clerk";
};

const formatNumber = (value) => new Intl.NumberFormat("en-IN").format(value);

function buildChapterStatsMap(attempts) {
  const map = new Map();

  for (const attempt of attempts) {
    const id = attempt.chapterId;
    if (!id) continue;

    const current = map.get(id) || {
      attemptsCount: 0,
      totalQuestions: 0,
      totalCorrect: 0,
      totalGraded: 0,
    };

    const attempted = Math.max(0, Number(attempt.attemptedQuestions ?? 0));
    const correct = Math.max(0, Number(attempt.correctAnswers ?? 0));
    const wrong = Math.max(0, Number(attempt.wrongAnswers ?? 0));

    current.attemptsCount += 1;
    current.totalQuestions += attempted;
    current.totalCorrect += correct;
    current.totalGraded += correct + wrong;

    map.set(id, current);
  }

  return map;
}

function ChapterCardSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
      aria-busy="true"
      aria-label="Loading chapters"
    >
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-sm motion-reduce:animate-none"
        >
          <div className="h-4 w-24 rounded-md bg-slate-100" />
          <div className="mt-4 h-6 w-3/4 rounded-md bg-slate-100" />
          <div className="mt-5 h-24 rounded-xl bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

export default function SubjectDashboard() {
  const { subjectId } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const normalizedSubjectId = (subjectId || "").toLowerCase();
  const subjectInfo = SUBJECT_META[normalizedSubjectId] || {
    id: normalizedSubjectId,
    name:
      normalizedSubjectId.charAt(0).toUpperCase() +
      normalizedSubjectId.slice(1),
    subtitle: "Select a chapter to begin Prelims or Mains practice.",
  };
  const accent =
    SUBJECT_ACCENTS[normalizedSubjectId] || SUBJECT_ACCENTS.reasoning;

  const [chapters, setChapters] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [exam, setExam] = useState(loadExam);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // Manual answer sheets are the same for both exams
  const showExamSwitch = normalizedSubjectId !== "manual";

  useEffect(() => {
    try {
      localStorage.setItem(EXAM_KEY, exam);
    } catch {
      /* storage blocked: ignore */
    }
  }, [exam]);

  useEffect(() => {
    setLoading(true);
  }, [normalizedSubjectId, reloadKey]);

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      setLoadError(false);
      try {
        const [chapterList, history] = await Promise.all([
          getChaptersBySubject(normalizedSubjectId, exam),
          currentUser?.uid
            ? getUserExamHistory(currentUser.uid)
            : Promise.resolve([]),
        ]);

        if (isMounted) {
          setChapters(Array.isArray(chapterList) ? chapterList : []);
          setAttempts(Array.isArray(history) ? history : []);
        }
      } catch (err) {
        console.error("Failed to load subject dashboard:", err);
        if (isMounted) setLoadError(true);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, [normalizedSubjectId, currentUser?.uid, exam, reloadKey]);

  // Only the attempts saved for the selected exam (Manual shows everything)
  const examAttempts = useMemo(
    () =>
      showExamSwitch ? attempts.filter((a) => examOf(a) === exam) : attempts,
    [attempts, exam, showExamSwitch]
  );

  const chapterStatsMap = useMemo(
    () => buildChapterStatsMap(examAttempts),
    [examAttempts]
  );

  const filteredChapters = useMemo(() => {
    const queryText = searchTerm.trim().toLowerCase();
    if (!queryText) return chapters;
    return chapters.filter((ch) =>
      String(ch.name || "").toLowerCase().includes(queryText)
    );
  }, [chapters, searchTerm]);

  const subjectAttemptsCount = useMemo(
    () =>
      examAttempts.filter(
        (a) => String(a.subjectId || "").toLowerCase() === normalizedSubjectId
      ).length,
    [examAttempts, normalizedSubjectId]
  );

  const openChapter = (chapter) =>
    navigate(`/chapter/${chapter.id}`, {
      state: { subjectId: normalizedSubjectId, chapter },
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
                onClick={() => navigate("/")}
                aria-label="Back to Home"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-[#354b9c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c] sm:text-sm"
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span className="hidden sm:inline">Home</span>
              </button>

              <h1 className="truncate text-base font-extrabold tracking-tight sm:text-lg">
                {subjectInfo.name}
              </h1>
            </div>

            {/* CLERK | PO Switch */}
            {showExamSwitch && (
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
            )}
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
                Could not load chapters for this subject. Please try again.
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
            className="mb-6 flex flex-col gap-4 rounded-2xl bg-[#17295c] bg-cover bg-center px-5 py-6 text-white shadow-md shadow-slate-900/15 sm:flex-row sm:items-center sm:justify-between sm:px-8"
            style={{ backgroundImage: `url(${heroBg})` }}
          >
            <div className="min-w-0">
              <h2 className="text-2xl font-extrabold tracking-tight">
                Chapters
              </h2>
              <p className="mt-1 text-sm text-slate-300">
                {subjectInfo.subtitle}
              </p>
              <p className="mt-2 text-xs font-semibold text-slate-200">
                {formatNumber(chapters.length)} Chapters ·{" "}
                {formatNumber(subjectAttemptsCount)} Completed Attempts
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
                placeholder="Search chapters..."
                aria-label="Search chapters"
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

          {/* Chapters Grid */}
          {loading ? (
            <ChapterCardSkeleton />
          ) : filteredChapters.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-600 shadow-sm">
              {searchTerm
                ? `No chapters found matching "${searchTerm}".`
                : "No chapters available."}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {filteredChapters.map((chapter, idx) => {
                const stats = chapterStatsMap.get(chapter.id);
                const accuracy =
                  stats && stats.totalGraded > 0
                    ? Math.round(
                        (stats.totalCorrect / stats.totalGraded) * 100
                      )
                    : null;
                const chapterNum = String(chapter.order || idx + 1).padStart(
                  2,
                  "0"
                );
                const metrics = [
                  ["Topics", formatNumber(chapter.totalTopics ?? 0)],
                  ["Questions", formatNumber(stats?.totalQuestions ?? 0)],
                  ["Attempts", formatNumber(stats?.attemptsCount ?? 0)],
                  ["Accuracy", accuracy === null ? "—" : `${accuracy}%`],
                ];

                return (
                  <article
                    key={chapter.id}
                    className={`group relative rounded-2xl border bg-white p-5 shadow-sm shadow-slate-900/5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md motion-reduce:transform-none ${accent.card}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] ${accent.text}`}
                      >
                        <Layers size={13} aria-hidden="true" />
                        CHAPTER {chapterNum}
                      </span>
                      <span
                        className={`flex size-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition-colors group-hover:text-white ${accent.icon}`}
                      >
                        <ArrowRight size={16} aria-hidden="true" />
                      </span>
                    </div>

                    <h3 className="mt-3 text-lg font-extrabold tracking-tight">
                      {chapter.name}
                    </h3>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {chapter.prelimsAvailable !== false && (
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#354b9c]">
                          Prelims
                        </span>
                      )}
                      {chapter.mainsAvailable !== false && (
                        <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#1f8f8b]">
                          Mains
                        </span>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs">
                      {metrics.map(([label, value]) => (
                        <div key={label}>
                          <span className="block text-slate-500">{label}</span>
                          <strong className="mt-0.5 block text-base font-extrabold tabular-nums">
                            {value}
                          </strong>
                        </div>
                      ))}
                    </div>

                    {/* Invisible button that makes the whole card clickable */}
                    <button
                      type="button"
                      onClick={() => openChapter(chapter)}
                      aria-label={`Open ${chapter.name}`}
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