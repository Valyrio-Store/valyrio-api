/**
 * Sends the abandoned-cart reminders. Run it once a day from any scheduler
 * (a cron job, GitHub Actions, the hosting platform's cron): `npm run jobs:abandoned-carts`.
 * Each cart gets at most one reminder, so running it more often is harmless.
 */
import { buildAbandonedCartReminders } from "../container";
import { prisma } from "../shared/infrastructure/prisma";
import { ABANDONED_AFTER_MS } from "../modules/notifications/domain/abandoned-cart";

async function main(): Promise<void> {
  const reminders = buildAbandonedCartReminders();
  const inactiveSince = new Date(Date.now() - ABANDONED_AFTER_MS);
  const result = await reminders.run(new Date(), inactiveSince);
  console.log(`Abandoned cart reminders: ${result.sent} sent, ${result.failed} failed`);
  if (result.failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error("Abandoned cart job failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
