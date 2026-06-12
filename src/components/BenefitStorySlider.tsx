"use client";

import Image from "next/image";
import { ChevronDown, Pause, Play } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Feature } from "@/content/site";

export function BenefitStorySlider({ features }: { features: Feature[] }) {
  const slides = useMemo(() => features.slice(0, 6), [features]);
  const [active, setActive] = useState(0);
  const [openMobile, setOpenMobile] = useState(0);
  const [paused, setPaused] = useState(false);
  const current = slides[active];

  useEffect(() => {
    if (paused) {
      return;
    }

    const timer = window.setInterval(() => {
      setActive((value) => (value + 1) % slides.length);
    }, 5200);

    return () => window.clearInterval(timer);
  }, [paused, slides.length]);

  function selectDesktop(index: number) {
    setActive(index);
    setPaused(true);
  }

  function selectMobile(index: number) {
    setOpenMobile((currentIndex) => (currentIndex === index ? -1 : index));
    setPaused(true);
  }

  return (
    <section
      className="story-slider-section"
      id="formaner"
      aria-labelledby="story-slider-title"
      data-snap-section
      data-section-label="Förmåner"
    >
      <div className="section-shell story-slider">
        <div className="story-slider__copy">
          <div>
            <p className="section-label">Det viktiga</p>
            <h2 id="story-slider-title">Premium utan onödig friktion.</h2>
          </div>
          <div className="story-slider__intro">
            <p>Sex detaljer som gör varje besök lite smidigare.</p>
          </div>
        </div>
        <div className="story-slider__surface">
          <div className="benefit-desktop">
            <div className="benefit-sidebar" role="tablist" aria-label="Välj förmån">
              {slides.map((slide, index) => (
                <button
                  aria-controls="benefit-panel"
                  aria-selected={active === index}
                  key={slide.title}
                  onClick={() => selectDesktop(index)}
                  role="tab"
                  data-paused={paused}
                  type="button"
                >
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <strong>{slide.title}</strong>
                  <small>{slide.text}</small>
                </button>
              ))}
            </div>
            <div className="benefit-detail" id="benefit-panel" role="tabpanel">
              <div className="benefit-detail__image">
                <Image src={current.image} alt="" fill sizes="(max-width: 1100px) 100vw, 640px" />
              </div>
              <div className="benefit-detail__copy" key={current.title}>
                <div className="benefit-detail__top">
                  <div className="benefit-progress" data-paused={paused} key={`${current.title}-progress`}>
                    <span />
                  </div>
                  <button
                    className="benefit-toggle"
                    type="button"
                    onClick={() => setPaused((value) => !value)}
                    aria-label={paused ? "Starta automatisk växling" : "Pausa automatisk växling"}
                    aria-pressed={paused}
                  >
                    {paused ? <Play size={17} /> : <Pause size={17} />}
                  </button>
                </div>
                <span>{String(active + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}</span>
                <h3>{current.title}</h3>
                <p>{current.text}</p>
                <p className="benefit-detail__extra">
                  Premiumkänslan sitter i att varje besök blir enkelt, personligt och redo från första minuten.
                </p>
              </div>
            </div>
          </div>
        </div>
        <div className="benefit-mobile">
          {slides.map((slide, index) => {
            const isOpen = openMobile === index;

            return (
              <article className="benefit-accordion" key={slide.title}>
                <button aria-expanded={isOpen} onClick={() => selectMobile(index)} type="button">
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <strong>{slide.title}</strong>
                  <ChevronDown size={20} />
                </button>
                <div className="benefit-accordion__panel" hidden={!isOpen}>
                  <div className="benefit-accordion__image">
                    <Image src={slide.image} alt="" fill sizes="(max-width: 720px) calc(100vw - 48px), 360px" />
                  </div>
                  <p>{slide.text}</p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
