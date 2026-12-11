// src/app/layout.tsx — Root layout.
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vascuvital · Panel administrativo",
  description: "CRM, agenda y API para el consultorio Vascuvital Cirugía Cardiovascular.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
