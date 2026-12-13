import React, { useId, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Hash,
  Layers,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { DEFAULT_CHAPTERS } from "../services/topicService";

/*
  Data shape this component reads (all fields optional except id / name):

  subject = {
    id, name, accuracy, attempted, marks, totalQ, correct, wrong, secPerQ,
    chapters: [chapter]
  }

  chapter = {
    id, name, accuracy, attempted, marks, totalQ, correct, wrong, secPerQ,
    sets,                                   // number of sets (falls back to tests.length)
    topics: [{ name, accuracy }],
    tests:  [test]
  }

  test = {
    id, title,                              // title falls back to chapter name
    series,                                 // e.g. "Raftar 1000Q"
    range,                                  // e.g. "161 To 180"
    date,                                   // Date | ISO string | Firestore Timestamp | ms
    marks, totalQ, correct, wrong,
    time,                                   // seconds (number) or ready-made text "31m 33s"
    accuracy                                // optional, else correct / (correct + wrong)
  }

  Two parts:
    <SubjectCardStatics subjects onSelectSubject(id) />
        the subject cards (with a search box). Tapping one calls onSelectSubject.
    <ChapterCollapseList subject onSelectChapter onSelectTest onReattempt />
        the subject page: searchable chapters as collapsible cards, each opens its
        score cards. onReattempt is optional: without it the small reattempt button
        is hidden.
*/

const WEAK_BELOW = 60;
const STRONG_FROM = 80;
const MIN_ATTEMPTED = 5;

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";

const TONES = {
  emerald: {
    bar: "bg-emerald-500",
    text: "text-emerald-700",
    chip: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  amber: {
    bar: "bg-amber-500",
    text: "text-amber-700",
    chip: "border-amber-200 bg-amber-50 text-amber-800",
  },
  rose: {
    bar: "bg-rose-500",
    text: "text-rose-700",
    chip: "border-rose-200 bg-rose-50 text-rose-800",
  },
  slate: {
    bar: "bg-slate-300",
    text: "text-slate-500",
    chip: "border-slate-200 bg-slate-50 text-slate-600",
  },
};

/* Light tint per subject. Full class strings so Tailwind can see them. */
const THEMES = {
  sky: {
    card: "border-sky-100 bg-gradient-to-br from-sky-50 to-white hover:border-sky-300",
    badge: "bg-sky-100 text-sky-700",
  },
  violet: {
    card: "border-violet-100 bg-gradient-to-br from-violet-50 to-white hover:border-violet-300",
    badge: "bg-violet-100 text-violet-700",
  },
  orange: {
    card: "border-orange-100 bg-gradient-to-br from-orange-50 to-white hover:border-orange-300",
    badge: "bg-orange-100 text-orange-700",
  },
  teal: {
    card: "border-teal-100 bg-gradient-to-br from-teal-50 to-white hover:border-teal-300",
    badge: "bg-teal-100 text-teal-700",
  },
  indigo: {
    card: "border-indigo-100 bg-gradient-to-br from-indigo-50 to-white hover:border-indigo-300",
    badge: "bg-indigo-100 text-indigo-700",
  },
  fuchsia: {
    card: "border-fuchsia-100 bg-gradient-to-br from-fuchsia-50 to-white hover:border-fuchsia-300",
    badge: "bg-fuchsia-100 text-fuchsia-700",
  },
};
const THEME_ORDER = ["sky", "violet", "orange", "teal", "indigo", "fuchsia"];

const themeFor = (name = "", index = 0) => {
  const n = name.toLowerCase();
  if (/reason/.test(n)) return THEMES.violet;
  if (/quant|aptitude|math|simpl/.test(n)) return THEMES.sky;
  if (/english/.test(n)) return THEMES.orange;
  if (/general|awareness|\bgk\b|\bga\b/.test(n)) return THEMES.teal;
  if (/computer/.test(n)) return THEMES.indigo;
  return THEMES[THEME_ORDER[index % THEME_ORDER.length]];
};

// Remembers what was open, so coming Back from a test's details page shows the
// same subject and chapters again (module level = survives the page unmounting).
let remembered = { subjectId: null, openIds: [], query: "" };

/* ---------- helpers ---------- */

const trim1 = (n) => (Number.isInteger(n) ? String(n) : Number(n).toFixed(1));

const toneOfAccuracy = (accuracy) => {
  if (accuracy == null) return "slate";
  if (accuracy < WEAK_BELOW) return "rose";
  if (accuracy >= STRONG_FROM) return "emerald";
  return "amber";
};

const statusOf = (accuracy, attempted) => {
  if (accuracy == null || attempted < MIN_ATTEMPTED)
    return { label: "Not enough data", tone: "slate" };
  const tone = toneOfAccuracy(accuracy);
  const label =
    tone === "rose" ? "Weak" : tone === "emerald" ? "Strong" : "Average";
  return { label, tone };
};

const toDateObj = (d) => {
  if (d == null || d === "") return null;
  const x = typeof d?.toDate === "function" ? d.toDate() : new Date(d);
  return Number.isNaN(x.getTime()) ? null : x;
};

const formatDate = (d) => {
  const x = toDateObj(d);
  if (!x) return typeof d === "string" ? d : "";
  const day = x.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const time = x
    .toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .toLowerCase();
  return `${day}, ${time}`;
};

const formatDuration = (t) => {
  if (t == null || t === "") return "";
  if (typeof t === "string") return t;
  const s = Math.round(t);
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return m ? `${m}m ${String(sec).padStart(2, "0")}s` : `${sec}s`;
};

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// A chapter's saved tests: normally chapter.tests; chapter.sets is accepted too if it is an array.
const testsOf = (chapter) =>
  Array.isArray(chapter.tests)
    ? chapter.tests
    : Array.isArray(chapter.sets)
      ? chapter.sets
      : [];

// Position of a chapter in the main chapter list (unknown chapters go last).
const chapterOrder = (subjectId, chapter) => {
  const match = (DEFAULT_CHAPTERS[subjectId] || []).find(
    (c) => c.id === chapter.id || c.name === chapter.name,
  );
  return match?.order ?? Number.MAX_SAFE_INTEGER;
};

/* ---------- small building blocks ---------- */

function Chip({ tone, children }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TONES[tone].chip}`}
    >
      {children}
    </span>
  );
}

function Stat({ label, value, valueClass }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-100 bg-white/80 px-2 py-2 text-center">
      <p
        className={`text-base font-extrabold tabular-nums leading-tight ${valueClass}`}
      >
        {value}
      </p>
      <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500">
        {label}
      </p>
    </div>
  );
}

function SearchBox({ value, onChange, placeholder }) {
  return (
    <div className="relative w-full sm:w-64">
      <Search
        size={14}
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
        enterKeyHint="search"
        className={`h-9 w-full rounded-full border border-slate-200 bg-white pl-8 pr-8 text-xs font-medium text-slate-800 placeholder:text-slate-400 hover:border-slate-300 focus:border-emerald-400 ${focusRing}`}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className={`absolute right-1.5 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 ${focusRing}`}
        >
          <X size={13} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function ScoreLine({ item, sets }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
      <span>
        Score:{" "}
        <strong className="font-semibold text-slate-700">
          {trim1(item.marks ?? 0)}/{item.totalQ ?? 0}
        </strong>
      </span>
      <span>
        <strong className="font-semibold text-emerald-700">
          {item.correct ?? 0}
        </strong>{" "}
        right
      </span>
      <span>
        <strong className="font-semibold text-rose-700">
          {item.wrong ?? 0}
        </strong>{" "}
        wrong
      </span>
      <span>{item.attempted ?? 0} attempted</span>
      {sets != null && <span>{plural(sets, "test", "tests")}</span>}
      {item.secPerQ != null && <span>{item.secPerQ}s per Q</span>}
    </p>
  );
}

/* ---------- subject cards (tap to open the subject page) ---------- */

function SubjectCard({ subject, index, onOpen }) {
  const st = statusOf(subject.accuracy, subject.attempted);
  const theme = themeFor(subject.name, index);
  const count = subject.chapters?.length ?? 0;

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group flex w-full min-w-0 cursor-pointer flex-col rounded-3xl border p-4 text-left shadow-2xs transition-colors motion-reduce:transition-none sm:p-5 ${theme.card} ${focusRing}`}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-base font-extrabold ${theme.badge}`}
        >
          {subject.name?.charAt(0)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold text-slate-900 sm:text-base">
            {subject.name}
          </p>
          <div className="mt-1">
            <Chip tone={st.tone}>{st.label}</Chip>
          </div>
        </div>
      </div>

      <div className="mt-4">
        <p
          className={`text-4xl font-extrabold tabular-nums leading-none ${TONES[st.tone].text}`}
        >
          {subject.accuracy == null ? "--" : `${subject.accuracy}%`}
        </p>
        <p className="mt-1 text-xs font-medium text-slate-500">accuracy</p>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <Stat
          label="Right"
          value={subject.correct ?? 0}
          valueClass="text-emerald-700"
        />
        <Stat
          label="Wrong"
          value={subject.wrong ?? 0}
          valueClass="text-rose-700"
        />
        <Stat
          label="Attempted"
          value={subject.attempted ?? 0}
          valueClass="text-slate-800"
        />
      </div>

      <p className="mt-3 text-xs text-slate-500">
        Score{" "}
        <strong className="font-semibold text-slate-700">
          {trim1(subject.marks ?? 0)}/{subject.totalQ ?? 0}
        </strong>
        {subject.secPerQ != null && (
          <>
            <span className="mx-2 text-slate-300" aria-hidden="true">
              |
            </span>
            <strong className="font-semibold text-slate-700">
              {subject.secPerQ}s
            </strong>{" "}
            per Q
          </>
        )}
      </p>

      <span className="mt-3 flex items-center justify-between gap-1 border-t border-slate-200/70 pt-3 text-xs font-bold text-emerald-700">
        {plural(count, "chapter", "chapters")}
        <ChevronRight
          size={16}
          aria-hidden="true"
          className="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </span>
    </button>
  );
}

export default function SubjectCardStatics({ subjects = [], onSelectSubject }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  // Keep each subject's original index so its colour does not change while searching
  const shown = subjects
    .map((subject, index) => ({ subject, index }))
    .filter(({ subject }) => !q || subject.name?.toLowerCase().includes(q));

  return (
    <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">
            Subjects
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Lowest accuracy first. Tap a subject to open its chapters.
          </p>
        </div>
        {subjects.length > 1 && (
          <SearchBox
            value={query}
            onChange={setQuery}
            placeholder="Search subjects"
          />
        )}
      </div>

      {shown.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
          {subjects.length === 0
            ? "No subjects yet."
            : `No subject matches "${query.trim()}".`}
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3">
          {shown.map(({ subject, index }) => (
            <SubjectCard
              key={subject.id}
              subject={subject}
              index={index}
              onOpen={() => onSelectSubject?.(subject.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/* ---------- level 2: chapters (tap to expand and see the sets) ---------- */

function ChapterCard({
  chapter,
  subject,
  open,
  onToggle,
  onOpenTest,
  onReattempt,
}) {
  const st = statusOf(chapter.accuracy, chapter.attempted);
  const list = testsOf(chapter);
  const sets = typeof chapter.sets === "number" ? chapter.sets : list.length;
  const topics = chapter.topics ?? [];
  const panelId = useId();

  // Newest first. Array.sort is stable, so tests without a date keep their order.
  const tests = open
    ? [...list].sort(
        (a, b) =>
          (toDateObj(b.date)?.getTime() ?? 0) -
          (toDateObj(a.date)?.getTime() ?? 0),
      )
    : [];

  return (
    <div
      className={`min-w-0 rounded-2xl border bg-white shadow-2xs transition-colors motion-reduce:transition-none ${
        open ? "border-emerald-300" : "border-slate-200"
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={`group flex w-full cursor-pointer items-center gap-3 rounded-2xl p-3 text-left transition-colors hover:bg-emerald-50/30 motion-reduce:transition-none sm:gap-4 sm:p-4 ${focusRing}`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-sm font-extrabold text-slate-900 sm:text-base">
              {chapter.name}
            </p>
            <Chip tone={st.tone}>{st.label}</Chip>
          </div>
          <div className="mt-1.5">
            <ScoreLine item={chapter} sets={sets} />
          </div>
        </div>

        <span
          className={`shrink-0 text-xl font-extrabold tabular-nums sm:text-2xl ${TONES[st.tone].text}`}
        >
          {chapter.accuracy == null ? "--" : `${chapter.accuracy}%`}
        </span>

        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 group-hover:border-emerald-300 group-hover:text-emerald-700">
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={`transition-transform motion-reduce:transition-none ${
              open ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>

      {open && (
        <div
          id={panelId}
          className="border-t border-slate-100 p-3 sm:p-4"
        >
          {topics.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">
                Topics:
              </span>
              {topics.map((t) => (
                <Chip key={t.key ?? t.name} tone={toneOfAccuracy(t.accuracy)}>
                  {t.name}: {t.accuracy == null ? "--" : `${t.accuracy}%`}
                </Chip>
              ))}
            </div>
          )}

          {tests.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 p-5 text-center text-sm text-slate-500">
              No tests saved in this chapter yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {tests.map((test, i) => (
                <TestCard
                  key={test.id ?? i}
                  test={test}
                  chapterName={chapter.name}
                  onOpen={() => onOpenTest?.(test, chapter, subject)}
                  onReattempt={
                    onReattempt
                      ? () => onReattempt(test, chapter, subject)
                      : undefined
                  }
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ChapterCollapseList({
  subject,
  onSelectChapter,
  onSelectTest,
  onReattempt,
}) {
  const restored = remembered.subjectId === subject.id;
  const [openIds, setOpenIds] = useState(
    () => new Set(restored ? remembered.openIds : []),
  );
  const [query, setQuery] = useState(restored ? remembered.query : "");

  // Keep the open chapters and the search text for when the person comes Back
  const remember = (patch) => {
    const base =
      remembered.subjectId === subject.id
        ? remembered
        : { openIds: [], query: "" };
    remembered = { ...base, subjectId: subject.id, ...patch };
  };

  // Same order as the main chapter list.
  const sorted = [...(subject.chapters ?? [])].sort(
    (a, b) => chapterOrder(subject.id, a) - chapterOrder(subject.id, b),
  );
  const q = query.trim().toLowerCase();
  const chapters = q
    ? sorted.filter(
        (c) =>
          c.name?.toLowerCase().includes(q) ||
          (c.topics ?? []).some((t) => t.name?.toLowerCase().includes(q)),
      )
    : sorted;

  const toggle = (id) => {
    const next = new Set(openIds);
    const wasOpen = next.has(id);
    if (wasOpen) next.delete(id);
    else next.add(id);
    setOpenIds(next);
    remember({ openIds: [...next] });
    if (!wasOpen) onSelectChapter?.(subject.id, id);
  };

  const search = (value) => {
    setQuery(value);
    remember({ query: value });
  };

  return (
    <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">
            Chapters
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Tap a chapter to show all its score cards.
          </p>
        </div>
        {sorted.length > 0 && (
          <SearchBox
            value={query}
            onChange={search}
            placeholder="Search chapters or topics"
          />
        )}
      </div>

      {sorted.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
          No chapters yet. Finish a set in this subject and it will show up
          here.
        </p>
      ) : chapters.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
          {`No chapter or topic matches "${query.trim()}".`}
        </p>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          {chapters.map((chapter) => (
            <ChapterCard
              key={chapter.id}
              chapter={chapter}
              subject={subject}
              open={openIds.has(chapter.id)}
              onToggle={() => toggle(chapter.id)}
              onOpenTest={onSelectTest}
              onReattempt={onReattempt}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/* ---------- level 3: set (test) score card ---------- */

function TestCard({ test, chapterName, onOpen, onReattempt }) {
  const correct = test.correct ?? 0;
  const wrong = test.wrong ?? 0;
  const total = test.totalQ ?? test.total ?? correct + wrong;
  const marks = test.marks ?? correct;
  const accuracy =
    test.accuracy ??
    (correct + wrong > 0 ? Math.round((correct / (correct + wrong)) * 100) : null);
  const tone = toneOfAccuracy(accuracy);
  const date = formatDate(test.date);
  const time = formatDuration(test.time);

  return (
    <div className="flex min-w-0 items-center rounded-xl border border-slate-200 bg-white transition-colors hover:border-emerald-300 hover:bg-emerald-50/30 motion-reduce:transition-none">
      <button
        type="button"
        onClick={onOpen}
        title="Open score details"
        className={`group flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-xl py-2 pl-2.5 text-left ${
          onReattempt ? "pr-1.5" : "pr-2.5"
        } ${focusRing}`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <p className="text-xs font-bold text-slate-900">
              {test.title ?? chapterName}
            </p>
            {test.series && (
              <span className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-slate-50 px-1 text-[10px] font-semibold leading-4 text-slate-700">
                <Layers size={9} aria-hidden="true" />
                {test.series}
              </span>
            )}
            {test.range && (
              <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1 text-[10px] font-semibold leading-4 text-slate-700">
                <Hash size={9} aria-hidden="true" />
                {test.range}
              </span>
            )}
          </div>

          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] leading-4 text-slate-500">
            {date && <span>{date}</span>}
            <span>
              <strong className="font-semibold text-slate-700">
                {trim1(marks)}/{total}
              </strong>
            </span>
            <span>
              <strong className="font-semibold text-emerald-700">
                {correct}
              </strong>{" "}
              right
            </span>
            <span>
              <strong className="font-semibold text-rose-700">{wrong}</strong>{" "}
              wrong
            </span>
            {time && <span>{time}</span>}
          </p>
        </div>

        <span
          className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums ${TONES[tone].chip}`}
        >
          {accuracy == null ? "--" : `${accuracy}%`}
        </span>
        <ChevronRight
          size={14}
          aria-hidden="true"
          className="shrink-0 text-slate-400 group-hover:text-emerald-600"
        />
      </button>

      {onReattempt && (
        <button
          type="button"
          onClick={onReattempt}
          title="Reattempt (replaces this saved score)"
          aria-label="Reattempt this test"
          className={`mr-1.5 flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-800 transition-colors hover:border-amber-300 hover:bg-amber-100 motion-reduce:transition-none ${focusRing}`}
        >
          <RotateCcw size={13} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}