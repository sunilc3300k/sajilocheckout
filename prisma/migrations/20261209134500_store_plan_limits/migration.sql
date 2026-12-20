ALTER TABLE "stores"
ADD COLUMN "monthly_order_limit" INTEGER NOT NULL DEFAULT 20,
ADD COLUMN "subscription_expires_at" TIMESTAMP(3);
