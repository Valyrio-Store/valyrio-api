-- Admins get an email for each new order (on by default).
ALTER TABLE "USUARIO" ADD COLUMN "avisarPedidos" BOOLEAN NOT NULL DEFAULT true;
