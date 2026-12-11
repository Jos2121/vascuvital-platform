// Singleton de PrismaClient seguro para Next.js (evita instancias múltiples en HMR).
// En desarrollo, Next recarga módulos en cada cambio; sin esto se abrirían
// decenas de conexiones a PostgreSQL. Reutilizamos la instancia global.

import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
