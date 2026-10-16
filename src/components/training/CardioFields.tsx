"use client";

import { useState } from "react";
import { Activity } from "lucide-react";
import { cardioTypes } from "@/features/training/cardio";
import { formatCardioType, type CardioIntensity, type CardioSession, type CardioType } from "@/features/training/types";

export type CardioValues = { type: CardioType; durationMin?: number; distanceMeters?: number; watts?: number; calories?: number; rpe: number; intensity: CardioIntensity; intervals: boolean; notes?: string };

export function CardioFields({ value, onChange, context = "Cardio", fixedType = false }: { value: CardioValues; onChange: (patch: Partial<CardioValues>) => void; context?: string; fixedType?: boolean }) {
  const erg = value.type === "rowing" || value.type === "skiErg";
  const distance = erg || ["running", "walking", "cycling"].includes(value.type);
  const numeric = (key: "durationMin" | "distanceMeters" | "watts" | "calories", label: string, aria: string, factor = 1) => <label><span>{label}</span><input type="number" min="0" step="any" inputMode="decimal" aria-label={aria} value={value[key] ? value[key]! / factor : ""} onChange={(event) => onChange({ [key]: Number(event.target.value) > 0 ? Number(event.target.value) * factor : undefined })} /></label>;
  return <div className="training-cardio-fields">
    {!fixedType ? <label><span>Type</span><select aria-label={`${context} type`} value={value.type} onChange={(event) => onChange({ type: event.target.value as CardioType, distanceMeters: undefined, durationMin: undefined, watts: undefined, calories: undefined })}>{cardioTypes.map((type) => <option key={type} value={type}>{formatCardioType(type)}</option>)}</select></label> : null}
    {erg ? numeric("distanceMeters", "Distance · meters", `${context === "Cardio" ? formatCardioType(value.type) : context} distance in meters`) : null}
    {numeric("durationMin", erg ? "Time · minutes (optional)" : "Time · minutes", `${context === "Cardio" ? "Cardio" : context} minutes`)}
    {distance && !erg ? numeric("distanceMeters", "Distance · km (optional)", `${context} distance in kilometers`, 1000) : null}
    {erg ? numeric("watts", "Average watts (optional)", `${context} watts`) : null}
    <label><span>Intensity</span><select aria-label={`${context} intensity`} value={value.intensity} onChange={(event) => { const intensity = event.target.value as CardioIntensity; onChange({ intensity, rpe: intensity === "hard" ? 8 : intensity === "moderate" ? 6 : 4 }); }}><option value="easy">Easy</option><option value="moderate">Moderate</option><option value="hard">Hard</option></select></label>
    <details className="training-cardio-details"><summary>More measurements</summary>
      <label><span>Effort · {value.rpe}/10</span><input type="range" min="1" max="10" aria-label={`${context} effort`} value={value.rpe} onChange={(event) => { const rpe = Number(event.target.value); onChange({ rpe, intensity: rpe >= 8 ? "hard" : rpe >= 6 ? "moderate" : "easy" }); }} /></label>
      {!erg ? numeric("watts", "Average watts (optional)", `${context} watts`) : null}
      {numeric("calories", "Calories (optional)", `${context} calories`)}
      <label className="training-checkbox-label"><input type="checkbox" aria-label={`${context} intervals`} checked={value.intervals} onChange={(event) => onChange({ intervals: event.target.checked })} /> Intervals</label>
      <label><span>Notes</span><textarea aria-label={`${context} notes`} value={value.notes ?? ""} onChange={(event) => onChange({ notes: event.target.value })} rows={2} /></label>
    </details>
  </div>;
}

export function CardioLogForm({ onSave, context = "Cardio" }: { onSave: (session: CardioSession) => void; context?: string }) {
  const [value, setValue] = useState<CardioValues>({ type: "crosstrainer", durationMin: 30, rpe: 4, intensity: "easy", intervals: false });
  const [saved, setSaved] = useState(false);
  return <form onSubmit={(event) => { event.preventDefault(); onSave({ ...value, id: `cardio-${crypto.randomUUID()}`, date: new Date().toISOString(), durationMin: value.durationMin ?? 0 }); setSaved(true); }}>
    <CardioFields value={value} context={context} onChange={(patch) => { setSaved(false); setValue((current) => ({ ...current, ...patch })); }} />
    <button type="submit" className="training-ghost-button training-ghost-button--wide" disabled={saved || !((value.durationMin ?? 0) > 0 || (value.distanceMeters ?? 0) > 0)}><Activity size={17} />{saved ? "Cardio logged" : "Log cardio"}</button>
  </form>;
}
