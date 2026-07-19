"use client";

import { Printer } from "lucide-react";
import { useEffect } from "react";

export function TravelActions() {
  useEffect(() => {
    let previouslyOpen: HTMLDetailsElement[] = [];

    function expandForPrint() {
      const days = Array.from(document.querySelectorAll<HTMLDetailsElement>(".travel-day"));
      previouslyOpen = days.filter((day) => day.open);
      days.forEach((day) => {
        day.open = true;
      });
    }

    function restoreAfterPrint() {
      const openBeforePrint = new Set(previouslyOpen);
      document.querySelectorAll<HTMLDetailsElement>(".travel-day").forEach((day) => {
        day.open = openBeforePrint.has(day);
      });
    }

    window.addEventListener("beforeprint", expandForPrint);
    window.addEventListener("afterprint", restoreAfterPrint);

    return () => {
      window.removeEventListener("beforeprint", expandForPrint);
      window.removeEventListener("afterprint", restoreAfterPrint);
    };
  }, []);

  return (
    <button className="travel-print-button" type="button" onClick={() => window.print()}>
      <Printer aria-hidden="true" size={18} />
      <span>Skriv ut / spara som PDF</span>
    </button>
  );
}
