import Image from "next/image";

export function PageHero({
  title,
  text,
  image = "/images/ssk-original-hero.jpg"
}: {
  title: string;
  text: string;
  image?: string;
}) {
  return (
    <section className="page-hero">
      <Image src={image} alt="" fill preload loading="eager" sizes="100vw" />
      <div className="page-hero__overlay" />
      <div className="page-hero__content section-shell">
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
    </section>
  );
}
