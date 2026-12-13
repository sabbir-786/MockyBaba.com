import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase/config";

const COLLECTION = "examAttempts";

function getTimestampMillis(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  const parsed = Date.parse(ts);
  return Number.isNaN(parsed) ? 0 : parsed;
}

const sortNewestFirst = (items) =>
  [...items].sort(
    (a, b) => getTimestampMillis(b.submittedAt) - getTimestampMillis(a.submittedAt)
  );

// Old records have no status field, so treat them as completed.
const isCompleted = (item) => !item.status || item.status === "completed";

/* ------------------------------------------------------------------ */
/* Accuracy                                                            */
/* ------------------------------------------------------------------ */
// Accuracy = (Correct Answers ÷ Total Attempted Questions) × 100
export const calculateAccuracy = (correct, attempted) =>
  attempted > 0 ? Math.round((correct / attempted) * 100) : 0;

// Saved attempts (including old ones) get the same formula when they are read.
// If a record has no counts, its stored accuracy is left unchanged.
const toAttempt = (docSnap) => {
  const data = { id: docSnap.id, ...docSnap.data() };
  const { correctAnswers, attemptedQuestions } = data;

  if (
    typeof correctAnswers !== "number" ||
    typeof attemptedQuestions !== "number"
  ) {
    return data;
  }

  return {
    ...data,
    accuracy: calculateAccuracy(correctAnswers, attemptedQuestions),
  };
};

/* ------------------------------------------------------------------ */
/* Build an attempt record from a finished practice session            */
/* ------------------------------------------------------------------ */
export const buildAttemptFromSession = (userId, session) => {
  const { startQuestion, endQuestion, answers = {}, meta = {} } = session;
  const totalQuestions = endQuestion - startQuestion + 1;

  let attempted = 0;
  let correct = 0;
  let wrong = 0;
  let ungraded = 0;
  const answerMap = {};

  for (let q = startQuestion; q <= endQuestion; q += 1) {
    const a = answers[q] || {};
    const userAnswer = a.userAnswer || null;
    const correctAnswer = a.correctAnswer || null;
    let result = null;

    if (userAnswer) {
      attempted += 1;
      if (correctAnswer) {
        result = userAnswer === correctAnswer ? "right" : "wrong";
        if (result === "right") correct += 1;
        else wrong += 1;
      } else {
        ungraded += 1;
      }
    }

    answerMap[q] = { userAnswer, correctAnswer, result };
  }

  const accuracy = calculateAccuracy(correct, attempted);

  const timeLimitMins = Number(session.timeLimitMins) || 0;
  const timeTakenSeconds = Number(session.timeSpent) || 0;
  const overtimeSeconds =
    timeLimitMins > 0 ? Math.max(0, timeTakenSeconds - timeLimitMins * 60) : 0;

  return {
    userId,
    status: "completed",
    source: "book_practice",

    // What was practised (TopicDashboard matches on topicId + examLevel)
    subjectId: meta.subjectId || null,
    chapterId: meta.chapterId || null,
    chapterName: meta.chapterName || null,
    topicId: meta.topicId || null,
    topicName: meta.topicName || null,
    examLevel: (meta.examLevel || "prelims").toLowerCase(),
    track: meta.track || null, // "clerk" | "po"
    bookName: (meta.bookName || session.bookName || "").trim(),
    setName: (meta.setName || session.setName || "").trim(),

    // Range
    startQuestion,
    endQuestion,
    totalQuestions,

    // Score
    attemptedQuestions: attempted,
    unattemptedQuestions: totalQuestions - attempted,
    correctAnswers: correct,
    wrongAnswers: wrong,
    ungradedQuestions: ungraded,
    accuracy,

    // Timing
    timeLimitMins,
    timerMode: session.timerMode || "negative",
    timeTakenSeconds,
    overtimeSeconds,
    startedAt: session.startedAt ? new Date(session.startedAt) : new Date(),

    // Per-question detail (used later for weak-topic analysis)
    answers: answerMap,
  };
};

/* ------------------------------------------------------------------ */
/* Write                                                               */
/* ------------------------------------------------------------------ */
export const saveExamAttempt = async (attemptData, { overwrite = false } = {}) => {
  const { id, ...data } = attemptData;
  const docRef = doc(db, COLLECTION, id);
  const payload = {
    ...data,
    submittedAt: serverTimestamp(),
  };

  if (overwrite) {
    await setDoc(docRef, payload);
  } else {
    await setDoc(docRef, payload, { merge: true });
  }

  return id;
};

// A reattempt may replace a saved score only if it is the same test.
const isSameTest = (saved, next) =>
  ["subjectId", "chapterId", "topicId", "startQuestion", "endQuestion"].every(
    (key) => (saved[key] ?? null) === (next[key] ?? null)
  );

export const savePracticeAttempt = async (
  userId,
  session,
  existingAttemptId = null
) => {
  if (!userId) throw new Error("You must be signed in to save results.");

  const targetId =
    existingAttemptId ||
    session?.reattemptId ||
    session?.meta?.reattemptId ||
    null;

  const attempt = buildAttemptFromSession(userId, session);

  // A leftover reattemptId must not overwrite a different test.
  let overwrite = false;
  if (targetId) {
    const snap = await getDoc(doc(db, COLLECTION, targetId));
    const saved = snap.exists() ? snap.data() : null;
    overwrite = Boolean(saved) && isSameTest(saved, attempt);

    // Keep the saved book, set and Clerk/PO if this session has none.
    if (overwrite) {
      attempt.bookName = attempt.bookName || saved.bookName || "";
      attempt.setName = attempt.setName || saved.setName || "";
      attempt.track = attempt.track || saved.track || null;
    }
  }

  const id = overwrite ? targetId : doc(collection(db, COLLECTION)).id;

  await saveExamAttempt({ id, ...attempt }, { overwrite });
  return id;
};

/* ------------------------------------------------------------------ */
/* Delete                                                              */
/* ------------------------------------------------------------------ */
/**
 * Deletes a single exam attempt by its document ID.
 */
export const deleteExamAttempt = async (attemptId) => {
  if (!attemptId) throw new Error("Attempt ID is required to delete.");
  await deleteDoc(doc(db, COLLECTION, attemptId));
};

/* ------------------------------------------------------------------ */
/* Read                                                                */
/* ------------------------------------------------------------------ */
export const getExamAttempt = async (attemptId) => {
  if (!attemptId) return null;
  const snap = await getDoc(doc(db, COLLECTION, attemptId));
  return snap.exists() ? toAttempt(snap) : null;
};

export const getUserExamHistory = async (userId) => {
  if (!userId) return [];

  const q = query(collection(db, COLLECTION), where("userId", "==", userId));
  const snapshot = await getDocs(q);

  return sortNewestFirst(snapshot.docs.map(toAttempt).filter(isCompleted));
};

export const getLatestTopicAttempt = async (userId, topicId, examLevel) => {
  if (!userId || !topicId) return null;
  const normalizedLevel = (examLevel || "prelims").toLowerCase();

  const history = await getUserExamHistory(userId);
  return (
    history.find(
      (item) =>
        item.topicId === topicId &&
        (item.examLevel || "prelims").toLowerCase() === normalizedLevel
    ) || null
  );
};

/* ------------------------------------------------------------------ */
/* Update                                                              */
/* ------------------------------------------------------------------ */
export async function updateExamAttemptMeta(attemptId, { bookName, setName }) {
  if (!attemptId) throw new Error("Attempt ID is required to update.");
  await updateDoc(doc(db, COLLECTION, attemptId), {
    bookName: (bookName || "").trim(),
    setName: (setName || "").trim(),
  });
}
// Moves a saved attempt to Clerk or PO
export async function updateExamAttemptTrack(attemptId, track) {
  await updateDoc(doc(db, COLLECTION, attemptId), { track });
}