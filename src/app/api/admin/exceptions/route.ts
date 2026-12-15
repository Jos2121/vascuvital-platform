// /api/admin/exceptions — CRUD de ScheduleException (feriados, días libres, turnos especiales).
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

const CreateBody = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  doctorId: z.string().nullable().optional(),
  type: z.enum(["HOLIDAY", "DAY_OFF", "CUSTOM_SHIFT"]),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  reason: z.string().nullable().optional(),
});

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth) return auth;
  const url = new URL(req.url);
  const PAGE_SIZE = 10;
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
  const skip = (page - 1) * PAGE_SIZE;

  const [exceptions, total] = await Promise.all([
    prisma.scheduleException.findMany({
      include: { doctor: true },
      orderBy: { date: "asc" },
      skip,
      take: PAGE_SIZE,
    }),
    prisma.scheduleException.count(),
  ]);
  return NextResponse.json({ exceptions, total, page, pageSize: PAGE_SIZE });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth) return auth;
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad Request", message: "Body inválido." }, { status: 400 });
  }
  const parsed = CreateBody.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Bad Request", message: "Body inválido.", details: parsed.error.issues },
      { status: 400 },
    );
  }
  const { date, ...rest } = parsed.data;
  const created = await prisma.scheduleException.create({
    data: { date: new Date(`${date}T00:00:00Z`), ...rest },
    include: { doctor: true },
  });
  return NextResponse.json({ ok: true, exception: created }, { status: 201 });
}
