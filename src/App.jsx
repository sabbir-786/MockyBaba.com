import React, { useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import Layout from "./components/Layout";
import AuthPage from "./pages/AuthPage";
import Home from "./pages/Home";
import SubjectDashboard from "./pages/SubjectDashboard";
import ChapterDashboard from "./pages/ChapterDashboard";
import TopicDashboard from "./pages/TopicDashboard";
import PracticeSetup from "./pages/PracticeSetup";
import PracticeSheet from "./pages/PracticeSheet";
import PracticeGrading from "./pages/PracticeGrading";
import PracticeResult from "./pages/PracticeResult";
import Statistics from "./pages/Statistics";
import ScoreView from "./pages/ScoreView";
import Leaderboard from "./pages/Leaderboard";
import UserProfileView from "./pages/UserProfileView";
import ScoreCard from "./pages/ScoreCard";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

const protect = (element) => <ProtectedRoute>{element}</ProtectedRoute>;

export default function App() {
  return (
    <div className="app-container">
      <ScrollToTop />

      <div id="main-content" className="app-main" tabIndex={-1}>
        <Routes>
          {/* Public Auth Routes (no NavigationBar or Footer) */}
          <Route path="/login" element={<AuthPage />} />
          <Route path="/signup" element={<AuthPage />} />
          <Route path="/auth" element={<AuthPage />} />

          {/* Distraction-free Active Practice Routes (protected, no Layout) */}
          <Route path="/practice/sheet" element={protect(<PracticeSheet />)} />
          <Route path="/practice/grading" element={protect(<PracticeGrading />)} />

          {/* Authenticated Routes WITH shared NavigationBar & Footer */}
          <Route element={protect(<Layout />)}>
            <Route path="/" element={<Home />} />
            <Route path="/subject/:subjectId" element={<SubjectDashboard />} />
            <Route path="/chapter/:chapterId" element={<ChapterDashboard />} />
            <Route
              path="/chapter/:chapterId/:level/topics"
              element={<TopicDashboard />}
            />

            <Route path="/practice/setup" element={<PracticeSetup />} />
            <Route path="/practice/result" element={<PracticeResult />} />

            {/* Statistics & Score Cards */}
            <Route path="/statistics" element={<Statistics />} />
            <Route path="/statistics/:attemptId" element={<ScoreView />} />
            <Route path="/scorecards" element={<ScoreCard />} />

            {/* Leaderboard */}
            <Route path="/leaderboard" element={<Leaderboard />} />
            <Route path="/leaderboard/:userId" element={<UserProfileView />} />

            {/* Later phases (uncomment as each file is created) */}
            {/* <Route
              path="/admin"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            /> */}
          </Route>

          {/* Catch-all fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </div>
  );
}