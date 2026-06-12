/* eslint-disable @next/next/no-img-element -- Instagram media uses dynamic CDN hosts and is rendered without exposing API tokens. */
"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Grid2X2 } from "lucide-react";
import { InstagramIcon } from "@/components/BrandIcons";
import type { InstagramPost } from "@/content/site";

const INSTAGRAM_URL = "https://www.instagram.com/ssktrainingclub/";
const SLIDE_INTERVAL_MS = 6500;

function formatDate(timestamp: string) {
  return new Intl.DateTimeFormat("sv-SE", {
    month: "short",
    day: "numeric"
  }).format(new Date(timestamp));
}

function getPostImage(post: InstagramPost) {
  return post.thumbnailUrl ?? post.mediaUrl;
}

export function InstagramFeed({ posts, source }: { posts: InstagramPost[]; source: "api" | "fallback" }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const visiblePosts = useMemo(() => posts.slice(0, 8), [posts]);
  const activePost = visiblePosts[activeIndex] ?? visiblePosts[0];

  useEffect(() => {
    if (visiblePosts.length < 2 || showAll) {
      return;
    }

    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % visiblePosts.length);
    }, SLIDE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [showAll, visiblePosts.length]);

  if (!activePost) {
    return null;
  }

  const goToPrevious = () => {
    setActiveIndex((current) => (current - 1 + visiblePosts.length) % visiblePosts.length);
  };

  const goToNext = () => {
    setActiveIndex((current) => (current + 1) % visiblePosts.length);
  };

  return (
    <section
      className="instagram-section"
      id="instagram"
      aria-labelledby="instagram-title"
      data-snap-section
      data-section-label="Nyheter"
    >
      <div className="section-shell">
        <div className="section-heading section-heading--row">
          <div>
            <p className="section-label">Senaste nytt</p>
            <h2 id="instagram-title">Senaste nytt från @ssktrainingclub</h2>
          </div>
          <a className="button button--ghost" href={INSTAGRAM_URL} target="_blank" rel="noreferrer">
            Följ oss på Instagram <InstagramIcon size={18} />
          </a>
        </div>

        {source === "fallback" ? (
          <p className="feed-note">
            Instagramflödet visas med kuraterade kort tills API-nycklar är konfigurerade.
          </p>
        ) : null}

        <div className="instagram-cinema" data-expanded={showAll}>
          <div className="instagram-cinema__stage">
            <a className="instagram-cinema__media" href={activePost.permalink} target="_blank" rel="noreferrer">
              <img
                key={activePost.id}
                src={getPostImage(activePost)}
                alt={activePost.caption || "Instagraminlägg från SSK Training Club"}
                loading="lazy"
              />
            </a>
            <div className="instagram-cinema__overlay">
              <div>
                <span className="instagram-cinema__meta">
                  {String(activeIndex + 1).padStart(2, "0")} / {String(visiblePosts.length).padStart(2, "0")}
                </span>
                <p>{activePost.caption || "Se senaste uppdateringen från Training Club."}</p>
                <small>{formatDate(activePost.timestamp)}</small>
              </div>
              <div className="instagram-cinema__controls" aria-label="Instagram slideshow">
                <button type="button" onClick={goToPrevious} aria-label="Visa föregående Instagraminlägg">
                  <ChevronLeft size={22} />
                </button>
                <button type="button" onClick={goToNext} aria-label="Visa nästa Instagraminlägg">
                  <ChevronRight size={22} />
                </button>
              </div>
            </div>
            <span className="instagram-cinema__progress" aria-hidden="true">
              <span key={activePost.id} />
            </span>
          </div>

          <div className="instagram-cinema__side">
            <div>
              <p className="section-label">Instagram live</p>
              <h3>En känsla av klubben, direkt från flödet.</h3>
            </div>
            <div className="instagram-thumbs" aria-label="Välj Instagraminlägg">
              {visiblePosts.map((post, index) => (
                <button
                  className="instagram-thumb"
                  type="button"
                  key={post.id}
                  aria-label={`Visa Instagraminlägg ${index + 1}`}
                  aria-pressed={index === activeIndex}
                  onClick={() => setActiveIndex(index)}
                >
                  <img src={getPostImage(post)} alt="" loading="lazy" />
                </button>
              ))}
            </div>
            <div className="instagram-cinema__actions">
              <button className="button button--primary" type="button" onClick={() => setShowAll((value) => !value)}>
                {showAll ? "Dölj alla" : "Visa alla"} <Grid2X2 size={18} />
              </button>
              <a className="button button--ghost" href={INSTAGRAM_URL} target="_blank" rel="noreferrer">
                Instagram <ArrowRight size={18} />
              </a>
            </div>
          </div>
        </div>

        {showAll ? (
          <div className="instagram-all-grid">
            {visiblePosts.map((post) => (
              <a className="insta-card" key={post.id} href={post.permalink} target="_blank" rel="noreferrer">
                <span className="insta-card__image">
                  <img
                    src={getPostImage(post)}
                    alt={post.caption || "Instagraminlägg från SSK Training Club"}
                    loading="lazy"
                  />
                </span>
                <span className="insta-card__body">
                  <span>{post.caption || "Se senaste uppdateringen från Training Club."}</span>
                  <small>
                    {formatDate(post.timestamp)} <InstagramIcon size={15} />
                  </small>
                </span>
              </a>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
