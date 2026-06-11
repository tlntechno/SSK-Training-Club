"use client";

import { ArrowRight, Camera, Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { contact, navItems } from "@/content/site";
import { Logo } from "@/components/Logo";

export function Header() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.body.classList.toggle("menu-open", open);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.classList.remove("menu-open");
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function closeMenu() {
    setOpen(false);
  }

  return (
    <header className={`site-header ${open ? "site-header--open" : ""}`}>
      <div className="site-header__inner">
        <Logo />
        <button
          className="menu-toggle"
          type="button"
          aria-expanded={open}
          aria-controls="site-menu"
          aria-label={open ? "Stäng meny" : "Öppna meny"}
          onClick={() => setOpen((value) => !value)}
        >
          <span>{open ? "Stäng" : "Meny"}</span>
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
        <div className="site-menu" id="site-menu" data-open={open}>
          <nav className="site-nav" aria-label="Huvudmeny">
            {navItems.map((item) => (
              <Link key={item.href} href={item.href} onClick={closeMenu}>
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="header-actions">
            <a className="icon-link" href={contact.instagram} aria-label="Instagram">
              <Camera size={19} />
            </a>
            <Link className="button button--primary button--small" href="/bli-medlem" onClick={closeMenu}>
              Bli medlem <ArrowRight size={16} />
            </Link>
            <a className="button button--ghost button--small" href={contact.bookingUrl} target="_blank" rel="noreferrer">
              Boka pass <ArrowRight size={16} />
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}
