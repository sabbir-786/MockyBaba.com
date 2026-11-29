import React from "react";
import { Outlet } from "react-router-dom";
import NavigationBar from "./NavigationBar";
import Footer from "./Footer";

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 font-sans text-slate-900 antialiased">
      <NavigationBar />

      <div className="flex-1">
        <Outlet />
      </div>

      <Footer />
    </div>
  );
}