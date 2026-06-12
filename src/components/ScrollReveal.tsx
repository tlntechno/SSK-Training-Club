"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type ScrollRevealProps = {
  children: ReactNode;
  className?: string;
  delay?: "none" | "short" | "medium";
};

export function ScrollReveal({ children, className, delay = "none" }: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;

    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisible(true);
      return;
    }

    const element = node;

    function checkVisibility() {
      const rect = element.getBoundingClientRect();

      if (rect.top < window.innerHeight * 0.88) {
        setVisible(true);
        return true;
      }

      return false;
    }

    if (checkVisibility()) {
      return;
    }

    const visibilityTimer = window.setInterval(() => {
      if (checkVisibility()) {
        observer.disconnect();
        window.clearInterval(visibilityTimer);
        window.removeEventListener("scroll", handleScroll);
        window.removeEventListener("resize", handleScroll);
      }
    }, 180);

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
          window.clearInterval(visibilityTimer);
          window.removeEventListener("scroll", handleScroll);
          window.removeEventListener("resize", handleScroll);
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.18 }
    );

    function handleScroll() {
      if (checkVisibility()) {
        observer.disconnect();
        window.clearInterval(visibilityTimer);
        window.removeEventListener("scroll", handleScroll);
        window.removeEventListener("resize", handleScroll);
      }
    }

    observer.observe(node);
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll);

    return () => {
      observer.disconnect();
      window.clearInterval(visibilityTimer);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
    };
  }, []);

  return (
    <div className={className} data-reveal={visible ? "visible" : "hidden"} data-reveal-delay={delay} ref={ref}>
      {children}
    </div>
  );
}
