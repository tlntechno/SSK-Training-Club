import { useState } from "react";
import type { Exercise } from "@/features/training/types";
import type { ExercisePreviewState } from "./trainingUiTypes";

export function ExercisePreviewPanel({ state, fallbackExercise }: { state: ExercisePreviewState; fallbackExercise: Exercise }) {
  const preview = state.response?.preview;
  const instructions = preview?.instructions.length ? preview.instructions : fallbackExercise.techniqueCues;
  const imageUrls = preview?.imageUrls?.length ? preview.imageUrls : preview?.imageUrl ? [preview.imageUrl] : [];
  const imageKey = imageUrls.join("|");
  const [previewImageState, setPreviewImageState] = useState({ key: "", index: 0 });
  const previewImageIndex = previewImageState.key === imageKey ? previewImageState.index : 0;
  const selectedImageUrl = imageUrls[Math.min(previewImageIndex, Math.max(0, imageUrls.length - 1))];
  const hasMedia = Boolean(state.busy || preview?.videoUrl || selectedImageUrl);
  const sourceLabel = preview?.source === "freeExerciseDb" ? "Free Exercise DB" : preview?.source === "wger" ? "wger" : "Local cues";

  return (
    <section className={`training-preview-panel ${hasMedia ? "" : "training-preview-panel--text-only"}`} data-testid={`exercise-preview-${fallbackExercise.id}`}>
      {hasMedia ? (
        <div className="training-preview-panel__media">
          {state.busy ? (
            <div className="training-preview-panel__placeholder">Loading preview...</div>
          ) : preview?.videoUrl ? (
            <video src={preview.videoUrl} controls preload="metadata" playsInline poster={selectedImageUrl} />
          ) : selectedImageUrl ? (
            <button
              type="button"
              className="training-preview-image-button"
              onClick={() => {
                if (imageUrls.length > 1) {
                  setPreviewImageState((current) => ({
                    key: imageKey,
                    index: ((current.key === imageKey ? current.index : 0) + 1) % imageUrls.length
                  }));
                }
              }}
              aria-label={imageUrls.length > 1 ? `Show next ${preview?.title ?? fallbackExercise.name} preview image` : `${preview?.title ?? fallbackExercise.name} preview image`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={selectedImageUrl} alt={`${preview?.title ?? fallbackExercise.name} exercise preview ${previewImageIndex + 1} of ${imageUrls.length}`} loading="lazy" />
              {imageUrls.length > 1 ? <span>{previewImageIndex + 1}/{imageUrls.length} · tap image</span> : null}
            </button>
          ) : null}
        </div>
      ) : null}
      <div>
        <span className="training-label">{hasMedia ? "Exercise preview" : "Technique cues"}</span>
        <strong>{preview?.title ?? fallbackExercise.name}</strong>
        <ul>
          {instructions.slice(0, 4).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {preview?.externalUrl ? (
          <a className="training-preview-link" href={preview.externalUrl} target="_blank" rel="noreferrer">
            {preview.externalLabel ?? "Open exercise guide"}
          </a>
        ) : null}
        <small>{preview?.attribution ? `${preview.attribution}${preview.licenseTitle ? ` · ${preview.licenseTitle}` : ""}` : sourceLabel}</small>
      </div>
    </section>
  );
}
