/** @type {import('next').NextConfig} */
const nextConfig = {
  // Which deploy an error report came from (Netlify sets COMMIT_REF at build time).
  env: { NEXT_PUBLIC_APP_VERSION: (process.env.COMMIT_REF ?? "dev").slice(0, 7) },
  images: {
    formats: ["image/avif", "image/webp"]
  },
  // The install manifest needs its own media type; Netlify otherwise serves .webmanifest as octet-stream.
  async headers() {
    return [
      { source: "/training-manifest.webmanifest", headers: [{ key: "Content-Type", value: "application/manifest+json; charset=utf-8" }] }
    ];
  },
  async redirects() {
    return [
      { source: "/hem", destination: "/ssk", permanent: true },
      { source: "/start", destination: "/ssk", permanent: true },
      { source: "/projects", destination: "/work", permanent: true },
      { source: "/nyheter", destination: "/ssk#instagram", permanent: true },
      { source: "/om-oss", destination: "/ssk/om-oss", permanent: true },
      { source: "/pt", destination: "/ssk/pt", permanent: true },
      { source: "/pt-personlig-traning", destination: "/ssk/pt", permanent: true },
      { source: "/medarbetare", destination: "/ssk/pt", permanent: true },
      { source: "/bli-medlem", destination: "/ssk/bli-medlem", permanent: true },
      { source: "/oppettider", destination: "/ssk/oppettider", permanent: true },
      { source: "/kontakt", destination: "/ssk/kontakt", permanent: true },
      { source: "/bildgalleri", destination: "/ssk#instagram", permanent: true },
      { source: "/film", destination: "/ssk/traningspass", permanent: true },
      { source: "/traningspass/:path*", destination: "/ssk/traningspass", permanent: true },
      { source: "/kom-i-gang-lordag-14-1", destination: "/ssk/bli-medlem", permanent: true },
      { source: "/bankpressteknik-med-peter-konradsson", destination: "/ssk/pt", permanent: true },
      { source: "/sjalvforsvarskurs-med-tom-rehn", destination: "/ssk/traningspass", permanent: true },
      { source: "/just-nu-klippkort-for-dina-friskvardspengar", destination: "/ssk/bli-medlem", permanent: true }
    ];
  }
};

export default nextConfig;
