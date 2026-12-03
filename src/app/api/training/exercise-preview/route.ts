import { NextResponse, type NextRequest } from "next/server";
import { getFreeExerciseDbExerciseId, hasTrustedExternalExerciseNameMatch, LOCAL_PREVIEW_ONLY, normalizeExercisePreviewText, tokenOverlapScore, tokenSet } from "@/features/training/exercisePreview";
import { exerciseById } from "@/features/training/seed";
import { muscleLabels } from "@/features/training/types";
import type { Exercise, ExercisePreview, ExercisePreviewResponse, MuscleGroup } from "@/features/training/types";

export const runtime = "nodejs";

const WGER_TIMEOUT_MS = 5000;
const FREE_DB_TIMEOUT_MS = 5000;
const FREE_DB_JSON_URL = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json";
const FREE_DB_IMAGE_BASE_URL = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/";
const FREE_DB_FRONTEND_URL = "https://yuhonas.github.io/free-exercise-db/";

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

type FreeExerciseDbItem = {
  id: string;
  name: string;
  equipment?: string | null;
  primaryMuscles?: string[];
  secondaryMuscles?: string[];
  instructions?: string[];
  category?: string;
  images?: string[];
};

let freeExerciseDbCache: Promise<FreeExerciseDbItem[]> | null = null;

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

function looksEnglishEnough(value = "") {
  const text = plainText(value);
  if (!text) {
    return false;
  }

  if (/[äöüßæøå]/i.test(text)) {
    return false;
  }

  if (/\b(die|der|das|und|oder|nicht|dabei|ausfuhrung|ausführung|ubung|übung|seil|kabelzug|schulter)\b/i.test(text)) {
    return false;
  }

  return true;
}

function guideSearchUrl(exercise: Exercise) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${exercise.name} exercise technique form`)}`;
}

function muscleGuideLine(exercise: Exercise) {
  const muscles = exercise.primaryMuscles.map((muscle) => muscleLabels[muscle]).slice(0, 3);
  return muscles.length ? `Primary focus: ${muscles.join(", ")}.` : "Keep the effort smooth and controlled.";
}

function localInstructionLines(exercise: Exercise) {
  const cues = exercise.techniqueCues.filter(Boolean).slice(0, 4);
  const defaults = [
    muscleGuideLine(exercise),
    exercise.mainLift ? "Use warmup ramps, keep bracing tight, and stop if technique changes." : "Use controlled reps and keep a rep or two in reserve unless planned.",
    exercise.warnings[0] ?? "Pain or sharp discomfort means adjust the exercise."
  ];

  return Array.from(new Set([...cues, ...defaults])).slice(0, 5);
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
      instructions: localInstructionLines(exercise),
      attribution: "Local English technique cues",
      externalUrl: guideSearchUrl(exercise),
      externalLabel: "Search technique videos"
    },
    message: "No licensed external preview matched well; showing local cues."
  };
}

function pickMain<T extends { is_main?: boolean }>(items: T[] = []) {
  return items.find((item) => item.is_main) ?? items[0];
}

function englishTranslation(result: WgerExerciseInfo, exercise: Exercise) {
  const translations = result.translations ?? [];
  const english = translations.filter((translation) => translation.language === 2);
  return [...english, ...translations].find((translation) => {
    const name = translation.name ?? "";
    return name && hasTrustedExternalExerciseNameMatch(exercise.name, name);
  });
}

function scoreWgerResult(exercise: Exercise, result: WgerExerciseInfo) {
  const translation = englishTranslation(result, exercise);
  if (!translation?.name) {
    return 0;
  }

  const localTokens = tokenSet(exercise.name);
  const resultTokens = tokenSet(translation.name);
  let score = tokenOverlapScore(localTokens, resultTokens);
  if (normalizeExercisePreviewText(translation.name) === normalizeExercisePreviewText(exercise.name)) {
    score += 8;
  }
  if (result.videos?.some((video) => video.video)) {
    score += 3;
  }
  if (result.images?.some((image) => image.image)) {
    score += 1;
  }
  return score;
}

function toWgerPreview(exercise: Exercise, result: WgerExerciseInfo): ExercisePreview {
  const translation = englishTranslation(result, exercise);
  const image = pickMain(result.images);
  const video = pickMain(result.videos);
  const externalDescription = translation?.description_source || translation?.description || "";
  const licenseTitle = video?.license_title || image?.license_title || translation?.license_title || result.license?.full_name || result.license?.short_name;
  const licenseUrl = video?.license_object_url || image?.license_object_url || translation?.license_object_url || result.license?.url;
  const licenseAuthor = video?.license_author || image?.license_author || translation?.license_author || result.license_author;

  return {
    exerciseId: exercise.id,
    source: "wger",
    title: translation?.name || exercise.name,
    videoUrl: video?.video,
    imageUrl: image?.image,
    imageUrls: image?.image ? [image.image] : undefined,
    instructions: looksEnglishEnough(externalDescription) ? instructionLines(externalDescription, localInstructionLines(exercise)) : localInstructionLines(exercise),
    licenseTitle,
    licenseUrl,
    licenseAuthor,
    attribution: licenseAuthor ? `wger exercise media by ${licenseAuthor}` : "wger exercise media",
    externalUrl: guideSearchUrl(exercise),
    externalLabel: "Search technique videos"
  };
}

const freeDbMuscleAliases: Partial<Record<MuscleGroup, string[]>> = {
  chest: ["chest"],
  frontDelts: ["shoulders"],
  sideDelts: ["shoulders"],
  rearDelts: ["shoulders"],
  upperBackTraps: ["traps", "middle back"],
  lats: ["lats"],
  biceps: ["biceps"],
  triceps: ["triceps"],
  forearmsGrip: ["forearms"],
  abs: ["abdominals"],
  obliques: ["abdominals"],
  lowerBack: ["lower back"],
  glutes: ["glutes"],
  quads: ["quadriceps"],
  hamstrings: ["hamstrings"],
  calves: ["calves"]
};

function freeDbMuscleScore(exercise: Exercise, item: FreeExerciseDbItem) {
  const itemMuscles = new Set([...(item.primaryMuscles ?? []), ...(item.secondaryMuscles ?? [])].map(normalizeExercisePreviewText));
  let score = 0;

  for (const muscle of exercise.primaryMuscles) {
    for (const alias of freeDbMuscleAliases[muscle] ?? [muscleLabels[muscle]]) {
      if (itemMuscles.has(normalizeExercisePreviewText(alias))) {
        score += 2;
      }
    }
  }

  for (const muscle of exercise.secondaryMuscles) {
    for (const alias of freeDbMuscleAliases[muscle] ?? [muscleLabels[muscle]]) {
      if (itemMuscles.has(normalizeExercisePreviewText(alias))) {
        score += 1;
      }
    }
  }

  return score;
}

function scoreFreeDbItem(exercise: Exercise, item: FreeExerciseDbItem) {
  if (!hasTrustedExternalExerciseNameMatch(exercise.name, item.name)) {
    return 0;
  }

  const localTokens = tokenSet(exercise.name);
  const resultTokens = tokenSet(item.name);
  let score = tokenOverlapScore(localTokens, resultTokens);
  if (normalizeExercisePreviewText(exercise.name) === normalizeExercisePreviewText(item.name)) {
    score += 10;
  }
  score += freeDbMuscleScore(exercise, item);
  const equipment = normalizeExercisePreviewText(exercise.equipment.join(" "));
  if (item.equipment && equipment.includes(normalizeExercisePreviewText(item.equipment))) {
    score += 1;
  }
  if (item.images?.length) {
    score += 1;
  }
  return score;
}

function freeDbImageUrls(item: FreeExerciseDbItem) {
  return (item.images ?? [])
    .filter(Boolean)
    .map((image) => `${FREE_DB_IMAGE_BASE_URL}${image}`);
}

async function fetchFreeExerciseDb() {
  if (!freeExerciseDbCache) {
    freeExerciseDbCache = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), FREE_DB_TIMEOUT_MS);
      try {
        const response = await fetch(FREE_DB_JSON_URL, {
          headers: { Accept: "application/json" },
          signal: controller.signal,
          next: { revalidate: 60 * 60 * 24 * 14 }
        });

        if (!response.ok) {
          return [];
        }

        const payload = (await response.json()) as unknown;
        return Array.isArray(payload) ? (payload as FreeExerciseDbItem[]) : [];
      } catch {
        return [];
      } finally {
        clearTimeout(timeout);
      }
    })();
  }

  return freeExerciseDbCache;
}

async function findFreeExerciseDbPreview(exercise: Exercise): Promise<ExercisePreview | null> {
  const items = await fetchFreeExerciseDb();
  const mappedFreeDbId = getFreeExerciseDbExerciseId(exercise.id);
  const mapped = mappedFreeDbId ? items.find((item) => item.id === mappedFreeDbId) : undefined;
  const best =
    mapped ??
    items
      .map((item) => ({ item, score: scoreFreeDbItem(exercise, item) }))
      .filter(({ item, score }) => score >= 8 && Boolean(item.instructions?.length || item.images?.length))
      .sort((a, b) => b.score - a.score)[0]?.item;

  if (!best) {
    return null;
  }

  const imageUrls = freeDbImageUrls(best);
  const matchedName = normalizeExercisePreviewText(best.name) === normalizeExercisePreviewText(exercise.name) ? "" : ` · matched ${best.name}`;
  return {
    exerciseId: exercise.id,
    source: "freeExerciseDb",
    title: exercise.name,
    imageUrl: imageUrls[0],
    imageUrls,
    instructions: best.instructions?.filter(Boolean).slice(0, 5) ?? localInstructionLines(exercise),
    licenseTitle: "Unlicense",
    licenseUrl: "https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE.md",
    attribution: `Free Exercise DB public-domain exercise data${matchedName}`,
    externalUrl: FREE_DB_FRONTEND_URL,
    externalLabel: "Open Free Exercise DB"
  };
}

async function findWgerPreview(exercise: Exercise): Promise<ExercisePreview | null> {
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
      return null;
    }

    const payload = (await response.json()) as WgerSearchResponse;
    const result = (payload.results ?? [])
      .map((item) => ({ item, score: scoreWgerResult(exercise, item) }))
      .filter(({ score }) => score >= 5)
      .sort((a, b) => b.score - a.score)[0]?.item;

    if (!result) {
      return null;
    }

    return toWgerPreview(exercise, result);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET(request: NextRequest) {
  const exerciseId = request.nextUrl.searchParams.get("exerciseId") ?? "";
  const exercise = exerciseById.get(exerciseId);

  if (!exercise) {
    return NextResponse.json({ ok: false, message: "Unknown exercise." } satisfies ExercisePreviewResponse, { status: 404 });
  }

  if (LOCAL_PREVIEW_ONLY.has(exercise.id)) return NextResponse.json(localPreview(exercise.id) satisfies ExercisePreviewResponse);

  const [freeDbPreview, wgerPreview] = await Promise.all([findFreeExerciseDbPreview(exercise), findWgerPreview(exercise)]);
  const preview = freeDbPreview ?? wgerPreview;

  if (preview) {
    return NextResponse.json({ ok: true, preview } satisfies ExercisePreviewResponse);
  }

  return NextResponse.json(localPreview(exerciseId));
}
