import { describe, it, expect } from "vitest";
import { computeWrapped, type WPerson } from "../src/lib/domain/wrapped";

const P = (userId: string, name: string, rating: number, body: string, top: string[], quote: string | null = null): WPerson => ({ userId, name, color: "#3A5BFF", rating, body, top, quote });

describe("computeWrapped", () => {
  const ps = [
    P("j", "Jeremy", 6.5, "Lindo para dormir, mucho sueño y una voz suave.", ["Lazuli", "Myth"], "Lindo para dormir."),
    P("r", "Ronald", 7.5, "Myth sola vale el disco. La voz te envuelve, puro sueño.", ["Myth", "Wild"]),
    P("f", "Figue", 8, "Suena a película, un sueño de voz grave.", ["Myth", "Lazuli"]),
    P("z", "Franz", 9, "El mejor de Beach House. Sueño total.", ["Myth", "Wild", "Lazuli"], "El mejor de Beach House."),
  ];
  const w = computeWrapped(ps, { title: "Bloom", artist: "Beach House", tracks: ["Myth", "Wild", "Lazuli", "Other People", "The Hours", "Troublemaker", "New Year"], picker: { userId: "z", name: "Franz", color: "#3A5BFF" }, prev: { title: "Starbird", cover: null, mean: 7.1 }, month: null });
  it("elige el tema que más suma en los tops", () => { expect(w.tema?.title).toBe("Myth"); expect(w.tema?.inTops).toBe(4); expect(w.tema?.nobody).toBeTruthy(); });
  it("encuentra la palabra repetida en varias reseñas, sin palabras vacías", () => { expect(w.palabra?.word).toBe("sueño"); expect(w.palabra!.people).toBeGreaterThanOrEqual(2); });
  it("quién le atinó: los más cercanos a la media", () => { expect(w.atino?.names.sort()).toEqual(["Figue", "Ronald"]); });
  it("compara a quien lo trajo con los demás", () => { expect(w.trajo?.own).toBe(9); expect(w.trajo?.others).toBe(7.3); });
  it("el choque usa las frases reales", () => { expect(w.choque?.a.name).toBe("Franz"); expect(w.choque?.b.quote).toBe("Lindo para dormir."); expect(w.choque?.gap).toBe(2.5); });
  it("sin datos no inventa escenas", () => { expect(computeWrapped([], { title: "x", artist: "y", tracks: [], picker: null, prev: null, month: null })).toEqual({}); });
});
