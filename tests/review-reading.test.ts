import { describe, expect, it } from "vitest";
import { verifiedQuote, verifyPortraits, verifyShared, verifyContrasts, type OriginalReview } from "@/lib/ai/reviewReadingCore";
const originals: OriginalReview[] = [
  { userId: "a", name: "A", color: "#111111", rating: 8.5, body: "La batería suena increíble, pero las voces están lejos de la mezcla." },
  { userId: "b", name: "B", color: "#222222", rating: 7, body: "La batería es lo más interesante; la segunda mitad pierde ritmo." },
  { userId: "c", name: "C", color: "#333333", rating: 9, body: "Me gustan las guitarras y el cierre del álbum." },
];
describe("Entre líneas: citas y atribuciones seguras", () => {
  it("acepta únicamente extractos idénticos al original", () => {
    expect(verifiedQuote("La batería suena increíble", originals[0])).toBe("La batería suena increíble");
    expect(verifiedQuote("La batería suena increible", originals[0])).toBeNull();
    expect(verifiedQuote("algo", originals[0])).toBeNull();
  });
  it("las puntuaciones, nombres e IDs provienen de la base, nunca del modelo", () => {
    const data = verifyPortraits([{ id: "a", name: "Mentira", rating: 1, idea: "La batería", cita: "La batería suena increíble" }, { id: "fantasma", idea: "Inventado" }], originals);
    expect(data).toHaveLength(3);
    expect(data[0]).toMatchObject({ name: "A", rating: 8.5, userId: "a", quote: "La batería suena increíble" });
    expect(data[2].quote).toBeNull();
  });
  it("descarta coincidencias con autores insuficientes, desconocidos o citas inventadas", () => {
    const result = verifyShared([
      { tema: "Coincidieron en la batería", evidencias: [{ id: "a", cita: "La batería suena increíble" }, { id: "b", cita: "La batería es lo más interesante" }] },
      { tema: "El álbum es malo", evidencias: [{ id: "a", cita: "El álbum es malo" }, { id: "b", cita: "La batería es lo más interesante" }] },
      { tema: "Algo", evidencias: [{ id: "a", cita: "La batería suena increíble" }, { id: "a", cita: "La batería suena increíble" }] },
      { tema: "Otro", evidencias: [{ id: "z", cita: "La batería es lo más interesante" }, { id: "a", cita: "La batería suena increíble" }] },
    ], originals);
    expect(result).toHaveLength(1);
    expect(result[0].evidence.map((e) => e.userId)).toEqual(["a", "b"]);
  });
  it("los desacuerdos no pueden señalar a un usuario inexistente ni a una sola persona", () => {
    expect(verifyContrasts([{ pregunta: "¿Y las voces?", evidencias: [{ id: "a", cita: "las voces están lejos de la mezcla" }, { id: "b", cita: "la segunda mitad pierde ritmo" }] }, { pregunta: "¿Quién?", evidencias: [{ id: "a", cita: "La batería suena increíble" }, { id: "z", cita: "La batería suena increíble" }] }], originals)).toHaveLength(1);
  });
});
