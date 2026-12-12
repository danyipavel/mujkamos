import type { Locale } from "@kamos/contracts";
import type { MailMessage } from "../mail/mailer.js";

const texts: Record<Locale, { subject: string; body: (url: string) => string }> = {
  cs: { subject: "Potvrď svůj e-mail v Kámošovi", body: (u) => `Ahoj,\n\npro dokončení registrace v Kámošovi klikni na odkaz:\n${u}\n\nPokud ses neregistroval(a), e-mail ignoruj.` },
  sk: { subject: "Potvrď svoj e-mail v Kámošovi", body: (u) => `Ahoj,\n\nna dokončenie registrácie v Kámošovi klikni na odkaz:\n${u}\n\nAk si sa neregistroval(a), e-mail ignoruj.` },
  en: { subject: "Confirm your email for Kámoš", body: (u) => `Hi,\n\nto finish signing up for Kámoš, open this link:\n${u}\n\nIf you didn't sign up, ignore this email.` },
};

export function verificationEmail(to: string, url: string, locale: string): MailMessage {
  const t = texts[(locale in texts ? locale : "cs") as Locale];
  return { to, subject: t.subject, text: t.body(url) };
}
