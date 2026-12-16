// src/lib/utils.ts
// Helper `cn` para combinar clases de Tailwind (usado por shadcn/ui).

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Parsea un parámetro de paginación (`?page=`) de forma segura (nunca NaN). */
export function parsePage(value: string | null | undefined, fallback = 1): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.floor(n));
}
