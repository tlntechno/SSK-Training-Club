import { fallbackInstagramPosts, type InstagramPost } from "@/content/site";

type RawInstagramPost = {
  id?: string;
  caption?: string;
  media_type?: InstagramPost["mediaType"];
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  timestamp?: string;
};

type InstagramResponse = {
  data?: RawInstagramPost[];
  error?: { message?: string };
};

const INSTAGRAM_FIELDS = [
  "id",
  "caption",
  "media_type",
  "media_url",
  "thumbnail_url",
  "permalink",
  "timestamp"
].join(",");

function normalizePost(post: RawInstagramPost): InstagramPost | null {
  if (!post.id || !post.media_url || !post.permalink || !post.timestamp) {
    return null;
  }

  return {
    id: post.id,
    caption: post.caption ?? "",
    mediaType: post.media_type ?? "IMAGE",
    mediaUrl: post.media_url,
    thumbnailUrl: post.thumbnail_url,
    permalink: post.permalink,
    timestamp: post.timestamp
  };
}

export async function getInstagramPosts(): Promise<{
  posts: InstagramPost[];
  source: "api" | "fallback";
}> {
  const token = process.env.INSTAGRAM_ACCESS_TOKEN;
  const userId = process.env.INSTAGRAM_USER_ID;

  if (!token || !userId) {
    return { posts: fallbackInstagramPosts, source: "fallback" };
  }

  const url = new URL(`https://graph.instagram.com/${userId}/media`);
  url.searchParams.set("fields", INSTAGRAM_FIELDS);
  url.searchParams.set("access_token", token);
  url.searchParams.set("limit", "8");

  try {
    const response = await fetch(url, {
      next: { revalidate: 15 * 60 }
    });

    if (!response.ok) {
      return { posts: fallbackInstagramPosts, source: "fallback" };
    }

    const payload = (await response.json()) as InstagramResponse;
    const posts = (payload.data ?? []).map(normalizePost).filter((post): post is InstagramPost => Boolean(post));

    if (posts.length === 0) {
      return { posts: fallbackInstagramPosts, source: "fallback" };
    }

    return { posts, source: "api" };
  } catch {
    return { posts: fallbackInstagramPosts, source: "fallback" };
  }
}
