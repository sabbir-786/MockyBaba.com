import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Brain,
  Calculator,
  ChevronRight,
  Edit3,
  GraduationCap,
  RefreshCw,
  User,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getUserExamHistory } from "../services/examService";
import { DEFAULT_CHAPTERS } from "../services/topicService";
import { getTopUsers } from "../services/leaderboardService";
import Hero from "../components/Hero";
import SubjectCard from "../components/SubjectCard";

const HOME_LEADERBOARD_LIMIT = 5;

const LEADERBOARD_TABS = [
  { value: "totalMarks", label: "Top Scorers" },
  { value: "totalAttempted", label: "Most Attempted" },
];

const RANK_STYLES = [
  "border-amber-200 bg-amber-50 text-amber-800",
  "border-slate-200 bg-slate-100 text-slate-700",
  "border-orange-200 bg-orange-50 text-orange-800",
];

const SUBJECTS = [
  {
    id: "reasoning",
    name: "Reasoning",
    label: "LOGICAL THINKING",
    number: "01",
    icon: Brain,
    description:
      "Practice seating arrangements, puzzles, syllogisms, inequalities, blood relations and series.",
    topics: ["Puzzles", "Syllogism", "Seating"],
  },
  {
    id: "aptitude",
    name: "Quantitative Aptitude",
    label: "NUMERICAL ABILITY",
    number: "02",
    icon: Calculator,
    description:
      "Build speed and accuracy in data interpretation, simplification, number series and arithmetic.",
    topics: ["Data Interpretation", "Arithmetic", "Speed Maths"],
  },
  {
    id: "manual",
    name: "Manual Practice",
    label: "YOUR PRACTICE SPACE",
    number: "03",
    icon: Edit3,
    description:
      "Create custom OMR-style tests with flexible question counts, timers and self-grading.",
    topics: ["Custom Tests", "OMR Sheets", "Self-Grading"],
  },
];

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";

function getCurriculumCounts(subjectId) {
  const chapters = DEFAULT_CHAPTERS?.[subjectId] || [];
  return {
    chapters: chapters.length,
    topicCount: chapters.reduce(
      (sum, chapter) => sum + (Number(chapter.totalTopics) || 0),
      0
    ),
  };
}

function getAttemptStats(items) {
  return items.reduce(
    (result, attempt) => {
      const correct = Math.max(0, Number(attempt.correctAnswers) || 0);
      const wrong = Math.max(0, Number(attempt.wrongAnswers) || 0);
      result.sessions += 1;
      result.attempted += Math.max(0, Number(attempt.attemptedQuestions) || 0);
      result.correct += correct;
      result.graded += correct + wrong;
      return result;
    },
    { sessions: 0, attempted: 0, correct: 0, graded: 0 }
  );
}

function Avatar({ src }) {
  const [failedSrc, setFailedSrc] = useState(null);

  if (!src || failedSrc === src) {
    return (
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-brand-blue/20 bg-brand-soft text-brand-blue">
        <User size={16} aria-hidden="true" />
      </span>
    );
  }

  return (
    <img
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className="size-9 shrink-0 rounded-full border border-brand-navy/10 object-cover"
    />
  );
}

function HomeLeaderboard({ currentUserId, onViewAll, onOpenUser }) {
  const [tab, setTab] = useState("totalMarks");
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);

    (async () => {
      try {
        const data = await getTopUsers(tab);
        if (active) setUsers(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Failed to load leaderboard:", error);
        if (active) setFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [tab, currentUserId, retryKey]);

  return (
    <section className="flex min-w-0 flex-col" aria-labelledby="leaderboard-title">
      <div className="mb-4 flex flex-col gap-3">
        <div>
          <h2
            id="leaderboard-title"
            className="text-xl font-bold tracking-tight text-brand-navy sm:text-2xl"
          >
            Leaderboard
          </h2>
          <p className="mt-1.5 text-sm leading-6 text-slate-500">
            Top {HOME_LEADERBOARD_LIMIT} aspirants. Tap a user to view details.
          </p>
        </div>

        <div
          className="grid w-full grid-cols-2 gap-1 rounded-2xl border border-brand-navy/10 bg-brand-bg p-1"
          role="group"
          aria-label="Sort leaderboard"
        >
          {LEADERBOARD_TABS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={tab === item.value}
              onClick={() => setTab(item.value)}
              className={`min-h-10 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors motion-reduce:transition-none ${focusRing} ${
                tab === item.value
                  ? "bg-white text-brand-blue shadow-sm ring-1 ring-brand-blue/15"
                  : "text-slate-600 hover:bg-brand-soft hover:text-brand-navy"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-brand-navy/10 bg-white shadow-sm shadow-brand-navy/5">
        {loading ? (
          <p role="status" className="py-10 text-center text-sm text-slate-500">
            Loading leaderboard...
          </p>
        ) : failed ? (
          <div role="alert" className="px-4 py-10 text-center text-sm text-amber-900">
            <p>Could not load the leaderboard.</p>
            <button
              type="button"
              onClick={() => setRetryKey((key) => key + 1)}
              className="mt-3 inline-flex items-center gap-2 font-semibold underline underline-offset-4"
            >
              <RefreshCw size={15} aria-hidden="true" /> Retry
            </button>
          </div>
        ) : users.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500">
            No ranked users yet. Finish a practice set to appear here.
          </p>
        ) : (
          <ol className="divide-y divide-slate-100">
            {users.slice(0, HOME_LEADERBOARD_LIMIT).map((user, index) => {
              const isMe = user.userId === currentUserId;

              return (
                <li key={user.id}>
                  <button
                    type="button"
                    onClick={() => onOpenUser(user)}
                    className={`flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-brand-bg motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-blue ${
                      isMe ? "bg-brand-soft/60" : ""
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold tabular-nums ${
                          RANK_STYLES[index] ||
                          "border-slate-200 bg-slate-50 text-slate-600"
                        }`}
                      >
                        {index + 1}
                      </span>

                      <Avatar src={user.photoURL} />

                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-brand-navy">
                            {user.displayName || "Student"}
                          </span>
                          {isMe && (
                            <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-semibold text-brand-blue">
                              You
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {user.totalSets || 0} sets, {user.accuracy || 0}% accuracy
                        </span>
                      </span>
                    </span>

                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-sm font-bold tabular-nums text-brand-navy">
                        {tab === "totalMarks"
                          ? `${user.totalMarks ?? 0} pts`
                          : `${user.totalAttempted ?? 0} Qs`}
                      </span>
                      <ChevronRight
                        size={16}
                        className="text-slate-400"
                        aria-hidden="true"
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}

        <button
          type="button"
          onClick={onViewAll}
          className="flex min-h-12 w-full items-center justify-center gap-2 border-t border-slate-100 bg-brand-bg px-4 py-3 text-sm font-semibold text-brand-blue transition-colors hover:bg-brand-soft motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-blue"
        >
          View Top 10 <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

export default function Home() {
  const { userProfile, currentUser } = useAuth();
  const navigate = useNavigate();

  const [attempts, setAttempts] = useState([]);
  const [loadingStats, setLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadStats() {
      if (!currentUser?.uid) {
        if (active) {
          setAttempts([]);
          setStatsError(false);
          setLoadingStats(false);
        }
        return;
      }

      setLoadingStats(true);
      setStatsError(false);
      try {
        const history = await getUserExamHistory(currentUser.uid);
        if (active) setAttempts(Array.isArray(history) ? history : []);
      } catch (error) {
        console.error("Failed to load exam history:", error);
        if (active) {
          setAttempts([]);
          setStatsError(true);
        }
      } finally {
        if (active) setLoadingStats(false);
      }
    }

    loadStats();
    return () => {
      active = false;
    };
  }, [currentUser?.uid, reloadKey]);

  const displayName =
    userProfile?.displayName ||
    currentUser?.displayName ||
    currentUser?.email?.split("@")[0] ||
    "Aspirant";
  const firstName = displayName.trim().split(/\s+/)[0] || "Aspirant";

  const summaries = useMemo(
    () =>
      SUBJECTS.map((subject) => ({
        ...subject,
        ...getCurriculumCounts(subject.id),
        ...getAttemptStats(
          attempts.filter(
            (attempt) =>
              String(attempt.subjectId || "").toLowerCase() === subject.id
          )
        ),
      })),
    [attempts]
  );

  const totals = useMemo(() => getAttemptStats(attempts), [attempts]);
  const statsUnavailable = loadingStats || statsError;

  const openSubject = (subjectId) => navigate(`/subject/${subjectId}`);
  const openStatistics = () => navigate("/statistics");
  const openLeaderboard = () => navigate("/leaderboard");
  const openLeaderboardUser = (user) =>
    navigate(`/leaderboard/${user.userId}`, { state: { profile: user } });

  return (
    // Full width, no max-w / mx-auto. flex-1 fills the height Layout gives us.
    <main className="flex w-full min-w-0 flex-1 flex-col gap-5 px-4 py-4 text-slate-700 sm:px-6 lg:gap-6 lg:px-8 lg:py-5 2xl:px-12">
      <Hero
        firstName={firstName}
        totals={totals}
        statsUnavailable={statsUnavailable}
        onStartPractice={() => openSubject("reasoning")}
        onOpenStatistics={openStatistics}
      />

      {statsError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <span>
            Could not load your practice history. Your saved results have not
            been changed.
          </span>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="inline-flex min-h-10 items-center gap-2 font-semibold underline underline-offset-4 hover:text-amber-700"
          >
            <RefreshCw size={15} aria-hidden="true" /> Retry
          </button>
        </div>
      )}

      {/* Main area: subjects on the left, leaderboard on the right (laptop+).
          Stacks on tablet/mobile with subjects first. */}
      <div className="grid min-w-0 flex-1 grid-cols-1 content-start gap-6 lg:grid-cols-12 lg:items-start">
        {/* Subject Cards */}
        <section
          id="subjects"
          className="min-w-0 scroll-mt-24 lg:col-span-8 xl:col-span-9"
          aria-labelledby="subject-title"
        >
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="subject-title"
                className="text-xl font-bold tracking-tight text-brand-navy sm:text-2xl"
              >
                Choose your practice subject
              </h2>
              <p className="mt-1.5 text-sm leading-6 text-slate-500">
                Focused question practice for your bank exam preparation.
              </p>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-navy/10 bg-white px-4 py-2 text-xs font-medium text-slate-600">
              <span
                className="size-2 rounded-full bg-brand-blue"
                aria-hidden="true"
              />
              3 practice modes
            </span>
          </div>

          {/* auto-fit: 1 column on phones, 2-3 on laptops, never overflows */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-4">
            {summaries.map((subject) => (
              <SubjectCard
                key={subject.id}
                subject={subject}
                loading={loadingStats}
                failed={statsError}
                onOpen={openSubject}
              />
            ))}
          </div>
        </section>

        {/* Leaderboard */}
        <div className="min-w-0 lg:col-span-4 xl:col-span-3">
          <HomeLeaderboard
            currentUserId={currentUser?.uid}
            onViewAll={openLeaderboard}
            onOpenUser={openLeaderboardUser}
          />
        </div>
      </div>

      {/* Bottom CTA */}
      <section className="flex flex-col items-start gap-4 rounded-2xl border border-brand-blue/15 bg-brand-soft/60 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-brand-blue/15 bg-white text-brand-blue">
            <GraduationCap size={22} aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-bold text-brand-navy">
              Consistency makes the difference.
            </h3>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Practice regularly, review mistakes, and improve speed and
              accuracy.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => openSubject("reasoning")}
          className={`inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-brand-blue/20 bg-white px-4 py-2.5 text-sm font-semibold text-brand-blue transition-colors hover:bg-brand-soft motion-reduce:transition-none sm:w-auto ${focusRing}`}
        >
          Keep practicing <ArrowRight size={16} aria-hidden="true" />
        </button>
      </section>
    </main>
  );
}