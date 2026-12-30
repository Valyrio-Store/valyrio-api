import { AdminOrderAlert } from "./modules/notifications/application/admin-order-alert";
import { Role } from "./shared/domain/roles";
import rateLimit from "express-rate-limit";
import { Router } from "express";
import { env } from "./config/env";
import { createAuthenticate, createOptionalAuthenticate } from "./shared/http/middlewares/authenticate";
import { prisma } from "./shared/infrastructure/prisma";
import { SupabaseFileStorage } from "./shared/infrastructure/supabase-file-storage";

import { AuthService } from "./modules/auth/application/auth.service";
import { BcryptPasswordHasher } from "./modules/auth/infrastructure/bcrypt-password-hasher";
import { GoogleAuthTokenVerifier } from "./modules/auth/infrastructure/google-token-verifier";
import { JwtTokenService } from "./modules/auth/infrastructure/jwt-token-service";
import { AuthController } from "./modules/auth/presentation/auth.controller";
import { createAuthRoutes } from "./modules/auth/presentation/auth.routes";

import { CartService } from "./modules/cart/application/cart.service";
import { PrismaCartRepository } from "./modules/cart/infrastructure/prisma-cart.repository";
import { CartController } from "./modules/cart/presentation/cart.controller";
import { createCartRoutes } from "./modules/cart/presentation/cart.routes";

import { InvoiceService } from "./modules/invoices/application/invoice.service";
import { PrismaInvoiceRepository } from "./modules/invoices/infrastructure/prisma-invoice.repository";
import { InvoiceController } from "./modules/invoices/presentation/invoice.controller";
import { createInvoiceRoutes } from "./modules/invoices/presentation/invoice.routes";

import { SettingsService } from "./modules/settings/application/settings.service";
import { PrismaSettingsRepository } from "./modules/settings/infrastructure/prisma-settings.repository";
import { SettingsController } from "./modules/settings/presentation/settings.controller";
import { createSettingsRoutes } from "./modules/settings/presentation/settings.routes";
import { ShippingService } from "./modules/shipping/application/shipping.service";
import { PrismaShippingRepository } from "./modules/shipping/infrastructure/prisma-shipping.repository";
import { ShippingController } from "./modules/shipping/presentation/shipping.controller";
import { createShippingRoutes } from "./modules/shipping/presentation/shipping.routes";
import { CheckoutPlanner } from "./modules/orders/application/checkout-planner";
import { OrderService } from "./modules/orders/application/order.service";
import { EmailCustomerNotifier, AbandonedCartReminders } from "./modules/notifications/application/customer-notifier.service";
import { NodemailerEmailSender } from "./modules/notifications/infrastructure/nodemailer-email-sender";
import { PrismaAbandonedCartSource } from "./modules/notifications/infrastructure/prisma-abandoned-cart.source";
import { HttpEmailSender } from "./modules/notifications/infrastructure/http-email-sender";
import { EmailSender } from "./modules/notifications/domain/email";
import { Brand, BUNDLED_LOGO } from "./modules/notifications/domain/brand";
import fs from "node:fs";
import path from "node:path";
import { StoredEmailConfig } from "./modules/notifications/application/stored-email-config";
import { EmailAdminService } from "./modules/notifications/application/email-admin.service";
import { PrismaEmailConfigStore } from "./modules/notifications/infrastructure/prisma-email-config.store";
import { EmailController } from "./modules/notifications/presentation/email.controller";
import { createEmailRoutes } from "./modules/notifications/presentation/email.routes";
import { TemplatedPasswordResetMailer } from "./modules/notifications/infrastructure/templated-password-reset-mailer";
import { PrismaCourierDirectory } from "./modules/orders/infrastructure/prisma-courier-directory";
import { PrismaOrderRepository } from "./modules/orders/infrastructure/prisma-order.repository";
import { OrderController } from "./modules/orders/presentation/order.controller";
import { createOrderRoutes } from "./modules/orders/presentation/order.routes";

import { PayPalCheckoutService } from "./modules/payments/application/paypal-checkout.service";
import { PayPalPaymentGateway } from "./modules/payments/infrastructure/paypal-payment-gateway";
import { PrismaPaymentRepository } from "./modules/payments/infrastructure/prisma-payment.repository";
import { PaymentController } from "./modules/payments/presentation/payment.controller";
import { createPaymentRoutes } from "./modules/payments/presentation/payment.routes";

import { ProductService } from "./modules/products/application/product.service";
import { PrismaProductRepository } from "./modules/products/infrastructure/prisma-product.repository";
import { ProductController } from "./modules/products/presentation/product.controller";
import { createProductRoutes } from "./modules/products/presentation/product.routes";

import { ReportService } from "./modules/reports/application/report.service";
import { PrismaReportRepository } from "./modules/reports/infrastructure/prisma-report.repository";
import { ReportController } from "./modules/reports/presentation/report.controller";
import { createReportRoutes } from "./modules/reports/presentation/report.routes";

import { UserService } from "./modules/users/application/user.service";
import { PrismaUserRepository } from "./modules/users/infrastructure/prisma-user.repository";
import { UserController } from "./modules/users/presentation/user.controller";
import { createUserRoutes } from "./modules/users/presentation/user.routes";

const brand = (): Brand => ({
  storeName: env.STORE_NAME,
  tagline: env.STORE_TAGLINE,
  frontendUrl: env.FRONTEND_URL,
  logoSrc: env.STORE_LOGO_URL ?? BUNDLED_LOGO,
  instagramHandle: env.STORE_INSTAGRAM,
  whatsappNumber: env.STORE_WHATSAPP_NUMBER,
  address: env.STORE_ADDRESS,
  city: env.STORE_CITY,
  freeShippingFrom: env.STORE_FREE_SHIPPING_FROM,
});

/** The admin's customizations on top of the configured brand and the shipped text. */
const emailConfig = () => new StoredEmailConfig(new PrismaEmailConfigStore(prisma), brand());

/** The bundled logo as a data URL, so the admin's preview shows it in a browser (the sent email attaches it inline). */
const previewLogo = (): string => {
  const file = path.resolve(__dirname, "../assets/email/logo.png");
  return fs.existsSync(file) ? `data:image/png;base64,${fs.readFileSync(file).toString("base64")}` : "";
};

const emailSender = (): EmailSender =>
  env.EMAIL_PROVIDER === "smtp"
    ? new NodemailerEmailSender({ user: env.MAIL_USER, pass: env.MAIL_PASS, fromName: env.MAIL_FROM_NAME })
    : new HttpEmailSender({
        provider: env.EMAIL_PROVIDER,
        apiKey: env.EMAIL_API_KEY,
        fromAddress: env.MAIL_FROM_ADDRESS || env.MAIL_USER,
        fromName: env.MAIL_FROM_NAME,
      });

/** Sends the customer emails. Recipients are read from the users table; inactive accounts get nothing. */
function buildCustomerNotifier(userRepository: PrismaUserRepository) {
  const sender = emailSender();
  const adminAlert = new AdminOrderAlert(sender, {
    // Active admins who kept the default (or turned on) the new-order email.
    findOrderAlertRecipients: () =>
      prisma.user.findMany({
        where: { roleId: Role.ADMIN, status: "Activo", orderAlerts: true },
        select: { email: true },
      }),
  });
  return new EmailCustomerNotifier(sender, emailConfig(), {
    findRecipient: async (userId) => {
      const user = await userRepository.findProfile(userId);
      if (!user || user.status !== "active") return null;
      return { email: user.email, firstName: user.firstName ?? "" };
    },
  }, undefined, adminAlert);
}

/** Used by the daily job that reminds customers about idle carts. */
export function buildAbandonedCartReminders(): AbandonedCartReminders {
  return new AbandonedCartReminders(new PrismaAbandonedCartSource(prisma), emailSender(), emailConfig());
}

/** Wires every module: the only place that knows which implementation backs each port. */
export function buildRouters(): Router[] {
  const storage = new SupabaseFileStorage(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);

  const hasher = new BcryptPasswordHasher();
  const userRepository = new PrismaUserRepository(prisma);
  const notifier = buildCustomerNotifier(userRepository);
  const productRepository = new PrismaProductRepository(prisma);
  const cartRepository = new PrismaCartRepository(prisma);
  const cartService = new CartService(cartRepository, productRepository, notifier);
  const orderRepository = new PrismaOrderRepository(prisma);
  const shippingService = new ShippingService(new PrismaShippingRepository(prisma));
  const settingsService = new SettingsService(new PrismaSettingsRepository(prisma), env.DEDICATION_FEE_NIO);
  const planner = new CheckoutPlanner(cartRepository, productRepository, shippingService, settingsService);

  const authService = new AuthService(
    userRepository,
    hasher,
    new JwtTokenService(env.JWT_SECRET, env.JWT_EXPIRES_IN),
    new GoogleAuthTokenVerifier(env.GOOGLE_CLIENT_ID),
    new TemplatedPasswordResetMailer(emailSender(), emailConfig()),
    cartService,
    undefined,
    notifier,
  );
  const authenticate = createAuthenticate((token) => authService.authenticate(token));
  const optionalAuthenticate = createOptionalAuthenticate((token) => authService.authenticate(token));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: "TOO_MANY_REQUESTS", message: "Too many attempts, try again later" } },
  });

  const orderService = new OrderService(orderRepository, planner, {
    storeName: env.STORE_NAME,
    whatsappNumber: env.STORE_WHATSAPP_NUMBER,
    timeZone: env.STORE_TIMEZONE,
  }, new PrismaCourierDirectory(prisma), notifier);

  const paypalCheckout = new PayPalCheckoutService(
    planner,
    new PayPalPaymentGateway({
      clientId: env.PAYPAL_CLIENT_ID,
      clientSecret: env.PAYPAL_CLIENT_SECRET,
      environment: env.PAYPAL_ENVIRONMENT,
    }),
    new PrismaPaymentRepository(prisma),
    orderRepository,
    env.EXCHANGE_RATE_NIO_PER_USD,
    settingsService,
    notifier,
  );

  return [
    createAuthRoutes(new AuthController(authService), authLimiter),
    createUserRoutes(
      new UserController(new UserService(userRepository, storage, hasher, env.SUPABASE_AVATARS_BUCKET)),
      authenticate,
    ),
    createProductRoutes(
      new ProductController(new ProductService(productRepository, storage, env.SUPABASE_PRODUCTS_BUCKET)),
      authenticate,
      optionalAuthenticate,
    ),
    createCartRoutes(new CartController(cartService), authenticate),
    createShippingRoutes(new ShippingController(shippingService), authenticate),
    createSettingsRoutes(new SettingsController(settingsService), authenticate),
    createPaymentRoutes(new PaymentController(paypalCheckout), authenticate),
    createOrderRoutes(new OrderController(orderService), authenticate),
    createInvoiceRoutes(new InvoiceController(new InvoiceService(new PrismaInvoiceRepository(prisma))), authenticate),
    createEmailRoutes(
      new EmailController(
        new EmailAdminService(
          new PrismaEmailConfigStore(prisma),
          brand(),
          emailSender(),
          storage,
          env.SUPABASE_BRANDING_BUCKET,
          previewLogo(),
        ),
        async (userId) => (await userRepository.findProfile(userId))?.email ?? null,
      ),
      authenticate,
    ),
    createReportRoutes(new ReportController(new ReportService(new PrismaReportRepository(prisma), env.STORE_TIMEZONE)), authenticate),
  ];
}
