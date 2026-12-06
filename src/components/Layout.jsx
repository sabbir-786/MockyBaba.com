import React from "react";
import { Outlet } from "react-router-dom";
import NavigationBar from "./NavigationBar";
import Footer from "./Footer";

export default function Layout() {
  return (
    <div className="flex min-h-screen min-h-dvh w-full flex-col bg-slate-50 font-sans text-slate-900 antialiased">
      <NavigationBar />

      {/* flex-1 + min-w-0 lets the page fill all remaining height and
          prevents wide children (tables) from forcing horizontal scroll */}
      <div className="flex min-w-0 flex-1 flex-col">
        <Outlet />
      </div>

      <Footer />
    </div>
  );
}