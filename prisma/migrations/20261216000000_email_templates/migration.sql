-- Admin-editable customer emails: text overrides per email and the store identity used in all of them.
CREATE TABLE "email_templates" (
    "key" TEXT NOT NULL,
    "subject" TEXT,
    "eyebrow" TEXT,
    "title" TEXT,
    "intro" TEXT,
    "message" TEXT,
    "closing" TEXT,
    "cta_label" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by" INTEGER,

    CONSTRAINT "email_templates_pkey" PRIMARY KEY ("key")
);

CREATE TABLE "email_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "store_name" TEXT,
    "tagline" TEXT,
    "logo_url" TEXT,
    "footer_note" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_settings_pkey" PRIMARY KEY ("id")
);
