import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { fallbackFace } from "@/lib/ai/moods";

describe("cara del Rajao según cómo quedó cada uno", () => {
  it("sin reseña: dormido", () => expect(fallbackFace(null, undefined)).toBe("dormido"));
  it("alguien tranquilo que de pronto pone 9.5 queda enamorado; alguien expresivo, eufórico", () => {
    expect(fallbackFace(9.5, { mean: 7, sd: 0.6, n: 10 })).toBe("enamorado");
    expect(fallbackFace(10, { mean: 6.5, sd: 2, n: 10 })).toBe("euforico");
  });
  it("una nota como siempre se ve tranquila o escéptica", () => {
    expect(fallbackFace(7.5, { mean: 7.5, sd: 1, n: 8 })).toBe("tranquilo");
    expect(fallbackFace(6, { mean: 6, sd: 1, n: 8 })).toBe("esceptico");
  });
  it("muy por debajo de su promedio: decepcionado o indignado", () => {
    expect(fallbackFace(5, { mean: 7, sd: 1, n: 8 })).toBe("decepcionado");
    expect(fallbackFace(3, { mean: 7.5, sd: 1, n: 8 })).toBe("indignado");
  });
});
