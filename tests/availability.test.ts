// tests/availability.test.ts
// Tests unitarios del motor de disponibilidad (Vitest).
// Cobertura: martes sin atención, feriado 2026-12-25, miércoles con slots
// parcialmente ocupados, viernes con ambos doctores, cambio de mes, y
// omisión de horarios pasados cuando la fecha es "hoy".

import { describe, it, expect } from "vitest";
import { DateTime } from "luxon";
import {
  getAvailability,
  type ScheduleEntry,
  type ExceptionEntry,
  type BookedSlot,
  type AvailabilityResult,
} from "@/services/availabilityService";

const LIMA_TZ = "America/Lima";

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Construye un Date (UTC) a partir de "YYYY-MM-DD" + "HH:mm" en Lima. */
function bookedAt(doctorId: string, dateStr: string, timeStr: string): BookedSlot {
  const dt = DateTime.fromISO(`${dateStr}T${timeStr}:00`, { zone: LIMA_TZ });
  return { doctorId, startAt: dt.toUTC().toJSDate() };
}

/** Inyecta "ahora" determinista a partir de "YYYY-MM-DD" + "HH:mm" en Lima. */
function nowAt(dateStr: string, timeStr: string): Date {
  return DateTime.fromISO(`${dateStr}T${timeStr}:00`, { zone: LIMA_TZ })
    .toUTC()
    .toJSDate();
}

// ── Fixtures (espejo exacto de SPEC.md §3) ─────────────────────────────────────

const DOCTORS = [
  { id: "dr-carlos", name: "Dr. Carlos Quispe Vizcarra", isActive: true },
  { id: "dra-cindy", name: "Dra. Cindy Vásquez Marzano", isActive: true },
];

const SCHEDULES: ScheduleEntry[] = [
  // Dr. Carlos Quispe
  { doctorId: "dr-carlos", dayOfWeek: 1, startTime: "18:00", endTime: "20:00", shiftLabel: "Noche", slotDurationMin: 20, isActive: true },
  { doctorId: "dr-carlos", dayOfWeek: 3, startTime: "08:00", endTime: "12:00", shiftLabel: "Manana", slotDurationMin: 20, isActive: true },
  { doctorId: "dr-carlos", dayOfWeek: 3, startTime: "19:00", endTime: "21:00", shiftLabel: "Noche", slotDurationMin: 20, isActive: true },
  { doctorId: "dr-carlos", dayOfWeek: 5, startTime: "08:00", endTime: "12:00", shiftLabel: "Manana", slotDurationMin: 20, isActive: true },
  { doctorId: "dr-carlos", dayOfWeek: 6, startTime: "19:00", endTime: "21:00", shiftLabel: "Noche", slotDurationMin: 20, isActive: true },
  // Dra. Cindy Vásquez
  { doctorId: "dra-cindy", dayOfWeek: 5, startTime: "16:00", endTime: "19:00", shiftLabel: "Tarde", slotDurationMin: 20, isActive: true },
];

const HOLIDAYS_2026: ExceptionEntry[] = [
  { date: "2026-06-29", doctorId: null, type: "HOLIDAY", startTime: null, endTime: null, reason: "San Pedro y San Pablo" },
  { date: "2026-07-23", doctorId: null, type: "HOLIDAY", startTime: null, endTime: null, reason: "Día de la Fuerza Aérea" },
  { date: "2026-07-28", doctorId: null, type: "HOLIDAY", startTime: null, endTime: null, reason: "Fiestas Patrias - Día 1" },
  { date: "2026-07-29", doctorId: null, type: "HOLIDAY", startTime: null, endTime: null, reason: "Fiestas Patrias - Día 2" },
  { date: "2026-08-30", doctorId: null, type: "HOLIDAY", startTime: null, endTime: null, reason: "Santa Rosa de Lima" },
  { date: "2026-10-08", doctorId: null, type: "HOLIDAY", startTime: null, endTime: null, reason: "Día de la Marina" },
  { date: "2026-11-01", doctorId: null, type: "HOLIDAY", startTime: null, endTime: null, reason: "Día de Todos los Santos" },
  { date: "2026-12-08", doctorId: null, type: "HOLIDAY", startTime: null, endTime: null, reason: "Inmaculada Concepción" },
  { date: "2026-12-25", doctorId: null, type: "HOLIDAY", startTime: null, endTime: null, reason: "Navidad" },
];

// "Ahora" fijo a principios de diciembre 2026 para que ninguna fecha de
// los tests principales sea "hoy" (evita filtrado de slots pasados).
const NOW_DEFAULT = nowAt("2026-12-01", "08:00");

function build(input: {
  date: string;
  now?: Date;
  booked?: BookedSlot[];
  exceptions?: ExceptionEntry[];
}): AvailabilityResult {
  return getAvailability({
    date: input.date,
    schedules: SCHEDULES,
    exceptions: input.exceptions ?? HOLIDAYS_2026,
    booked: input.booked ?? [],
    doctors: DOCTORS,
    now: input.now ?? NOW_DEFAULT,
  });
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("availabilityService — motor de disponibilidad", () => {
  // ── 1. Martes sin atención ──────────────────────────────────────────────────
  describe("Martes (día sin atención programada)", () => {
    it("2026-12-15 (Martes) → NO_ATTENTION con next_available_dates", () => {
      const r = build({ date: "2026-12-15" });

      expect(r.date).toBe("2026-12-15");
      expect(r.day_of_week).toBe("Martes");
      expect(r.status).toBe("NO_ATTENTION");
      expect(r.reason).toBe("No hay atención programada para este día");
      expect(r.shifts).toHaveLength(0);
      // Próximos 3 días con cupo: Mié, Vie, Sáb
      expect(r.next_available_dates).toEqual([
        "2026-12-16",
        "2026-12-18",
        "2026-12-19",
      ]);
    });
  });

  // ── 2. Feriado 2026-12-25 ───────────────────────────────────────────────────
  describe("Feriado 2026-12-25 (Navidad)", () => {
    it("bloquea toda la atención aunque sea viernes con horario regular", () => {
      const r = build({ date: "2026-12-25" });

      expect(r.date).toBe("2026-12-25");
      expect(r.day_of_week).toBe("Viernes");
      expect(r.status).toBe("HOLIDAY");
      expect(r.reason).toBe("Navidad");
      expect(r.shifts).toHaveLength(0);
      // Sábado, Lunes, Miércoles siguientes con cupo
      expect(r.next_available_dates).toEqual([
        "2026-12-26",
        "2026-12-28",
        "2026-12-30",
      ]);
    });

    it("todos los feriados 2026 devuelven status HOLIDAY", () => {
      for (const h of HOLIDAYS_2026) {
        const r = build({ date: h.date });
        expect(r.status, `feriado ${h.date}`).toBe("HOLIDAY");
        expect(r.shifts, `feriado ${h.date}`).toHaveLength(0);
      }
    });
  });

  // ── 3. Miércoles con slots parcialmente ocupados ────────────────────────────
  describe("Miércoles 2026-12-16 (Dr. Carlos mañana + noche)", () => {
    const fullMorning = [
      "08:00", "08:20", "08:40", "09:00", "09:20", "09:40",
      "10:00", "10:20", "10:40", "11:00", "11:20", "11:40",
    ];
    const fullNight = ["19:00", "19:20", "19:40", "20:00", "20:20", "20:40"];

    it("sin citas → todos los slots libres (12 mañana + 6 noche)", () => {
      const r = build({ date: "2026-12-16" });

      expect(r.day_of_week).toBe("Miércoles");
      expect(r.status).toBe("AVAILABLE");
      expect(r.reason).toBeNull();
      expect(r.shifts).toHaveLength(2);

      const manana = r.shifts[0];
      expect(manana.doctor_id).toBe("dr-carlos");
      expect(manana.doctor_name).toBe("Dr. Carlos Quispe Vizcarra");
      expect(manana.shift_label).toBe("Mañana");
      expect(manana.slots).toEqual(fullMorning);

      const noche = r.shifts[1];
      expect(noche.shift_label).toBe("Noche");
      expect(noche.slots).toEqual(fullNight);
    });

    it("con 08:00 y 08:20 ocupados → 10 slots libres en la mañana", () => {
      const r = build({
        date: "2026-12-16",
        booked: [
          bookedAt("dr-carlos", "2026-12-16", "08:00"),
          bookedAt("dr-carlos", "2026-12-16", "08:20"),
        ],
      });

      expect(r.status).toBe("AVAILABLE");
      expect(r.shifts).toHaveLength(2);

      const manana = r.shifts[0];
      expect(manana.slots).toEqual([
        "08:40", "09:00", "09:20", "09:40", "10:00",
        "10:20", "10:40", "11:00", "11:20", "11:40",
      ]);
      // La noche sigue intacta
      expect(r.shifts[1].slots).toEqual(fullNight);
      expect(r.next_available_dates).toEqual([]);
    });

    it("slots ocupados no se cuentan como libres aunque el resto sí", () => {
      // Ocupa el primer y último slot de la mañana.
      const r = build({
        date: "2026-12-16",
        booked: [
          bookedAt("dr-carlos", "2026-12-16", "08:00"),
          bookedAt("dr-carlos", "2026-12-16", "11:40"),
        ],
      });
      const manana = r.shifts[0];
      expect(manana.slots[0]).toBe("08:20");
      expect(manana.slots[manana.slots.length - 1]).toBe("11:20");
      expect(manana.slots).toHaveLength(10);
    });

    it("cita cancelada NO bloquea el slot", () => {
      // El servicio solo recibe citas CONFIRMED desde el mapeo; una cita
      // CANCELLED simplemente no se incluye en `booked`. Simulamos eso.
      const r = build({
        date: "2026-12-16",
        booked: [], // nada confirmado
      });
      expect(r.shifts[0].slots).toHaveLength(12);
    });
  });

  // ── 4. Viernes con ambos doctores ───────────────────────────────────────────
  describe("Viernes 2026-12-18 (Dr. Carlos mañana + Dra. Cindy tarde)", () => {
    it("devuelve ambos turnos ordenados por hora de inicio", () => {
      const r = build({ date: "2026-12-18" });

      expect(r.day_of_week).toBe("Viernes");
      expect(r.status).toBe("AVAILABLE");
      expect(r.shifts).toHaveLength(2);

      // Turno 1: Dr. Carlos — Mañana 08:00-12:00
      const manana = r.shifts[0];
      expect(manana.doctor_id).toBe("dr-carlos");
      expect(manana.doctor_name).toBe("Dr. Carlos Quispe Vizcarra");
      expect(manana.shift_label).toBe("Mañana");
      expect(manana.slots[0]).toBe("08:00");
      expect(manana.slots).toHaveLength(12);

      // Turno 2: Dra. Cindy — Tarde 16:00-19:00
      const tarde = r.shifts[1];
      expect(tarde.doctor_id).toBe("dra-cindy");
      expect(tarde.doctor_name).toBe("Dra. Cindy Vásquez Marzano");
      expect(tarde.shift_label).toBe("Tarde");
      expect(tarde.slots[0]).toBe("16:00");
      expect(tarde.slots).toHaveLength(9); // 16:00..18:40
      expect(tarde.slots[tarde.slots.length - 1]).toBe("18:40");
    });

    it("slots de Cindy (Tarde) son independientes de Carlos (Mañana)", () => {
      const r = build({
        date: "2026-12-18",
        booked: [
          bookedAt("dra-cindy", "2026-12-18", "16:00"),
          bookedAt("dra-cindy", "2026-12-18", "16:20"),
        ],
      });
      expect(r.shifts[0].slots).toHaveLength(12); // Carlos intacto
      expect(r.shifts[1].slots[0]).toBe("16:40");
      expect(r.shifts[1].slots).toHaveLength(7); // 9 - 2 ocupados
    });
  });

  // ── 5. Cambio de mes ────────────────────────────────────────────────────────
  describe("Cambio de mes (dic 2026 → ene 2027)", () => {
    it("2026-12-31 (Jueves, sin atención) → next_available_dates cruza a enero", () => {
      const r = build({ date: "2026-12-31" });

      expect(r.day_of_week).toBe("Jueves");
      expect(r.status).toBe("NO_ATTENTION");
      expect(r.shifts).toHaveLength(0);
      // Cruza el mes: Vie 01-01, Sáb 01-02, Lun 01-04
      expect(r.next_available_dates).toEqual([
        "2027-01-01",
        "2027-01-02",
        "2027-01-04",
      ]);
    });

    it("2027-01-01 (Viernes) → atención normal en el nuevo mes", () => {
      const r = build({ date: "2027-01-01" });
      expect(r.day_of_week).toBe("Viernes");
      expect(r.status).toBe("AVAILABLE");
      expect(r.shifts).toHaveLength(2); // Carlos mañana + Cindy tarde
    });
  });

  // ── 6. Omisión de horarios pasados (fecha = hoy) ────────────────────────────
  describe("Slots pasados cuando la fecha es hoy", () => {
    it("omite los slots que ya empezaron respecto al 'ahora' inyectado", () => {
      // Hoy = 2026-12-16 (Miércoles), ahora = 09:30 Lima.
      const r = build({
        date: "2026-12-16",
        now: nowAt("2026-12-16", "09:30"),
      });

      expect(r.status).toBe("AVAILABLE");
      const manana = r.shifts[0];
      // 08:00, 08:20, 08:40, 09:00, 09:20 ya pasaron (inicio ≤ 09:30) → 5 omitidos.
      expect(manana.slots[0]).toBe("09:40");
      expect(manana.slots).toHaveLength(7); // 09:40, 10:00, 10:20, 10:40, 11:00, 11:20, 11:40
      // La noche (19:00+) no se ve afectada
      expect(r.shifts[1].slots).toHaveLength(6);
    });

    it("si ya pasaron todos los slots de un turno, ese turno desaparece", () => {
      // Hoy = 2026-12-16, ahora = 12:30 (la mañana ya terminó).
      const r = build({
        date: "2026-12-16",
        now: nowAt("2026-12-16", "12:30"),
      });
      expect(r.shifts).toHaveLength(1); // solo la noche
      expect(r.shifts[0].shift_label).toBe("Noche");
    });

    it("una fecha futura nunca filtra por 'pasado'", () => {
      // Consultamos 2026-12-16 pero 'ahora' es 2026-12-10 → no es hoy.
      const r = build({
        date: "2026-12-16",
        now: nowAt("2026-12-10", "23:00"),
      });
      expect(r.shifts[0].slots).toHaveLength(12); // mañana completa
      expect(r.shifts[1].slots).toHaveLength(6); // noche completa
    });
  });

  // ── 7. Excepciones por doctor (DAY_OFF / CUSTOM_SHIFT) ──────────────────────
  describe("Excepciones por doctor", () => {
    it("DAY_OFF de un doctor elimina sus slots pero no los del otro", () => {
      // Viernes 2026-12-18: Dr. Carlos se toma el día libre.
      const r = build({
        date: "2026-12-18",
        exceptions: [
          ...HOLIDAYS_2026,
          {
            date: "2026-12-18",
            doctorId: "dr-carlos",
            type: "DAY_OFF",
            startTime: null,
            endTime: null,
            reason: "Vacaciones",
          },
        ],
      });
      expect(r.status).toBe("AVAILABLE");
      expect(r.shifts).toHaveLength(1);
      expect(r.shifts[0].doctor_id).toBe("dra-cindy");
    });

    it("CUSTOM_SHIFT reemplaza todos los turnos recurrentes del doctor ese día", () => {
      // Miércoles 2026-12-16: Dr. Carlos solo atiende 10:00-11:00 (turno especial).
      // El horario recurrente (mañana 08-12 y noche 19-21) se reemplaza por el
      // turno especial; la noche NO aparece salvo que se defina otro CUSTOM_SHIFT.
      const r = build({
        date: "2026-12-16",
        exceptions: [
          ...HOLIDAYS_2026,
          {
            date: "2026-12-16",
            doctorId: "dr-carlos",
            type: "CUSTOM_SHIFT",
            startTime: "10:00",
            endTime: "11:00",
            reason: "Turno reducido",
          },
        ],
      });
      // 10:00-11:00 → 10:00, 10:20, 10:40 (3 slots), etiqueta inferida "Mañana".
      expect(r.status).toBe("AVAILABLE");
      expect(r.shifts).toHaveLength(1);
      expect(r.shifts[0].shift_label).toBe("Mañana");
      expect(r.shifts[0].slots).toEqual(["10:00", "10:20", "10:40"]);
    });

    it("HOLIDAY a nivel de doctor elimina solo los slots de ese doctor", () => {
      // Viernes 2026-12-18: feriado aplicado únicamente al Dr. Carlos.
      const r = build({
        date: "2026-12-18",
        exceptions: [
          ...HOLIDAYS_2026,
          {
            date: "2026-12-18",
            doctorId: "dr-carlos",
            type: "HOLIDAY",
            startTime: null,
            endTime: null,
            reason: "Feriado del doctor",
          },
        ],
      });
      expect(r.status).toBe("AVAILABLE");
      expect(r.shifts).toHaveLength(1);
      expect(r.shifts[0].doctor_id).toBe("dra-cindy");
    });

    it("múltiples CUSTOM_SHIFTs del mismo doctor generan varios bloques", () => {
      // Miércoles: Dr. Carlos con turno especial mañana 10-11 y noche 19-20.
      const r = build({
        date: "2026-12-16",
        exceptions: [
          ...HOLIDAYS_2026,
          {
            date: "2026-12-16",
            doctorId: "dr-carlos",
            type: "CUSTOM_SHIFT",
            startTime: "10:00",
            endTime: "11:00",
            reason: "Turno reducido mañana",
          },
          {
            date: "2026-12-16",
            doctorId: "dr-carlos",
            type: "CUSTOM_SHIFT",
            startTime: "19:00",
            endTime: "20:00",
            reason: "Turno reducido noche",
          },
        ],
      });
      expect(r.shifts).toHaveLength(2);
      const labels = r.shifts.map((s) => s.shift_label);
      expect(labels).toContain("Mañana");
      expect(labels).toContain("Noche");
      expect(r.shifts.find((s) => s.shift_label === "Mañana")!.slots).toEqual([
        "10:00",
        "10:20",
        "10:40",
      ]);
      expect(r.shifts.find((s) => s.shift_label === "Noche")!.slots).toEqual([
        "19:00",
        "19:20",
        "19:40",
      ]);
    });
  });

  // ── 8. Duración de slot para doctores con turno especial ─────────────────────
  describe("Duración de slot configurable por doctor", () => {
    it("usa slotDurationMin del doctor cuando solo hay CUSTOM_SHIFT (sin horario recurrente)", () => {
      const r = getAvailability({
        date: "2026-12-17", // Jueves: sin horario recurrente para nadie
        schedules: [],
        exceptions: [
          ...HOLIDAYS_2026,
          {
            date: "2026-12-17",
            doctorId: "dra-cindy",
            type: "CUSTOM_SHIFT",
            startTime: "10:00",
            endTime: "11:00",
            reason: "Turno especial",
          },
        ],
        booked: [],
        doctors: [
          { id: "dr-carlos", name: "Dr. Carlos Quispe Vizcarra", isActive: true, slotDurationMin: 20 },
          { id: "dra-cindy", name: "Dra. Cindy Vásquez Marzano", isActive: true, slotDurationMin: 30 },
        ],
        now: NOW_DEFAULT,
      });

      expect(r.status).toBe("AVAILABLE");
      expect(r.shifts).toHaveLength(1);
      // 10:00 + 30 min → 10:00 y 10:30 (no tres slots de 20 min).
      expect(r.shifts[0].slots).toEqual(["10:00", "10:30"]);
    });
  });

  // ── 9. Doctor inactivo ─────────────────────────────────────────────────────
  describe("Doctor inactivo", () => {
    it("no aparecen slots de doctores con isActive=false", () => {
      const r = getAvailability({
        date: "2026-12-18",
        schedules: SCHEDULES,
        exceptions: HOLIDAYS_2026,
        booked: [],
        doctors: [
          { id: "dr-carlos", name: "Dr. Carlos Quispe Vizcarra", isActive: false },
          { id: "dra-cindy", name: "Dra. Cindy Vásquez Marzano", isActive: true },
        ],
        now: NOW_DEFAULT,
      });
      expect(r.shifts).toHaveLength(1);
      expect(r.shifts[0].doctor_id).toBe("dra-cindy");
    });
  });

  // ── 10. Día completamente lleno ─────────────────────────────────────────────
  describe("Día completamente lleno", () => {
    it("si todos los slots están ocupados → status FULL + next_available_dates", () => {
      // Sábado 2026-12-19: Dr. Carlos 19:00-21:00 (6 slots). Ocupa los 6.
      const booked: BookedSlot[] = [
        "19:00", "19:20", "19:40", "20:00", "20:20", "20:40",
      ].map((t) => bookedAt("dr-carlos", "2026-12-19", t));

      const r = build({ date: "2026-12-19", booked });

      expect(r.day_of_week).toBe("Sábado");
      expect(r.status).toBe("FULL");
      expect(r.reason).toBe("No hay cupos disponibles para este día");
      expect(r.shifts).toHaveLength(0);
      // Próximos: Lun 21, Mié 23, Vie 25... pero 25 es feriado → se salta.
      // 2026-12-21 Lun ✓, 2026-12-22 Mar ✗, 2026-12-23 Mié ✓, 2026-12-24 Jue ✗,
      // 2026-12-25 Vie ✗ (feriado), 2026-12-26 Sáb ✓
      expect(r.next_available_dates).toEqual([
        "2026-12-21",
        "2026-12-23",
        "2026-12-26",
      ]);
    });
  });
});
