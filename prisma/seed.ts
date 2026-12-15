// prisma/seed.ts — Datos semilla de Vascuvital (NO destructivo).
// Ejecutar con: `npx tsx prisma/seed.ts`
// Crea: admin inicial, doctores, horarios, feriados 2026 y KnowledgeItems.
// SPEC.md §3 (reglas de negocio), §4 (esquema), §7 (KnowledgeItems).
//
// POLÍTICA NO DESTRUCTIVA: si un registro ya existe, se RESPETA (no se pisa).
// Esto permite editar datos desde el panel sin que un redeploy los pierda.
// Para forzar re-siembra de feriados: SEED_FORCE_HOLIDAYS=1 tsx prisma/seed.ts.
// Para forzar re-siembra de TODO, elimina los registros desde el panel primero.

import { PrismaClient, ShiftLabel } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// ── Admin inicial (SPEC §6 + §3) ──────────────────────────────────────────────
// NO destructivo: solo crea el admin si no existe. Si ya existe, NO pisa su
// password ni su nombre (respeta ediciones hechas desde el panel).
async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL ?? "admin@vascuvital.com";
  const password = process.env.ADMIN_PASSWORD ?? "AdminVascuvital2026!";
  const passwordHash = await bcrypt.hash(password, 10);

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`✓ Admin ya existe: ${email} (no se sobreescribe)`);
    return;
  }

  await prisma.user.create({
    data: {
      email,
      passwordHash,
      name: "Administrador Vascuvital",
      role: "ADMIN",
    },
  });

  console.log(`✓ Admin creado: ${email}`);
}

// ── Doctores + horarios (SPEC §3) ─────────────────────────────────────────────
type ScheduleSeed = {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  shiftLabel: ShiftLabel;
};

type DoctorSeed = {
  slug: string;
  name: string;
  specialty: string;
  cmp: string;
  rne: string;
  slotDurationMin: number;
  bookingTemplateKey: string;
  colorHex: string;
  schedules: ScheduleSeed[];
};

const DOCTORS: DoctorSeed[] = [
  {
    slug: "dr-carlos-quispe",
    name: "Dr. Carlos Quispe Vizcarra",
    specialty: "Cirugía Cardiovascular",
    cmp: "40023",
    rne: "23606",
    slotDurationMin: 20,
    bookingTemplateKey: "cita reservada dr carlos quispe",
    colorHex: "#2563eb",
    schedules: [
      { dayOfWeek: 1, startTime: "18:00", endTime: "20:00", shiftLabel: "Noche" }, // Lunes
      { dayOfWeek: 3, startTime: "08:00", endTime: "12:00", shiftLabel: "Manana" }, // Miércoles mañana
      { dayOfWeek: 3, startTime: "19:00", endTime: "21:00", shiftLabel: "Noche" }, // Miércoles noche
      { dayOfWeek: 5, startTime: "08:00", endTime: "12:00", shiftLabel: "Manana" }, // Viernes
      { dayOfWeek: 6, startTime: "19:00", endTime: "21:00", shiftLabel: "Noche" }, // Sábado
    ],
  },
  {
    slug: "dra-cindy-vasquez",
    name: "Dra. Cindy Vásquez Marzano",
    specialty: "Cirugía Cardiovascular",
    cmp: "56891",
    rne: "25782",
    slotDurationMin: 20,
    bookingTemplateKey: "cita reservada dra cindy vasquez",
    colorHex: "#db2777",
    schedules: [
      { dayOfWeek: 5, startTime: "16:00", endTime: "19:00", shiftLabel: "Tarde" }, // Viernes tarde
    ],
  },
];

// NO destructivo: si el doctor ya existe, NO se sobreescriben sus datos
// (respeta ediciones hechas desde el panel: nombre, especialidad, CMP, RNE,
// duración de slot, bookingTemplateKey, color, estado).
// Los horarios solo se crean si el doctor NO tiene ninguno; si ya tiene
// horarios (creados/editados desde el panel), se respetan.
async function seedDoctors() {
  for (const d of DOCTORS) {
    const existing = await prisma.doctor.findUnique({ where: { slug: d.slug } });

    if (existing) {
      // Doctor ya existe: respetar datos del panel. Solo aseguramos horarios
      // si el doctor no tiene ninguno registrado.
      const scheduleCount = await prisma.doctorSchedule.count({
        where: { doctorId: existing.id },
      });
      if (scheduleCount === 0) {
        for (const s of d.schedules) {
          await prisma.doctorSchedule.create({
            data: {
              doctorId: existing.id,
              dayOfWeek: s.dayOfWeek,
              startTime: s.startTime,
              endTime: s.endTime,
              shiftLabel: s.shiftLabel,
              isActive: true,
            },
          });
        }
        console.log(`✓ Doctor ya existe: ${d.name} (${d.schedules.length} turnos sembrados)`);
      } else {
        console.log(`✓ Doctor ya existe: ${d.name} (${scheduleCount} turnos preservados del panel)`);
      }
      continue;
    }

    // Doctor nuevo: crear con datos del seed.
    const doctor = await prisma.doctor.create({
      data: {
        slug: d.slug,
        name: d.name,
        specialty: d.specialty,
        cmp: d.cmp,
        rne: d.rne,
        slotDurationMin: d.slotDurationMin,
        bookingTemplateKey: d.bookingTemplateKey,
        colorHex: d.colorHex,
        isActive: true,
      },
    });

    for (const s of d.schedules) {
      await prisma.doctorSchedule.create({
        data: {
          doctorId: doctor.id,
          dayOfWeek: s.dayOfWeek,
          startTime: s.startTime,
          endTime: s.endTime,
          shiftLabel: s.shiftLabel,
          isActive: true,
        },
      });
    }

    console.log(`✓ Doctor creado: ${d.name} (${d.schedules.length} turnos)`);
  }
}

// ── Feriados Perú 2026 (SPEC §3) ──────────────────────────────────────────────
const HOLIDAYS_2026: { date: string; reason: string }[] = [
  { date: "2026-06-29", reason: "San Pedro y San Pablo" },
  { date: "2026-07-23", reason: "Día de la Fuerza Aérea" },
  { date: "2026-07-28", reason: "Fiestas Patrias - Día 1" },
  { date: "2026-07-29", reason: "Fiestas Patrias - Día 2" },
  { date: "2026-08-30", reason: "Santa Rosa de Lima" },
  { date: "2026-10-08", reason: "Día de la Marina" },
  { date: "2026-11-01", reason: "Día de Todos los Santos" },
  { date: "2026-12-08", reason: "Inmaculada Concepción" },
  { date: "2026-12-25", reason: "Navidad" },
];

// Feriados: ScheduleException no tiene un campo único utilizable para upsert
// (doctorId es nullable → una compuesta [date, type] no sirve con NULL).
// COMPORTAMIENTO: solo se siembran feriados del 2026 si NO existe ninguno
// ya marcado como HOLIDAY global. Si ya hay feriados (agregados manualmente
// o por un seed anterior), se respetan. Para forzar refrescar la lista de
// feriados, elimina los feriados desde el panel o corre con SEED_FORCE_HOLIDAYS=1.
async function seedHolidays() {
  if (process.env.SEED_FORCE_HOLIDAYS !== "1") {
    const existing = await prisma.scheduleException.count({
      where: { type: "HOLIDAY", doctorId: null },
    });
    if (existing > 0) {
      console.log(`✓ Feriados ya existen: ${existing} (preservados del panel)`);
      return;
    }
  }

  // Modo forzado (SEED_FORCE_HOLIDAYS=1): limpia y recrea feriados semilla.
  await prisma.scheduleException.deleteMany({
    where: { type: "HOLIDAY", doctorId: null },
  });

  for (const h of HOLIDAYS_2026) {
    await prisma.scheduleException.create({
      data: {
        date: new Date(`${h.date}T00:00:00Z`),
        doctorId: null, // aplica a todo el consultorio
        type: "HOLIDAY",
        reason: h.reason,
      },
    });
  }
  console.log(`✓ Feriados 2026: ${HOLIDAYS_2026.length}`);
}

// ── KnowledgeItems (SPEC §7) ──────────────────────────────────────────────────
type KnowledgeSeed = {
  key: string;
  aliases: string[];
  title: string;
  description: string;
  mediaType: "image" | null;
  mediaUrl: string | null;
};

const IMG_INFO = "https://imagenes.inspiramkt.agency/vascuvital0005.jpg";
const IMG_COSTS = "https://imagenes.inspiramkt.agency/vascuvital0003.jpg";
const IMG_CARLOS = "https://imagenes.inspiramkt.agency/vascuvital0001.jpg";
const IMG_CINDY = "https://imagenes.inspiramkt.agency/vascuvital0002.jpg";

const LOCATION =
  "Av. Brasil Nro. 2730, Edificio Qualis, Consultorio 502 - Pueblo Libre";
const LOCATION_MAP = "https://maps.app.goo.gl/4a1LdqKqU6otAtsS7";

const KNOWLEDGE: KnowledgeSeed[] = [
  {
    key: "info",
    aliases: ["informacion", "información", "ubicacion", "ubicación", "direccion", "dirección", "horario", "horarios", "consultorio"],
    title: "Información general del consultorio",
    description: `Vascuvital Cirugía Cardiovascular.\nUbicación: ${LOCATION}.\nMapa: ${LOCATION_MAP}\nAtendemos con cita previa.`,
    mediaType: "image",
    mediaUrl: IMG_INFO,
  },
  {
    key: "costo escleroterapia",
    aliases: ["escleroterapia", "precio escleroterapia", "costo escleroterapia de varices"],
    title: "Costo de Escleroterapia",
    description: "El costo de la escleroterapia es S/. 350 por sesión.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "costo laser transdermico",
    aliases: ["laser transdermico", "láser transdérmico", "precio laser transdermico", "costo laser transdermico de varices"],
    title: "Costo de Láser Transdérmico",
    description: "El costo del láser transdérmico es S/. 600 por sesión.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "costo stripping de varices reticulares",
    aliases: ["stripping varices reticulares", "stripping de varices reticulares", "precio stripping"],
    title: "Costo de Stripping de Varices Reticulares",
    description: "El costo del stripping de várices reticulares es S/. 2,500.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "costo eco doppler venoso de una extremidad",
    aliases: ["eco doppler venoso una extremidad", "ecodoppler venoso una extremidad", "precio eco doppler venoso una extremidad"],
    title: "Costo de Eco Doppler Venoso de una Extremidad",
    description: "El costo del eco doppler venoso de una extremidad es S/. 250.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "costo eco doppler venoso de ambas extremidades",
    aliases: ["eco doppler venoso ambas extremidades", "ecodoppler venoso ambas extremidades", "precio eco doppler venoso ambas extremidades"],
    title: "Costo de Eco Doppler Venoso de Ambas Extremidades",
    description: "El costo del eco doppler venoso de ambas extremidades es S/. 400.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "costo eco doppler arterial de una extremidad",
    aliases: ["eco doppler arterial una extremidad", "ecodoppler arterial una extremidad", "precio eco doppler arterial una extremidad"],
    title: "Costo de Eco Doppler Arterial de una Extremidad",
    description: "El costo del eco doppler arterial de una extremidad es S/. 250.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "costo eco doppler arterial de ambas extremidades",
    aliases: ["eco doppler arterial ambas extremidades", "ecodoppler arterial ambas extremidades", "precio eco doppler arterial ambas extremidades"],
    title: "Costo de Eco Doppler Arterial de Ambas Extremidades",
    description: "El costo del eco doppler arterial de ambas extremidades es S/. 400.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "costo ecografia carotidea",
    aliases: ["ecografia carotidea", "ecografía carotídea", "precio ecografia carotidea", "eco carotidea"],
    title: "Costo de Ecografía Carotídea",
    description: "El costo de la ecografía carotídea es S/. 250.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "costo ecografia vascular para creacion de fistula arterio venosa",
    aliases: ["ecografia vascular fistula arterio venosa", "fistula arteriovenosa", "fístula arteriovenosa", "creacion fistula"],
    title: "Costo de Ecografía Vascular para Creación de Fístula Arteriovenosa",
    description: "El costo de la ecografía vascular para creación de fístula arteriovenosa es S/. 300.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "costo informe medico cardiovascular",
    aliases: ["informe medico cardiovascular", "informe médico cardiovascular", "informe cardiovascular"],
    title: "Costo de Informe Médico Cardiovascular",
    description: "El costo del informe médico cardiovascular es S/. 150.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "costo curacion avanzada de heridas",
    aliases: ["curacion avanzada heridas", "curación avanzada de heridas", "curacion heridas", "precio curacion"],
    title: "Costo de Curación Avanzada de Heridas",
    description: "El costo de la curación avanzada de heridas es S/. 200 por sesión.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "costo cirugia con laser",
    aliases: ["cirugia con laser", "cirugía con láser", "precio cirugia laser", "cirugia laser"],
    title: "Costo de Cirugía con Láser",
    description: "El costo de la cirugía con láser es S/. 3,500.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "costo cirugia convencional de varices",
    aliases: ["cirugia convencional varices", "cirugía convencional de varices", "cirugia de varices", "precio cirugia varices"],
    title: "Costo de Cirugía Convencional de Várices",
    description: "El costo de la cirugía convencional de várices es S/. 3,000.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "cita reservada dr carlos quispe",
    aliases: ["cita reservada dr carlos", "indicaciones dr carlos", "cita dr carlos quispe", "dr carlos quispe"],
    title: "Indicaciones para cita con Dr. Carlos Quispe Vizcarra",
    description: `Su cita con el Dr. Carlos Quispe Vizcarra ha sido reservada.\nUbicación: ${LOCATION}.\nMapa: ${LOCATION_MAP}\nPor favor llegar 10 minutos antes de su hora programada.`,
    mediaType: "image",
    mediaUrl: IMG_CARLOS,
  },
  {
    key: "cita reservada dra cindy vasquez",
    aliases: ["cita reservada dra cindy vazquez", "indicaciones dra cindy", "cita dra cindy vasquez", "dra cindy vasquez"],
    title: "Indicaciones para cita con Dra. Cindy Vásquez Marzano",
    description: `Su cita con la Dra. Cindy Vásquez Marzano ha sido reservada.\nUbicación: ${LOCATION}.\nMapa: ${LOCATION_MAP}\nPor favor llegar 10 minutos antes de su hora programada.`,
    mediaType: "image",
    mediaUrl: IMG_CINDY,
  },
];

// NO destructivo: si el KnowledgeItem ya existe (por key), NO se sobreescriben
// sus datos (description, mediaUrl, aliases, etc.). Respeta ediciones hechas
// desde el panel. Si el item no existe, se crea con los valores del seed.
async function seedKnowledge() {
  let created = 0;
  let preserved = 0;
  for (const k of KNOWLEDGE) {
    const existing = await prisma.knowledgeItem.findUnique({ where: { key: k.key } });
    if (existing) {
      preserved++;
      continue;
    }
    await prisma.knowledgeItem.create({
      data: {
        key: k.key,
        aliases: k.aliases,
        title: k.title,
        description: k.description,
        mediaType: k.mediaType,
        mediaUrl: k.mediaUrl,
        isActive: true,
      },
    });
    created++;
  }
  console.log(`✓ KnowledgeItems: ${created} creados, ${preserved} preservados (total seed: ${KNOWLEDGE.length})`);
}

async function main() {
  console.log("🌱 Iniciando seed de Vascuvital Platform...");
  await seedAdmin();
  await seedDoctors();
  await seedHolidays();
  await seedKnowledge();
  console.log("✅ Seed completado.");
}

main()
  .catch((e) => {
    console.error("❌ Error en seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
