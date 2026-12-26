import { describe, expect, it, vi } from "vitest";
import { HttpEmailSender } from "../src/modules/notifications/infrastructure/http-email-sender";

const message = {
  to: "ana@example.com",
  subject: "Hola",
  html: '<p>Hola</p><img src="cid:valyrio-logo" alt="logo"><img src="https://cdn.example.com/x.png">',
  text: "Hola",
};
const ok = () => new Response('{"id":"1"}', { status: 200 });

describe("HttpEmailSender", () => {
  it("posts to Resend with a bearer key and the verified sender", async () => {
    const fetchImpl = vi.fn(async () => ok());
    await new HttpEmailSender({ provider: "resend", apiKey: "re_key", fromAddress: "tienda@valyrio.com", fromName: "Valyrio", fetchImpl }).send(message);

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer re_key");
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ from: "Valyrio <tienda@valyrio.com>", to: ["ana@example.com"], subject: "Hola", text: "Hola" });
  });

  it("posts to Brevo with an api-key header and its own payload shape", async () => {
    const fetchImpl = vi.fn(async () => ok());
    await new HttpEmailSender({ provider: "brevo", apiKey: "xkey", fromAddress: "tienda@valyrio.com", fromName: "Valyrio", fetchImpl }).send(message);

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect((init.headers as Record<string, string>)["api-key"]).toBe("xkey");
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ sender: { name: "Valyrio", email: "tienda@valyrio.com" }, to: [{ email: "ana@example.com" }], subject: "Hola", textContent: "Hola" });
  });

  it("drops the bundled cid logo but keeps remote images", async () => {
    const fetchImpl = vi.fn(async () => ok());
    await new HttpEmailSender({ provider: "resend", apiKey: "k", fromAddress: "a@b.c", fromName: "V", fetchImpl }).send(message);
    const html = JSON.parse(((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).html as string;
    expect(html).not.toContain("cid:");
    expect(html).toContain("https://cdn.example.com/x.png");
  });

  it("throws with the provider's answer when the email is rejected", async () => {
    const fetchImpl = vi.fn(async () => new Response('{"message":"domain not verified"}', { status: 403 }));
    await expect(
      new HttpEmailSender({ provider: "resend", apiKey: "k", fromAddress: "a@b.c", fromName: "V", fetchImpl }).send(message),
    ).rejects.toThrow(/resend rejected the email \(403\).*domain not verified/);
  });
});
