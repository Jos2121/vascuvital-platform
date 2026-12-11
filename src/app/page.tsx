// src/app/page.tsx — Redirige al panel (protegido por middleware).
import { redirect } from "next/navigation";

export default function Home() {
  redirect("/calendar");
}
