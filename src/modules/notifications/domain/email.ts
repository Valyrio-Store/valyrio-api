export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Port: anything that can deliver an email (SMTP today, an email API later). */
export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}
