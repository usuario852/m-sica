import { describe, expect, it } from "vitest";
import { classifyYtmUrl } from "@/lib/ytm";
import { contrast, deriveTheme, hexToRgb } from "@/lib/color";
import { boundaryAtLeast, defaultTarget, firstTarget, nextRevealLima, nextSaturday22Lima, validCalendar } from "@/lib/time";

describe("YouTube Music", () => {
  it("distingue álbum, playlist, canción y enlaces inválidos", () => {
    expect(classifyYtmUrl("https://music.youtube.com/playlist?list=OLAK5uy_abc").kind).toBe("album");
    expect(classifyYtmUrl("https://music.youtube.com/browse/MPREb_abc123").kind).toBe("album");
    expect(classifyYtmUrl("https://music.youtube.com/playlist?list=PLxyz").confident).toBe(false);
    expect(classifyYtmUrl("https://music.youtube.com/watch?v=abc").kind).toBe("song");
    expect(classifyYtmUrl("http://music.youtube.com/playlist?list=OLAK5uy_a").kind).toBe("invalid");
    expect(classifyYtmUrl("https://malo.example.com/playlist?list=OLAK5uy_a").kind).toBe("invalid");
    expect(classifyYtmUrl("javascript:alert(1)").kind).toBe("invalid");
  });
});

describe("tema derivado de la portada", () => {
  const palettes = [["#ff0000", "#00ff00"], ["#ffffff"], ["#000000"], ["#ffd400", "#3b0764"], ["#1b3a5c"]];
  for (const mode of ["light", "dark"] as const)
    for (const p of palettes)
      it(`contraste AA para ${p.join("/")} en ${mode}`, () => {
        const t = deriveTheme(p, mode)!;
        expect(contrast(hexToRgb(t.fg), hexToRgb(t.bg))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(hexToRgb(t.muted), hexToRgb(t.bg))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(hexToRgb(t.onAccent), hexToRgb(t.accent))).toBeGreaterThanOrEqual(4.5);
      });
  it("sin paleta devuelve null (fallback a tokens base)", () => {
    expect(deriveTheme(null, "dark")).toBeNull();
    expect(deriveTheme(["no-es-color"], "dark")).toBeNull();
  });
});

describe("fechas del ciclo (America/Lima)", () => {
  it("sábado 22:00 Lima = domingo 03:00 UTC", () => {
    const t = nextSaturday22Lima(new Date("2026-10-16T19:20:00Z")); // viernes 14:20 Lima
    expect(t.toISOString()).toBe("2026-10-18T03:00:00.000Z");
  });
  it("si ya pasó el sábado 22:00, salta a la semana siguiente", () => {
    expect(nextSaturday22Lima(new Date("2026-10-18T04:00:00Z")).toISOString()).toBe("2026-10-25T03:00:00.000Z");
  });
  it("el primer objetivo deja al menos 3 días de margen", () => {
    const now = new Date("2026-10-16T19:20:00Z");
    expect(firstTarget(now).getTime() - now.getTime()).toBeGreaterThanOrEqual(3 * 86_400_000);
  });
  it("calendario del club: domingo 22:00 Lima por defecto, con al menos 3 días para escuchar", () => {
    // jueves 2026-10-15 10:00 Lima → +3 días = domingo 18 10:00 → ese mismo domingo a las 22:00 Lima (lunes 03:00 UTC)
    expect(defaultTarget(new Date("2026-10-15T15:00:00Z")).toISOString()).toBe("2026-10-19T03:00:00.000Z");
    // viernes 2026-10-16 → +3 días = lunes → el domingo siguiente (25), no el 18
    expect(defaultTarget(new Date("2026-10-16T19:20:00Z")).toISOString()).toBe("2026-10-26T03:00:00.000Z");
    const now = new Date("2026-10-16T19:20:00Z");
    expect(firstTarget(now).toISOString()).toBe(defaultTarget(now).toISOString());
  });
  it("calendario del club: cualquier día y hora, en hora de Lima", () => {
    // miércoles 19:30 Lima = jueves 00:30 UTC
    expect(nextRevealLima(new Date("2026-10-16T19:20:00Z"), { dow: 3, time: "19:30" }).toISOString()).toBe("2026-10-22T00:30:00.000Z");
    // si la hora de hoy ya pasó, salta una semana
    expect(nextRevealLima(new Date("2026-10-19T03:00:00Z"), { dow: 0, time: "22:00" }).toISOString()).toBe("2026-10-26T03:00:00.000Z");
    expect(nextSaturday22Lima(new Date("2026-10-16T19:20:00Z")).toISOString()).toBe(nextRevealLima(new Date("2026-10-16T19:20:00Z"), { dow: 6, time: "22:00" }).toISOString());
  });
  it("valida el calendario", () => {
    expect(validCalendar("0", "22:00")).toEqual({ dow: 0, time: "22:00" });
    expect(validCalendar(7, "22:00")).toBeNull();
    expect(validCalendar(1.5, "22:00")).toBeNull();
    expect(validCalendar(2, "24:00")).toBeNull();
    expect(validCalendar(2, "9:00")).toBeNull();
    expect(validCalendar(2, "")).toBeNull();
  });
  it("la rejilla avanza de 7 en 7 días", () => {
    const anchor = new Date("2026-10-18T03:00:00Z");
    expect(boundaryAtLeast(anchor, 7, new Date("2026-10-19T00:00:00Z")).toISOString()).toBe("2026-10-25T03:00:00.000Z");
  });
});
