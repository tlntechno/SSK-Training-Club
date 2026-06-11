/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    formats: ["image/avif", "image/webp"]
  },
  async redirects() {
    return [
      { source: "/start", destination: "/", permanent: true },
      { source: "/nyheter", destination: "/#instagram", permanent: true },
      { source: "/pt-personlig-traning", destination: "/pt", permanent: true },
      { source: "/medarbetare", destination: "/pt", permanent: true },
      { source: "/bildgalleri", destination: "/#instagram", permanent: true },
      { source: "/film", destination: "/traningspass", permanent: true },
      { source: "/traningspass/tabata", destination: "/traningspass", permanent: true },
      { source: "/traningspass/step", destination: "/traningspass", permanent: true },
      { source: "/traningspass/rocket-yoga", destination: "/traningspass", permanent: true },
      { source: "/traningspass/kettlebell", destination: "/traningspass", permanent: true },
      { source: "/traningspass/rx-cardio", destination: "/traningspass", permanent: true },
      { source: "/traningspass/assabs", destination: "/traningspass", permanent: true },
      { source: "/traningspass/spinning", destination: "/traningspass", permanent: true },
      { source: "/traningspass/yoga", destination: "/traningspass", permanent: true },
      { source: "/traningspass/core", destination: "/traningspass", permanent: true },
      { source: "/traningspass/cirkeltraning-45-min", destination: "/traningspass", permanent: true },
      { source: "/traningspass/tc-intensiv-30-min", destination: "/traningspass", permanent: true },
      { source: "/kom-i-gang-lordag-14-1", destination: "/bli-medlem", permanent: true },
      { source: "/bankpressteknik-med-peter-konradsson", destination: "/pt", permanent: true },
      { source: "/sjalvforsvarskurs-med-tom-rehn", destination: "/traningspass", permanent: true },
      { source: "/just-nu-klippkort-for-dina-friskvardspengar", destination: "/bli-medlem", permanent: true }
    ];
  }
};

export default nextConfig;
