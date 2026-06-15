import { NextResponse, type NextRequest } from "next/server";
import { exerciseById } from "@/features/training/seed";
import type { ExercisePreview, ExercisePreviewResponse } from "@/features/training/types";

export const runtime = "nodejs";

const WGER_TIMEOUT_MS = 5000;

type WgerExerciseInfo = {
  translations?: {
    name?: string;
    description?: string;
    description_source?: string;
    language?: number;
    license_title?: string;
    license_object_url?: string;
    license_author?: string;
  }[];
  images?: {
    image?: string;
    is_main?: boolean;
    license_title?: string;
    license_object_url?: string;
    license_author?: string;
  }[];
  videos?: {
    video?: string;
    is_main?: boolean;
    license_title?: string;
    license_object_url?: string;
    license_author?: string;
  }[];
  license?: {
    full_name?: string;
    short_name?: string;
    url?: string;
  };
  license_author?: string;
};

type WgerSearchResponse = {
  results?: WgerExerciseInfo[];
};

function plainText(value = "") {
  return value
    .replace(/<li>/gi, "\n- ")
    .replace(/<\/(p|ol|ul|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function instructionLines(text: string, fallback: string[]) {
  const lines = plainText(text)
    .split(/\n+/)
    .map((line) => line.replace(/^[-\d.\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, 5);

  return lines.length > 0 ? lines : fallback;
}

function localPreview(exerciseId: string): ExercisePreviewResponse {
  const exercise = exerciseById.get(exerciseId);
  if (!exercise) {
    return { ok: false, message: "Unknown exercise." };
  }

  return {
    ok: true,
    preview: {
      exerciseId,
      source: "local",
      title: exercise.name,
      instructions: exercise.techniqueCues,
      attribution: "Local technique cues"
    },
    message: "No external preview found; showing local cues."
  };
}

function pickMain<T extends { is_main?: boolean }>(items: T[] = []) {
  return items.find((item) => item.is_main) ?? items[0];
}

function toPreview(exerciseId: string, result: WgerExerciseInfo): ExercisePreview {
  const local = exerciseById.get(exerciseId);
  const translation = result.translations?.[0];
  const image = pickMain(result.images);
  const video = pickMain(result.videos);
  const licenseTitle = video?.license_title || image?.license_title || translation?.license_title || result.license?.full_name || result.license?.short_name;
  const licenseUrl = video?.license_object_url || image?.license_object_url || translation?.license_object_url || result.license?.url;
  const licenseAuthor = video?.license_author || image?.license_author || translation?.license_author || result.license_author;

  return {
    exerciseId,
    source: "wger",
    title: translation?.name || local?.name || "Exercise preview",
    videoUrl: video?.video,
    imageUrl: image?.image,
    instructions: instructionLines(translation?.description_source || translation?.description || "", local?.techniqueCues ?? []),
    licenseTitle,
    licenseUrl,
    licenseAuthor,
    attribution: licenseAuthor ? `wger exercise media by ${licenseAuthor}` : "wger exercise media"
  };
}

export async function GET(request: NextRequest) {
  const exerciseId = request.nextUrl.searchParams.get("exerciseId") ?? "";
  const exercise = exerciseById.get(exerciseId);

  if (!exercise) {
    return NextResponse.json({ ok: false, message: "Unknown exercise." } satisfies ExercisePreviewResponse, { status: 404 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), WGER_TIMEOUT_MS);

  try {
    const url = new URL("https://wger.de/api/v2/exerciseinfo/");
    url.searchParams.set("limit", "5");
    url.searchParams.set("language__code", "en");
    url.searchParams.set("name__exact", exercise.name);

    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
      next: { revalidate: 60 * 60 * 24 * 7 }
    });

    if (!response.ok) {
      return NextResponse.json(localPreview(exerciseId));
    }

    const payload = (await response.json()) as WgerSearchResponse;
    const result = payload.results?.[0];

    if (!result) {
      return NextResponse.json(localPreview(exerciseId));
    }

    return NextResponse.json({ ok: true, preview: toPreview(exerciseId, result) } satisfies ExercisePreviewResponse);
  } catch {
    return NextResponse.json(localPreview(exerciseId));
  } finally {
    clearTimeout(timeout);
  }
}
