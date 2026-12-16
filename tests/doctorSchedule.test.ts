// tests/doctorSchedule.test.ts
// Tests unitarios del servicio de turnos semanales por doctor (Vitest).
// Cubre: formato de turnos, orden por día, días laborables, búsqueda por
// nombre (tolerante a tildes y vasquez/vazquez), doctores inactivos y
// resumen textual para el agente.

import { describe, it, expect } from "vitest";
import {
  buildDoctorScheduleResponse,
  matchDoctorsByName,
  toPublicDoctor,
  type DoctorWithShifts,
} from "@/services/doctorScheduleService";

const CARLOS: DoctorWithShifts = {
  id: "dr-carlos",
  name: "Dr. Carlos Quispe Vizcarra",
  slug: "dr-carlos-quispe",
  specialty: "Cirugía Cardiovascular",
  cmp: "40023",
  rne: "23606",
  slotDurationMin: 20,
  isActive: true,
  schedules: [
    { doctorId: "dr-carlos", dayOfWeek: 6, startTime: "19:00", endTime: "21:00", shiftLabel: "Noche", isActive: true },
    { doctorId: "dr-carlos", dayOfWeek: 1, startTime: "18:00", endTime: "20:00", shiftLabel: "Noche", isActive: true },
    { doctorId: "dr-carlos", dayOfWeek: 3, startTime: "19:00", endTime: "21:00", shiftLabel: "Noche", isActive: true },
    { doctorId: "dr-carlos", dayOfWeek: 3, startTime: "08:00", endTime: "12:00", shiftLabel: "Manana", isActive: true },
    { doctorId: "dr-carlos", dayOfWeek: 5, startTime: "08:00", endTime: "12:00", shiftLabel: "Manana", isActive: true },
  ],
};

const CINDY: DoctorWithShifts = {
  id: "dra-cindy",
  name: "Dra. Cindy Vásquez Marzano",
  slug: "dra-cindy-vasquez",
  specialty: "Cirugía Cardiovascular",
  cmp: "56891",
  rne: "25782",
  slotDurationMin: 20,
  isActive: true,
  schedules: [
    { doctorId: "dra-cindy", dayOfWeek: 5, startTime: "16:00", endTime: "19:00", shiftLabel: "Tarde", isActive: true },
  ],
};

const DOCTORS = [CARLOS, CINDY];

describe("doctorScheduleService — turnos semanales por doctor", () => {
  describe("toPublicDoctor", () => {
    it("ordena los turnos por día (lunes primero, domingo al final) y hora", () => {
      const pub = toPublicDoctor(CARLOS);

      expect(pub.shifts.map((s) => `${s.day_name} ${s.start_time}`)).toEqual([
        "Lunes 18:00",
        "Miércoles 08:00",
        "Miércoles 19:00",
        "Viernes 08:00",
        "Sábado 19:00",
      ]);
    });

    it("traduce las etiquetas de turno al español", () => {
      const pub = toPublicDoctor(CARLOS);
      expect(pub.shifts.map((s) => s.shift_label)).toEqual([
        "Noche",
        "Mañana",
        "Noche",
        "Mañana",
        "Noche",
      ]);
    });

    it("calcula working_days sin repetir el día", () => {
      const pub = toPublicDoctor(CARLOS);
      expect(pub.working_days).toEqual(["Lunes", "Miércoles", "Viernes", "Sábado"]);
    });

    it("ignora turnos inactivos", () => {
      const withInactive: DoctorWithShifts = {
        ...CINDY,
        schedules: [
          ...CINDY.schedules,
          { doctorId: "dra-cindy", dayOfWeek: 2, startTime: "09:00", endTime: "10:00", shiftLabel: "Manana", isActive: false },
        ],
      };
      const pub = toPublicDoctor(withInactive);
      expect(pub.working_days).toEqual(["Viernes"]);
      expect(pub.shifts).toHaveLength(1);
    });
  });

  describe("matchDoctorsByName", () => {
    it("encuentra por nombre parcial sin tildes", () => {
      const r = matchDoctorsByName(DOCTORS, "dra cindy vasquez");
      expect(r).toHaveLength(1);
      expect(r[0].id).toBe("dra-cindy");
    });

    it("tolera la variante vasquez / vazquez", () => {
      const r = matchDoctorsByName(DOCTORS, "dra cindy vazquez");
      expect(r).toHaveLength(1);
      expect(r[0].id).toBe("dra-cindy");
    });

    it("tolera búsqueda solo con apellido o solo con nombre", () => {
      expect(matchDoctorsByName(DOCTORS, "cindy")[0].id).toBe("dra-cindy");
      expect(matchDoctorsByName(DOCTORS, "quispe")[0].id).toBe("dr-carlos");
      expect(matchDoctorsByName(DOCTORS, "carlos vizcarra")[0].id).toBe("dr-carlos");
    });

    it("ignora el prefijo Dr./Dra.", () => {
      expect(matchDoctorsByName(DOCTORS, "Dra. Vásquez")).toHaveLength(1);
      expect(matchDoctorsByName(DOCTORS, "dr carlos")).toHaveLength(1);
    });

    it("sin consulta devuelve todos", () => {
      expect(matchDoctorsByName(DOCTORS, "   ")).toHaveLength(2);
    });
  });

  describe("buildDoctorScheduleResponse", () => {
    it("consulta de la Dra. Cindy → turnos y resumen correctos", () => {
      const r = buildDoctorScheduleResponse(DOCTORS, { doctor: "Dra. Cindy Vásquez" });

      expect(r.found).toBe(true);
      expect(r.doctors).toHaveLength(1);
      expect(r.doctors[0].doctor_name).toBe("Dra. Cindy Vásquez Marzano");
      expect(r.doctors[0].working_days).toEqual(["Viernes"]);
      expect(r.doctors[0].shifts).toEqual([
        { day_of_week: 5, day_name: "Viernes", start_time: "16:00", end_time: "19:00", shift_label: "Tarde" },
      ]);
      expect(r.summary).toEqual([
        "Dra. Cindy Vásquez Marzano: Viernes 16:00-19:00 (Tarde).",
      ]);
    });

    it("doctor inexistente → found false con lista de doctores disponibles", () => {
      const r = buildDoctorScheduleResponse(DOCTORS, { doctor: "Dr. Pérez" });

      expect(r.found).toBe(false);
      expect(r.message).toContain("Dr. Pérez");
      expect(r.doctors).toHaveLength(0);
      expect(r.available_doctors.map((d) => d.doctor_name)).toEqual([
        "Dr. Carlos Quispe Vizcarra",
        "Dra. Cindy Vásquez Marzano",
      ]);
    });

    it("sin filtro devuelve todos los doctores ordenados por nombre", () => {
      const r = buildDoctorScheduleResponse(DOCTORS);
      expect(r.found).toBe(true);
      expect(r.doctors.map((d) => d.doctor_name)).toEqual([
        "Dr. Carlos Quispe Vizcarra",
        "Dra. Cindy Vásquez Marzano",
      ]);
    });

    it("excluye doctores inactivos", () => {
      const inactive = { ...CINDY, isActive: false };
      const r = buildDoctorScheduleResponse([CARLOS, inactive], { doctor: "cindy" });
      expect(r.found).toBe(false);
      expect(r.available_doctors.map((d) => d.doctor_name)).toEqual([
        "Dr. Carlos Quispe Vizcarra",
      ]);
    });

    it("usa la duración de slot configurada del doctor", () => {
      const r = buildDoctorScheduleResponse(DOCTORS, { doctor: "cindy" });
      expect(r.doctors[0].slot_duration_min).toBe(20);
    });
  });
});
