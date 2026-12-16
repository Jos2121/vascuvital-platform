// tests/knowledge.test.ts
// Tests unitarios del buscador de la Knowledge Base (Vitest).
// Cubre normalización (tildes, minúsculas), tolerancia s/z, ecodoppler/eco doppler,
// scoring por clave exacta, alias y palabras, y casos negativos.

import { describe, it, expect } from "vitest";
import {
  searchKnowledge,
  type KnowledgeSearchItem,
} from "@/lib/knowledgeSearch";

const IMG_INFO = "https://imagenes.inspiramkt.agency/vascuvital0005.jpg";
const IMG_COSTS = "https://imagenes.inspiramkt.agency/vascuvital0003.jpg";
const IMG_CARLOS = "https://imagenes.inspiramkt.agency/vascuvital0001.jpg";
const IMG_CINDY = "https://imagenes.inspiramkt.agency/vascuvital0002.jpg";

// Fixture que espeja los KnowledgeItem semilla del SPEC §7.
const ITEMS: KnowledgeSearchItem[] = [
  {
    key: "info",
    aliases: ["informacion", "información", "ubicacion", "ubicación", "direccion", "horario"],
    title: "Información general del consultorio",
    description: "Vascuvital Cirugía Cardiovascular. Pueblo Libre.",
    mediaType: "image",
    mediaUrl: IMG_INFO,
  },
  {
    key: "costo escleroterapia",
    aliases: ["escleroterapia", "precio escleroterapia"],
    title: "Costo de Escleroterapia",
    description: "El costo de la escleroterapia es S/. 350 por sesión.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "costo eco doppler venoso de una extremidad",
    aliases: ["eco doppler venoso una extremidad", "ecodoppler venoso una extremidad"],
    title: "Costo de Eco Doppler Venoso de una Extremidad",
    description: "S/. 250.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "costo eco doppler venoso de ambas extremidades",
    aliases: ["eco doppler venoso ambas extremidades", "ecodoppler venoso ambas extremidades"],
    title: "Costo de Eco Doppler Venoso de Ambas Extremidades",
    description: "S/. 400.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "costo cirugia con laser",
    aliases: ["cirugia con laser", "cirugia laser"],
    title: "Costo de Cirugía con Láser",
    description: "S/. 3,500.",
    mediaType: "image",
    mediaUrl: IMG_COSTS,
  },
  {
    key: "cita reservada dr carlos quispe",
    aliases: ["cita reservada dr carlos", "indicaciones dr carlos"],
    title: "Indicaciones Dr. Carlos Quispe",
    description: "Indicaciones para cita con Dr. Carlos.",
    mediaType: "image",
    mediaUrl: IMG_CARLOS,
  },
  {
    key: "cita reservada dra cindy vasquez",
    aliases: ["cita reservada dra cindy vazquez", "indicaciones dra cindy"],
    title: "Indicaciones Dra. Cindy Vásquez",
    description: "Indicaciones para cita con Dra. Cindy.",
    mediaType: "image",
    mediaUrl: IMG_CINDY,
  },
];

function search(q: string) {
  return searchKnowledge(ITEMS, q);
}

describe("knowledgeSearch — búsqueda normalizada", () => {
  // ── Coincidencia por clave exacta ─────────────────────────────────────────
  describe("Clave exacta", () => {
    it("'info' → found key 'info' (score 100)", () => {
      const r = search("info");
      expect(r.found).toBe(true);
      if (r.found) {
        expect(r.key).toBe("info");
        expect(r.score).toBe(100);
        expect(r.media_url).toBe(IMG_INFO);
      }
    });

    it("'costo escleroterapia' → found exacto", () => {
      const r = search("costo escleroterapia");
      expect(r.found).toBe(true);
      if (r.found) expect(r.key).toBe("costo escleroterapia");
    });
  });

  // ── Alias exacto (con y sin tilde) ────────────────────────────────────────
  describe("Alias", () => {
    it("'informacion' → found 'info' por alias", () => {
      const r = search("informacion");
      expect(r.found).toBe(true);
      if (r.found) expect(r.key).toBe("info");
    });

    it("'información' (con tilde) → found 'info'", () => {
      const r = search("información");
      expect(r.found).toBe(true);
      if (r.found) expect(r.key).toBe("info");
    });

    it("'ubicacion' → found 'info'", () => {
      const r = search("ubicacion");
      expect(r.found).toBe(true);
      if (r.found) expect(r.key).toBe("info");
    });

    it("'indicaciones dra cindy' → found plantilla Dra. Cindy", () => {
      const r = search("indicaciones dra cindy");
      expect(r.found).toBe(true);
      if (r.found) expect(r.key).toBe("cita reservada dra cindy vasquez");
    });
  });

  // ── Tolerancia s/z (vasquez / vazquez) ───────────────────────────────────
  describe("Tolerancia s/z", () => {
    it("'cita reservada dra cindy vazquez' → found (alias con z)", () => {
      const r = search("cita reservada dra cindy vazquez");
      expect(r.found).toBe(true);
      if (r.found) expect(r.key).toBe("cita reservada dra cindy vasquez");
    });

    it("'vasquez' solo no colisiona con alias de Cindy si la consulta es completa", () => {
      // La consulta completa debe resolver la plantilla correcta.
      const r = search("cita reservada dra cindy vasquez");
      expect(r.found).toBe(true);
      if (r.found) {
        expect(r.media_url).toBe(IMG_CINDY);
      }
    });

    it("consulta de horarios con solo el nombre NO devuelve plantilla (anti falso positivo)", () => {
      // "días que atiende la dra cindy" no debe resolver a la plantilla de
      // indicaciones solo porque su título contiene el nombre de la doctora.
      const r = search("dias que atiende la dra cindy vasquez");
      expect(r.found).toBe(false);
    });
  });

  // ── Tolerancia ecodoppler / eco doppler ───────────────────────────────────
  describe("ecodoppler / eco doppler", () => {
    it("'ecodoppler venoso' → found eco doppler venoso (forma compacta)", () => {
      const r = search("ecodoppler venoso");
      expect(r.found).toBe(true);
      if (r.found) {
        // Debe ser uno de los venosos; desempate por clave más corta → una extremidad.
        expect(r.key).toBe("costo eco doppler venoso de una extremidad");
      }
    });

    it("'eco doppler venoso de ambas extremidades' → found clave exacta", () => {
      const r = search("costo eco doppler venoso de ambas extremidades");
      expect(r.found).toBe(true);
      if (r.found) expect(r.key).toBe("costo eco doppler venoso de ambas extremidades");
    });
  });

  // ── Coincidencia por subcadena / palabras ────────────────────────────────
  describe("Subcadena y palabras", () => {
    it("'escleroterapia' → found por subcadena", () => {
      const r = search("escleroterapia");
      expect(r.found).toBe(true);
      if (r.found) expect(r.key).toBe("costo escleroterapia");
    });

    it("'precio de escleroterapia' → found pese a palabra extra 'precio'", () => {
      const r = search("precio de escleroterapia");
      expect(r.found).toBe(true);
      if (r.found) expect(r.key).toBe("costo escleroterapia");
    });

    it("'cirugia laser' → found por alias", () => {
      const r = search("cirugia laser");
      expect(r.found).toBe(true);
      if (r.found) expect(r.key).toBe("costo cirugia con laser");
    });
  });

  // ── Casos negativos ───────────────────────────────────────────────────────
  describe("Sin coincidencia", () => {
    it("consulta sin relación → found false", () => {
      const r = search("xyzqwerty inexistente");
      expect(r.found).toBe(false);
      if (!r.found) expect(r.message).toBeTruthy();
    });

    it("consulta vacía → found false", () => {
      const r = search("");
      expect(r.found).toBe(false);
    });

    it("solo espacios → found false", () => {
      const r = search("   ");
      expect(r.found).toBe(false);
    });
  });

  // ── Respeta la forma del contrato SPEC ───────────────────────────────────
  describe("Forma del resultado", () => {
    it("un resultado encontrado expone key, description, media_type, media_url", () => {
      const r = search("info");
      expect(r.found).toBe(true);
      if (r.found) {
        expect(r).toHaveProperty("key");
        expect(r).toHaveProperty("description");
        expect(r).toHaveProperty("media_type");
        expect(r).toHaveProperty("media_url");
      }
    });
  });
});
