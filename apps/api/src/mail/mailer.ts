import nodemailer from "nodemailer";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

export const MAILER = Symbol("MAILER");

/** Odesílání přes SMTP (lokálně Mailpit na :1025). Bez SMTP_URL jen vypisuje do logu. */
export function createMailer(smtpUrl = process.env.SMTP_URL): Mailer {
  if (!smtpUrl) {
    return {
      async send(m) {
        console.log(`[e-mail] ${m.to}: ${m.subject}\n${m.text}`);
      },
    };
  }
  const transport = nodemailer.createTransport(smtpUrl);
  const from = process.env.MAIL_FROM ?? "Kámoš <noreply@mujkamos.cz>";
  return {
    async send(m) {
      await transport.sendMail({ from, ...m });
    },
  };
}

/** Pro testy: e-maily se jen ukládají. */
export class MemoryMailer implements Mailer {
  readonly sent: MailMessage[] = [];
  async send(m: MailMessage) {
    this.sent.push(m);
  }
}
