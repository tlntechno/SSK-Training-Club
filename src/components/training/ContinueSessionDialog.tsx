"use client";

import { useEffect, useRef } from "react";
import { CalendarPlus, ListPlus } from "lucide-react";

/**
 * Starting a workout shortly after finishing one (2026-12-02: two strength exercises added after an AMRAP were logged
 * as a second session of the day). Asks whether this is more of the same session or a new one; part 2 is logged on its
 * own but counted as the same session (no "second session of the day" caution, one workout in the week).
 */
export function ContinueSessionDialog({ previousTitle, onContinue, onNewSession, onCancel }: {
  previousTitle: string;
  onContinue: () => void;
  onNewSession: () => void;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog ref={dialog} className="training-first-rating" aria-labelledby="continue-session-title" data-testid="continue-session" onCancel={(event) => { event.preventDefault(); onCancel(); }}>
      <section>
        <span className="training-label">You just trained</span>
        <h2 id="continue-session-title">Add this to {previousTitle}?</h2>
        <p>Adding to it keeps today as one session. A new session counts as a second workout today, and the coach keeps it lighter.</p>
        <div className="training-first-rating__choices">
          <button type="button" data-testid="continue-session-add" onClick={onContinue}>
            <ListPlus size={20} aria-hidden="true" />
            <span><strong>Add to {previousTitle}</strong><small>Part 2 of the same session</small></span>
          </button>
          <button type="button" data-testid="continue-session-new" onClick={onNewSession}>
            <CalendarPlus size={20} aria-hidden="true" />
            <span><strong>New session</strong><small>A separate workout, like an evening session</small></span>
          </button>
        </div>
        <button type="button" className="training-first-rating__skip" onClick={onCancel}>Cancel</button>
      </section>
    </dialog>
  );
}
