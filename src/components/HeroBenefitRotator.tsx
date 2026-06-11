"use client";

import { useEffect, useState } from "react";

const messages = [
  "Craft-kläder och handduk väntar på plats.",
  "Gratis parkering precis vid Scaniarinken.",
  "Dusch och bastu gör passet komplett.",
  "Personlig vägledning när du vill framåt."
];

export function HeroBenefitRotator() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % messages.length);
    }, 3600);

    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="hero-rotator" aria-live="polite">
      <span>Ingår</span>
      <strong key={messages[index]}>{messages[index]}</strong>
    </div>
  );
}
