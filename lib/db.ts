import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const prismaGlobal = globalThis as typeof globalThis & {
  hamroCheckoutPrisma?: PrismaClient;
};

export function getDb() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required before accessing the database.");
  }

  prismaGlobal.hamroCheckoutPrisma ??= new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  return prismaGlobal.hamroCheckoutPrisma;
}
