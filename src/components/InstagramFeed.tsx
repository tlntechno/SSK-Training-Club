/* eslint-disable @next/next/no-img-element -- Instagram media uses dynamic CDN hosts and is rendered without exposing API tokens. */
import { ArrowRight, Camera } from "lucide-react";
import { contact, type InstagramPost } from "@/content/site";

function formatDate(timestamp: string) {
  return new Intl.DateTimeFormat("sv-SE", {
    month: "short",
    day: "numeric"
  }).format(new Date(timestamp));
}

export function InstagramFeed({ posts, source }: { posts: InstagramPost[]; source: "api" | "fallback" }) {
  return (
    <section className="instagram-section" id="instagram" aria-labelledby="instagram-title">
      <div className="section-shell">
        <div className="section-heading section-heading--row">
          <div>
            <p className="section-label">Senaste nytt</p>
            <h2 id="instagram-title">Senaste nytt från @ssktrainingclub</h2>
          </div>
          <a className="button button--ghost button--on-light" href={contact.instagram} target="_blank" rel="noreferrer">
            Följ oss på Instagram <Camera size={18} />
          </a>
        </div>

        {source === "fallback" ? (
          <p className="feed-note">
            Instagramflödet visas med kuraterade kort tills API-nycklar är konfigurerade.
          </p>
        ) : null}

        <div className="instagram-rail">
          {posts.slice(0, 5).map((post) => (
            <a className="insta-card" key={post.id} href={post.permalink} target="_blank" rel="noreferrer">
              <span className="insta-card__image">
                <img src={post.thumbnailUrl ?? post.mediaUrl} alt="" loading="lazy" />
              </span>
              <span className="insta-card__body">
                <span>{post.caption || "Se senaste uppdateringen från Training Club."}</span>
                <small>
                  {formatDate(post.timestamp)} <Camera size={15} />
                </small>
              </span>
            </a>
          ))}
        </div>
        <a className="mobile-follow" href={contact.instagram} target="_blank" rel="noreferrer">
          Öppna Instagram <ArrowRight size={18} />
        </a>
      </div>
    </section>
  );
}
