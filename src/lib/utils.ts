// src/lib/utils.ts
// Helper `cn` para combinar clases de Tailwind (usado por shadcn/ui).

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
