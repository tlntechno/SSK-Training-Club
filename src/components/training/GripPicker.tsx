"use client";

import { useId } from "react";
import type { GripPickerGroup } from "@/features/training/exerciseGrips";
import { EquipmentArtwork } from "./EquipmentArtwork";
import "./grip-picker.css";

/**
 * Grip choice for the active exercise (2026-11-25): equipment cards with the approved artwork, then width and hands as
 * separate text choices, only where the exercise has a real choice. Native radios, so arrow keys and screen readers
 * work as a group; every option resolves to one stored grip and goes through the app's changeGrip.
 */
export function GripPicker({ exerciseName, groups, onChange }: { exerciseName: string; groups: GripPickerGroup[]; onChange?: (grip: string) => void }) {
  const id = useId();
  if (!groups.length) return null;
  return (
    <div className="training-grip-picker" data-testid="grip-picker">
      {groups.map((group) => (
        <div key={group.kind} className={`training-grip-group training-grip-group--${group.kind}`} role="radiogroup" aria-label={`${group.label} for ${exerciseName}`} data-testid={`grip-${group.kind}`}>
          <span className="training-grip-group__label" aria-hidden="true">{group.label}</span>
          <div className="training-grip-group__options">
            {group.options.map((option) => (
              <label key={option.key} className="training-grip-option" data-selected={option.selected || undefined} data-art={option.category ? true : undefined}>
                <input
                  type="radio"
                  name={`${id}-${group.kind}`}
                  checked={option.selected}
                  disabled={!onChange}
                  onChange={() => { if (!option.selected) onChange?.(option.value); }}
                />
                {group.kind === "category" && option.category ? <EquipmentArtwork category={option.category} className="training-grip-option__art" /> : null}
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
