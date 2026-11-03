"use client";

import { Activity, ArrowUpRight, ChartNoAxesCombined, Dumbbell, House, Library, UserRound } from "lucide-react";

type Section = "dashboard" | "workout" | "library" | "heatmap" | "progress" | "profile";
const primary = [
  { id: "dashboard", label: "Today", icon: House },
  { id: "workout", label: "Workout", icon: Dumbbell },
  { id: "library", label: "Library", icon: Library },
  { id: "progress", label: "Progress", icon: ChartNoAxesCombined }
] as const;

export function TrainingNavigation({ active, onNavigate }: { active: Section; onNavigate: (section: Section) => void }) {
  return <nav className="training-navigation" aria-label="Training app sections">
    <div className="training-navigation__top">
      <button type="button" className="training-wordmark" aria-label="SSK Coach home" onClick={() => onNavigate("dashboard")}><span>ssk<ArrowUpRight size={20} /></span><small>COACH</small></button>
      <div className="training-navigation__utilities">
        <button type="button" aria-label="Heatmap" title="Muscle recovery" aria-current={active === "heatmap" ? "page" : undefined} onClick={() => onNavigate("heatmap")}><Activity size={21} /></button>
        <button type="button" aria-label="Profile" title="Profile and settings" aria-current={active === "profile" ? "page" : undefined} onClick={() => onNavigate("profile")}><UserRound size={21} /></button>
      </div>
    </div>
    <div className="training-navigation__main">{primary.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={active === id ? "is-active" : ""} aria-current={active === id ? "page" : undefined} onClick={() => onNavigate(id)}><span className="training-navigation__icon"><Icon size={22} strokeWidth={1.7} /></span><span>{label}</span></button>)}</div>
  </nav>;
}
