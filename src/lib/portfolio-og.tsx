import { ImageResponse } from "next/og";

type PortfolioOgImageOptions = {
  eyebrow: string;
  title: string;
  description: string;
  tags?: string[];
};

export const portfolioOgSize = {
  width: 1200,
  height: 630
};

export const portfolioOgContentType = "image/png";

export function createPortfolioOgImage({ eyebrow, title, description, tags = [] }: PortfolioOgImageOptions) {
  const visibleTags = (tags.length > 0 ? tags : ["Websites", "Tools", "Automation"]).slice(0, 5);

  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          display: "flex",
          width: "100%",
          height: "100%",
          overflow: "hidden",
          background: "#050809",
          color: "#f5f5ee",
          fontFamily: "Arial, Helvetica, sans-serif"
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(90deg, rgba(216,255,22,.06) 1px, transparent 1px), linear-gradient(rgba(216,255,22,.055) 1px, transparent 1px)",
            backgroundSize: "48px 48px"
          }}
        />
        <div
          style={{
            position: "absolute",
            right: -90,
            top: 98,
            width: 420,
            height: 420,
            border: "1px solid rgba(216,255,22,.18)",
            transform: "rotate(14deg)"
          }}
        />
        <div
          style={{
            position: "absolute",
            right: 98,
            bottom: -150,
            width: 250,
            height: 560,
            borderLeft: "1px solid rgba(216,255,22,.18)",
            borderRight: "1px solid rgba(216,255,22,.18)",
            background: "linear-gradient(180deg, rgba(216,255,22,.08), rgba(216,255,22,0))",
            transform: "rotate(14deg)"
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 58,
            right: 58,
            top: 48,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            color: "#d8ff16",
            fontSize: 24,
            letterSpacing: 0,
            textTransform: "uppercase"
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div
              style={{
                display: "flex",
                width: 58,
                height: 58,
                alignItems: "center",
                justifyContent: "center",
                border: "2px solid #d8ff16",
                color: "#f5f5ee",
                fontWeight: 900
              }}
            >
              PT
            </div>
            <div style={{ color: "#f5f5ee", fontWeight: 800 }}>Pontus Thelin</div>
          </div>
          <div style={{ color: "rgba(245,245,238,.66)" }}>{eyebrow}</div>
        </div>
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            width: "100%",
            height: "100%",
            padding: "130px 64px 70px"
          }}
        >
          <div
            style={{
              display: "flex",
              maxWidth: 865,
              fontSize: 76,
              fontWeight: 900,
              lineHeight: 0.92,
              letterSpacing: 0,
              textTransform: "uppercase"
            }}
          >
            {title}
          </div>
          <div
            style={{
              display: "flex",
              maxWidth: 790,
              marginTop: 28,
              color: "rgba(245,245,238,.72)",
              fontSize: 30,
              lineHeight: 1.28
            }}
          >
            {description}
          </div>
          <div
            style={{
              display: "flex",
              gap: 12,
              marginTop: 34,
              flexWrap: "wrap"
            }}
          >
            {visibleTags.map((tag) => (
              <div
                key={tag}
                style={{
                  display: "flex",
                  alignItems: "center",
                  border: "1px solid rgba(216,255,22,.36)",
                  padding: "10px 14px",
                  color: "#d8ff16",
                  fontSize: 20,
                  fontWeight: 800,
                  textTransform: "uppercase"
                }}
              >
                {tag}
              </div>
            ))}
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            right: 64,
            bottom: 48,
            display: "flex",
            alignItems: "center",
            gap: 12,
            color: "rgba(245,245,238,.58)",
            fontSize: 21
          }}
        >
          Useful first. Polished always.
          <span style={{ color: "#d8ff16" }}>-&gt;</span>
        </div>
      </div>
    ),
    portfolioOgSize
  );
}
