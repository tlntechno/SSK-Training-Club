"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MouseEvent } from "react";
import { sskBasePath } from "@/content/site";

export function Logo() {
  const pathname = usePathname();

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (pathname !== sskBasePath) {
      return;
    }

    event.preventDefault();

    window.history.pushState(null, "", sskBasePath);
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
    });
  }

  return (
    <Link className="logo" href={sskBasePath} aria-label="Södertälje SK Training Club startsida" onClick={handleClick}>
      <Image
        className="logo__image"
        src="/brand/ssk-training-club-logo.svg"
        alt=""
        width={64}
        height={64}
        priority
      />
      <span className="logo__text">
        Södertälje SK
        <span>Training Club</span>
      </span>
    </Link>
  );
}
