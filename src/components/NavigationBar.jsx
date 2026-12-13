import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  FileText,
  Home,
  LogOut,
  Menu,
  Target,
  Trophy,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import logo from "../assets/logo.png";

const NAV_ITEMS = [
  { path: "/", label: "Home", icon: Home },
  { path: "/statistics", label: "Statistics", icon: BarChart3 },
  { path: "/scorecards", label: "Score Cards", icon: FileText },
  { path: "/leaderboard", label: "Leaderboard", icon: Trophy },
];

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#354b9c]";

export default function NavigationBar() {
  const { userProfile, currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [menuOpen, setMenuOpen] = useState(false);
  const wrapperRef = useRef(null);

  const displayName =
    userProfile?.displayName ||
    currentUser?.displayName ||
    currentUser?.email?.split("@")[0] ||
    "Aspirant";

  const initials =
    displayName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "A";

  const targetExam = userProfile?.targetExam || "SBI PO";

  const isActive = (path) =>
    path === "/" ? location.pathname === "/" : location.pathname.startsWith(path);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const handleNavigate = (path) => {
    setMenuOpen(false);
    navigate(path);
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 bg-white/90 backdrop-blur-md supports-[backdrop-filter]:bg-white/80">
      <div
        ref={wrapperRef}
        className="relative flex w-full items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8 2xl:px-12"
      >
        {/* Brand */}
        <button
          type="button"
          onClick={() => handleNavigate("/")}
          className={`flex min-w-0 cursor-pointer items-center gap-3 rounded-xl text-left ${focusRing}`}
        >
          <img
            src={logo}
            alt=""
            className="size-10 shrink-0 rounded-xl object-contain ring-1 ring-slate-200/80"
          />
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold tracking-tight text-slate-900 sm:text-base">
              MockBaba
            </span>
            <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
              Practice, improve, succeed
            </span>
          </span>
        </button>

        {/* Desktop navigation */}
        <nav
          aria-label="Main"
          className="hidden items-center gap-1 rounded-full border border-slate-200/80 bg-slate-100/90 p-1 md:flex"
        >
          {NAV_ITEMS.map(({ path, label, icon: Icon }) => {
            const active = isActive(path);
            return (
              <button
                key={path}
                type="button"
                onClick={() => handleNavigate(path)}
                aria-current={active ? "page" : undefined}
                className={`flex cursor-pointer items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition-colors motion-reduce:transition-none ${focusRing} ${
                  active
                    ? "bg-[#354b9c] text-white shadow-sm"
                    : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
                }`}
              >
                <Icon
                  size={15}
                  className={active ? "text-white" : "text-slate-500"}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right side */}
        <div className="flex shrink-0 items-center gap-2.5">
          <span className="hidden max-w-44 items-center gap-2 rounded-full border border-blue-200/70 bg-[#ebf1fc] px-3.5 py-1.5 text-xs font-semibold text-[#233876] xl:flex">
            <span
              className="size-2 shrink-0 rounded-full bg-[#4b7bec]"
              aria-hidden="true"
            />
            <span className="truncate">{targetExam}</span>
          </span>

          {/* Mobile: hamburger */}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className={`flex size-10 cursor-pointer items-center justify-center rounded-xl border transition-colors motion-reduce:transition-none md:hidden ${focusRing} ${
              menuOpen
                ? "border-[#354b9c]/30 bg-[#ebf1fc] text-[#354b9c]"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {menuOpen ? (
              <X size={20} aria-hidden="true" />
            ) : (
              <Menu size={20} aria-hidden="true" />
            )}
          </button>

          {/* Desktop: avatar */}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Account menu"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className={`hidden size-9 cursor-pointer items-center justify-center rounded-full border text-xs font-bold transition-colors motion-reduce:transition-none md:flex ${focusRing} ${
              menuOpen
                ? "border-[#354b9c] bg-[#ebf1fc] text-[#354b9c]"
                : "border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200/70"
            }`}
          >
            {initials}
          </button>
        </div>

        {/* Dropdown */}
        {menuOpen && (
          <div
            role="menu"
            aria-label="Navigation menu"
            className="absolute inset-x-3 top-full z-50 mt-2 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-lg shadow-slate-900/10 sm:inset-x-6 md:inset-x-auto md:right-6 md:w-72 lg:right-8 2xl:right-12"
          >
            {/* User info */}
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-blue-200 bg-[#ebf1fc] text-sm font-bold text-[#354b9c]">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {displayName}
                </p>
                <p className="flex items-center gap-1.5 truncate text-xs text-slate-500">
                  <Target
                    size={12}
                    className="shrink-0 text-[#354b9c]"
                    aria-hidden="true"
                  />
                  <span className="truncate">{targetExam}</span>
                </p>
              </div>
            </div>

            {/* Links (mobile only) */}
            <div className="mt-2 space-y-1 md:hidden">
              {NAV_ITEMS.map(({ path, label, icon: Icon }) => {
                const active = isActive(path);
                return (
                  <button
                    key={path}
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavigate(path)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors motion-reduce:transition-none ${focusRing} ${
                      active
                        ? "bg-[#354b9c] text-white"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Icon
                      size={18}
                      className={active ? "text-white" : "text-slate-400"}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Logout */}
            <div className="mt-2 border-t border-slate-100 pt-2">
              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
              >
                <LogOut size={18} aria-hidden="true" />
                <span>Log out</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}