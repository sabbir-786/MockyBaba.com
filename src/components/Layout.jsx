import React from "react";
import { Outlet } from "react-router-dom";
import NavigationBar from "./NavigationBar";
import Footer from "./Footer";
import mathBg from "../assets/math-background.svg";

export default function Layout() {
  return (
    <div className="relative flex min-h-screen min-h-dvh w-full flex-col bg-[#f6f8fc] font-sans text-slate-900 antialiased">
      {/* Fixed math watermark background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center bg-no-repeat opacity-90"
        style={{ backgroundImage: `url(${mathBg})` }}
      />

      {/* Page content */}
      <div className="relative z-10 flex min-h-screen min-h-dvh w-full flex-col">
        <NavigationBar />

        <div className="flex min-w-0 flex-1 flex-col">
          <Outlet />
        </div>

        <Footer />
      </div>
    </div>
  );
}