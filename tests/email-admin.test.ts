import { describe, expect, it } from "vitest";
import { EmailAdminService } from "../src/modules/notifications/application/email-admin.service";
import { EmailCustomerNotifier, AbandonedCartReminders } from "../src/modules/notifications/application/customer-notifier.service";
import { StoredEmailConfig } from "../src/modules/notifications/application/stored-email-config";
import { Brand } from "../src/modules/notifications/domain/brand";
import { EMAIL_DEFINITIONS, EMAIL_KEYS, EmailKey, unknownVariables } from "../src/modules/notifications/domain/email-catalog";
import { EmailMessage, EmailSender } from "../src/modules/notifications/domain/email";
import {
  BrandOverrides,
  CopyOverrides,
  EmailConfigStore,
  StoredTemplate,
  noBrandOverrides,
} from "../src/modules/notifications/domain/email-config";
import { renderSample } from "../src/modules/notifications/domain/email-samples";
import { welcomeEmail } from "../src/modules/notifications/domain/email-templates";
import { mergeCopy, noOverrides } from "../src/modules/notifications/domain/email-config";
import { AppError } from "../src/shared/domain/errors";

const brand: Brand = {
  storeName: "Valyrio Plus",
  tagline: "Accesorios que hablan por ti",
  frontendUrl: "https://v.example.com",
  logoSrc: "cid:valyrio-logo",
  instagramHandle: "valyrio_plus",
  whatsappNumber: "50581450473",
  address: "Altamira",
  city: "Managua",
  freeShippingFrom: 1500,
};

class MemoryStore implements EmailConfigStore {
  templates = new Map<EmailKey, StoredTemplate>();
  brandOverrides: BrandOverrides = noBrandOverrides();
  async listTemplates() {
    return [...this.templates.values()];
  }
  async getTemplate(key: EmailKey) {
    return this.templates.get(key) ?? null;
  }
  async saveTemplate(key: EmailKey, overrides: CopyOverrides, enabled: boolean) {
    const stored = { key, overrides, enabled, updatedAt: new Date() };
    this.templates.set(key, stored);
    return stored;
  }
  async deleteTemplate(key: EmailKey) {
    this.templates.delete(key);
  }
  async getBrand() {
    return this.brandOverrides;
  }
  async saveBrand(overrides: BrandOverrides) {
    this.brandOverrides = overrides;
    return overrides;
  }
}

class RecordingSender implements EmailSender {
  sent: EmailMessage[] = [];
  async send(message: EmailMessage) {
    this.sent.push(message);
  }
}

const setup = () => {
  const store = new MemoryStore();
  const sender = new RecordingSender();
  const uploads: string[] = [];
  const storage = { upload: async (_bucket: string, file: { originalName: string }) => (uploads.push(file.originalName), "https://cdn.example.com/logo.png") };
  const admin = new EmailAdminService(store, brand, sender, storage, "products", "data:image/png;base64,AAA");
  return { store, sender, admin, uploads };
};

const fails = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error as AppError;
  }
  throw new Error("expected the call to fail");
};

describe("email catalog", () => {
  it("has a definition, with shipped text, for every email key", () => {
    expect(EMAIL_DEFINITIONS.map((d) => d.key).sort()).toEqual([...EMAIL_KEYS].sort());
    for (const d of EMAIL_DEFINITIONS) {
      expect(d.defaults.subject.length).toBeGreaterThan(0);
      expect(d.defaults.title.length).toBeGreaterThan(0);
      expect(d.defaults.ctaLabel.length).toBeGreaterThan(0);
    }
  });

  it("only uses variables that each email actually provides", () => {
    for (const d of EMAIL_DEFINITIONS) {
      for (const value of Object.values(d.defaults)) expect(unknownVariables(value, d.variables)).toEqual([]);
    }
  });

  it("renders every email from its shipped text", () => {
    for (const key of EMAIL_KEYS) {
      const email = renderSample(key, brand, mergeCopy(key, noOverrides()));
      expect(email.html).toContain("<!doctype html>");
      expect(email.subject).not.toContain("{{");
      expect(email.html).not.toContain("{{");
    }
  });
});

describe("custom text in the template", () => {
  it("fills variables, shows bold and splits paragraphs", () => {
    const copy = { ...mergeCopy("welcome", noOverrides()), message: "Hola **{{firstName}}**\nsegunda línea\n\nOtro párrafo en {{storeName}}" };
    const { html } = welcomeEmail(brand, { firstName: "Ana" }, copy);
    expect(html).toContain("<strong>Ana</strong>");
    expect(html).toContain("segunda línea");
    expect(html).toContain("<br>");
    expect(html).toContain("Otro párrafo en Valyrio Plus");
  });

  it("escapes HTML written by the admin and by the customer", () => {
    const copy = { ...mergeCopy("welcome", noOverrides()), title: "<script>alert(1)</script>", message: "<img src=x onerror=alert(1)> {{firstName}}" };
    const { html } = welcomeEmail(brand, { firstName: "<b>Ana</b>" }, copy);
    expect(html).not.toContain("<script>alert(1)");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;b&gt;Ana&lt;/b&gt;");
  });

  it("hides the intro when it is empty", () => {
    const copy = { ...mergeCopy("welcome", noOverrides()), intro: "" };
    expect(welcomeEmail(brand, { firstName: "Ana" }, copy).html).not.toContain("ya está lista");
  });
});

describe("EmailAdminService", () => {
  it("lists every email with its shipped text and nothing customized", async () => {
    const { admin } = setup();
    const list = await admin.list();
    expect(list).toHaveLength(EMAIL_KEYS.length);
    expect(list.every((e) => e.customized.length === 0 && e.enabled)).toBe(true);
  });

  it("saves edits, reports what was customized and keeps the rest as shipped", async () => {
    const { admin } = setup();
    const updated = await admin.update("welcome", { copy: { title: "¡Hola de nuevo!" } });
    expect(updated.copy.title).toBe("¡Hola de nuevo!");
    expect(updated.customized).toEqual(["title"]);
    expect(updated.copy.subject).toBe(updated.defaults.subject);
  });

  it("restores a field with null and the whole email with reset", async () => {
    const { admin } = setup();
    await admin.update("welcome", { copy: { title: "X", eyebrow: "Y" } });
    expect((await admin.update("welcome", { copy: { title: null } })).customized).toEqual(["eyebrow"]);
    expect((await admin.reset("welcome")).customized).toEqual([]);
  });

  it("rejects unknown variables, empty required fields and long text", async () => {
    const { admin } = setup();
    const error = await fails(admin.update("welcome", { copy: { title: "Hola {{nombre}}", subject: "  ", message: "x".repeat(2001) } }));
    expect(error.status).toBe(400);
    const fields = error.details!.map((d) => `${d.field}: ${d.message}`);
    expect(fields).toContain("title: Unknown variable: {{nombre}}");
    expect(fields).toContain("subject: Cannot be empty");
    expect(fields.some((f) => f.startsWith("message: At most"))).toBe(true);
  });

  it("only offers each email its own variables", async () => {
    const { admin } = setup();
    expect((await fails(admin.update("welcome", { copy: { title: "Pedido {{orderCode}}" } }))).status).toBe(400);
    await expect(admin.update("order_confirmed", { copy: { title: "Pedido {{orderCode}}" } })).resolves.toBeTruthy();
  });

  it("does not let the password recovery email be switched off", async () => {
    const { admin } = setup();
    expect((await fails(admin.update("password_reset", { enabled: false }))).status).toBe(422);
    expect((await admin.update("welcome", { enabled: false })).enabled).toBe(false);
  });

  it("answers 404 for an unknown email", async () => {
    const { admin } = setup();
    expect((await fails(admin.get("nope"))).status).toBe(404);
  });

  it("previews unsaved edits with sample data and shows the logo in the browser", async () => {
    const { admin, store } = setup();
    const preview = await admin.preview("welcome", { title: "Borrador" });
    expect(preview.html).toContain("Borrador");
    expect(preview.html).toContain("data:image/png;base64,AAA");
    expect(preview.html).not.toContain("cid:valyrio-logo");
    expect(store.templates.size).toBe(0);
  });

  it("sends a test to the given address, marked as a test, without saving the draft", async () => {
    const { admin, sender, store } = setup();
    await admin.sendTest("order_out_for_delivery", "admin@example.com", { title: "Va para allá" });
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]!.to).toBe("admin@example.com");
    expect(sender.sent[0]!.subject.startsWith("[Prueba]")).toBe(true);
    expect(sender.sent[0]!.html).toContain("Va para allá");
    expect(sender.sent[0]!.html).toContain("Carlos Moto");
    expect(store.templates.size).toBe(0);
  });

  it("reports a mail failure on the test email as a bad gateway, not a crash", async () => {
    const { admin, sender } = setup();
    sender.send = async () => {
      throw new Error("smtp down");
    };
    expect((await fails(admin.sendTest("welcome", "admin@example.com"))).status).toBe(502);
  });

  it("customizes the store identity in every email, and restores it", async () => {
    const { admin } = setup();
    await admin.updateBranding({ storeName: "Otra Tienda", tagline: "Nuevo lema", footerNote: "Nota al pie" });
    const html = (await admin.preview("welcome")).html;
    expect(html).toContain("Nuevo lema");
    expect(html).toContain("Nota al pie");
    expect(html).toContain("Otra Tienda");
    const restored = await admin.updateBranding({ storeName: null, tagline: null, footerNote: null });
    expect(restored.customized).toEqual([]);
    expect(restored.storeName).toBe("Valyrio Plus");
  });

  it("validates the logo URL and stores an uploaded logo", async () => {
    const { admin, uploads } = setup();
    expect((await fails(admin.updateBranding({ logoUrl: "javascript:alert(1)" }))).status).toBe(400);
    const view = await admin.uploadLogo({ originalName: "logo.png", mimeType: "image/png", buffer: Buffer.from("x") });
    expect(view.logoUrl).toBe("https://cdn.example.com/logo.png");
    expect(uploads).toEqual(["logo.png"]);
    expect((await admin.preview("welcome")).html).toContain("https://cdn.example.com/logo.png");
    expect((await fails(admin.uploadLogo({ originalName: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("x") }))).status).toBe(400);
  });
});

describe("senders use the admin's configuration", () => {
  const lookup = { findRecipient: async () => ({ email: "ana@example.com", firstName: "Ana" }) };

  it("sends the edited text and brand", async () => {
    const { store, sender, admin } = setup();
    await admin.update("welcome", { copy: { subject: "Bienvenida {{firstName}}" } });
    await admin.updateBranding({ logoUrl: "https://cdn.example.com/new.png" });
    const notifier = new EmailCustomerNotifier(sender, new StoredEmailConfig(store, brand), lookup);
    await notifier.welcome(1);
    expect(sender.sent[0]!.subject).toBe("Bienvenida Ana");
    expect(sender.sent[0]!.html).toContain("https://cdn.example.com/new.png");
  });

  it("sends nothing when the admin switched the email off", async () => {
    const { store, sender, admin } = setup();
    await admin.update("welcome", { enabled: false });
    const notifier = new EmailCustomerNotifier(sender, new StoredEmailConfig(store, brand), lookup);
    await notifier.welcome(1);
    expect(sender.sent).toHaveLength(0);
  });

  it("does not run the abandoned-cart reminders when switched off", async () => {
    const { store, sender, admin } = setup();
    await admin.update("abandoned_cart", { enabled: false });
    let looked = false;
    const reminders = new AbandonedCartReminders({ findAbandoned: async () => ((looked = true), []), markReminded: async () => undefined }, sender, new StoredEmailConfig(store, brand));
    expect(await reminders.run(new Date(), new Date())).toEqual({ sent: 0, failed: 0 });
    expect(looked).toBe(false);
  });

  it("falls back to the shipped text when the database fails", async () => {
    const { store, sender } = setup();
    store.getTemplate = async () => {
      throw new Error("db down");
    };
    const errors: string[] = [];
    const notifier = new EmailCustomerNotifier(sender, new StoredEmailConfig(store, brand, (c) => errors.push(c)), lookup);
    await notifier.welcome(1);
    expect(sender.sent).toHaveLength(1);
    expect(errors).toHaveLength(1);
  });
});
