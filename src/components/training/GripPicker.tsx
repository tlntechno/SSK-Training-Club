"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, RotateCcw } from "lucide-react";
import type { GripPickerGroup } from "@/features/training/exerciseGrips";
import { EquipmentArtwork } from "./EquipmentArtwork";
import "./grip-picker.css";

/**
 * The grip for the active exercise (2026-11-25). A small chip in the card's chip row says what to use ("MAG · Wide");
 * tapping it opens a sheet to change it, e.g. when an attachment is taken at the gym. The coach's pick is marked
 * discreetly, with a way back to it. Native radios, so arrow keys and screen readers work; every choice goes through
 * the app's changeGrip.
 */
export function GripControl({ exerciseName, groups, summary, coachSummary, isCoachPick, coachValue, onChange }: {
  exerciseName: string;
  groups: GripPickerGroup[];
  summary: string;
  coachSummary: string;
  isCoachPick: boolean;
  coachValue: string;
  onChange?: (grip: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const chip = useRef<HTMLButtonElement>(null);
  // The sheet lives at the app root, not inside the card's chip row (whose pill styles would leak into it).
  const [root, setRoot] = useState<Element | null>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    setRoot(chip.current?.closest(".training-app") ?? document.body);
  }, [open]);
  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
    if (!open && element?.open) element.close();
  }, [open, root]);
  if (!groups.length) return null;
  const hasAttachments = groups.some((group) => group.kind === "category");
  return (
    <>
      <button ref={chip} type="button" className="training-grip-chip" data-testid="grip-chip" data-coach={isCoachPick || undefined} aria-haspopup="dialog" aria-label={`Grip for ${exerciseName}: ${summary}${isCoachPick ? ", the coach's pick" : ""}. Change grip`} onClick={() => setOpen(true)}>
        <small aria-hidden="true">Grip</small>
        <span>{summary}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && root ? createPortal(<dialog ref={dialog} className="training-grip-sheet" data-testid="grip-sheet" aria-labelledby={`${id}-title`} onClose={() => setOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
        {open ? (
          <div className="training-grip-sheet__panel">
            <header>
              <span className="training-label">Grip</span>
              <h2 id={`${id}-title`}>{exerciseName}</h2>
              <p className="training-grip-sheet__coach" data-testid="grip-coach-pick">
                {isCoachPick ? <>Coach&apos;s pick: <b>{coachSummary}</b></> : <>Coach picked <b>{coachSummary}</b></>}
                {!isCoachPick && onChange ? (
                  <button type="button" className="training-grip-sheet__reset" data-testid="grip-reset" onClick={() => onChange(coachValue)}><RotateCcw size={13} aria-hidden="true" />Use coach&apos;s pick</button>
                ) : null}
              </p>
            </header>
            <div className="training-grip-picker" data-testid="grip-picker">
              {groups.map((group) => (
                <div key={group.kind} className={`training-grip-group training-grip-group--${group.kind}`} role="radiogroup" aria-label={`${group.label} for ${exerciseName}`} data-testid={`grip-${group.kind}`}>
                  <span className="training-grip-group__label" aria-hidden="true">{group.label}</span>
                  <div className="training-grip-group__options">
                    {group.options.map((option) => (
                      <label key={option.key} className="training-grip-option" data-selected={option.selected || undefined} data-art={option.category ? true : undefined} data-coach={option.coach || undefined}>
                        <input
                          type="radio"
                          name={`${id}-${group.kind}`}
                          checked={option.selected}
                          disabled={!onChange}
                          onChange={() => { if (!option.selected) onChange?.(option.value); }}
                        />
                        {group.kind === "category" && option.category ? <EquipmentArtwork category={option.category} className="training-grip-option__art" /> : null}
                        <span>{option.label}</span>
                        {option.coach ? <i className="training-grip-option__coach" title="Coach's pick"><span className="training-sr-only"> (coach&apos;s pick)</span></i> : null}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {hasAttachments ? <p className="training-grip-sheet__hint">Taken? Pick another attachment: the same width and hands keep your progress.</p> : null}
            <button type="button" className="training-primary-button training-primary-button--wide" data-testid="grip-done" onClick={() => setOpen(false)}>Done</button>
          </div>
        ) : null}
      </dialog>, root) : null}
    </>
  );
}
