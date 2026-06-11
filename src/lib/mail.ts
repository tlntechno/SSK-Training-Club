import { contact } from "@/content/site";

export type MemberInterestPayload = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  message?: string;
};

export async function sendMemberInterest(payload: MemberInterestPayload): Promise<{
  ok: boolean;
  mode: "smtp" | "dev-log" | "missing-config";
  error?: string;
}> {
  const recipient = process.env.CONTACT_EMAIL ?? contact.email;
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const port = Number(process.env.SMTP_PORT ?? 587);

  const text = [
    "Ny medlemsförfrågan från ssktrainingclub.se",
    "",
    `Namn: ${payload.firstName} ${payload.lastName}`,
    `E-post: ${payload.email}`,
    `Telefon: ${payload.phone}`,
    "",
    "Meddelande:",
    payload.message?.trim() || "-"
  ].join("\n");

  if (!host || !user || !pass) {
    if (process.env.NODE_ENV !== "production") {
      console.info(text);
      return { ok: true, mode: "dev-log" };
    }

    return {
      ok: false,
      mode: "missing-config",
      error: "E-post är inte konfigurerad ännu."
    };
  }

  const nodemailer = await import("nodemailer");
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass }
  });

  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM ?? recipient,
      to: recipient,
      replyTo: payload.email,
      subject: `Medlemsförfrågan: ${payload.firstName} ${payload.lastName}`,
      text
    });

    return { ok: true, mode: "smtp" };
  } catch (error) {
    return {
      ok: false,
      mode: "smtp",
      error: error instanceof Error ? error.message : "E-post kunde inte skickas."
    };
  }
}
