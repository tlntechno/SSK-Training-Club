"use client";

import { ArrowRight, CheckCircle2 } from "lucide-react";
import { useState, type FormEvent } from "react";

type Status = {
  kind: "idle" | "loading" | "success" | "error";
  message: string;
};

export function MemberForm() {
  const [status, setStatus] = useState<Status>({ kind: "idle", message: "" });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    setStatus({ kind: "loading", message: "Skickar..." });

    const payload = {
      firstName: String(formData.get("firstName") ?? ""),
      lastName: String(formData.get("lastName") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      message: String(formData.get("message") ?? ""),
      company: String(formData.get("company") ?? ""),
      gdpr: formData.get("gdpr") === "on"
    };

    try {
      const response = await fetch("/api/member-interest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = (await response.json()) as { ok?: boolean; message?: string };

      if (!response.ok || !result.ok) {
        setStatus({ kind: "error", message: result.message ?? "Något gick fel. Försök igen." });
        return;
      }

      form.reset();
      setStatus({ kind: "success", message: result.message ?? "Tack! Vi kontaktar dig snart." });
    } catch {
      setStatus({
        kind: "error",
        message: "Vi kunde inte skicka formuläret just nu. Mejla gärna gym@sodertaljesk.se."
      });
    }
  }

  return (
    <form className="member-form" onSubmit={onSubmit}>
      <div className="form-grid">
        <label>
          <span>Förnamn</span>
          <input name="firstName" autoComplete="given-name" required />
        </label>
        <label>
          <span>Efternamn</span>
          <input name="lastName" autoComplete="family-name" required />
        </label>
      </div>
      <label>
        <span>E-post</span>
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        <span>Telefon</span>
        <input name="phone" type="tel" autoComplete="tel" required />
      </label>
      <label>
        <span>Meddelande, valfritt</span>
        <textarea name="message" rows={4} />
      </label>
      <label className="honeypot" aria-hidden="true">
        Företag
        <input name="company" tabIndex={-1} autoComplete="off" />
      </label>
      <label className="check-row">
        <input name="gdpr" type="checkbox" required />
        <span>Jag godkänner att ni hanterar mina personuppgifter enligt gällande lagstiftning.</span>
      </label>
      <button className="button button--primary form-button" type="submit" disabled={status.kind === "loading"}>
        {status.kind === "loading" ? "Skickar" : "Skicka"}{" "}
        {status.kind === "success" ? <CheckCircle2 size={18} /> : <ArrowRight size={18} />}
      </button>
      {status.message ? (
        <p className={`form-status form-status--${status.kind}`} role="status" aria-live="polite">
          {status.message}
        </p>
      ) : null}
    </form>
  );
}
