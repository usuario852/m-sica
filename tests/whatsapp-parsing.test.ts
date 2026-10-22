import { describe, expect, it } from "vitest";
import { albumLinks, musicOnly, parseChat } from "@/lib/import/whatsapp";
import { findRating, nearbyRating } from "@/lib/import/ratings";

const SAMPLE = `[5/09/26, 9:17:36 p. m.] Ana: https://music.youtube.com/playlist?list=OLAK5uy_moODfiNK6nLsFS9CjXwFPqtQgUnWeRDNE&si=wa
[5/09/26, 9:18:00 p. m.] Beto: Mi dirección personal y mi contraseña aparecen en este mensaje largo; es ajeno a la música y no debe salir del móvil.
[12/09/26, 7:38:13 p. m.] Caro: El disco me pareció largo, pero la producción es espectacular.
Una segunda línea de la misma reseña.
[12/09/26, 7:39:17 p. m.] Caro: Le pongo 8.5/10
[12/09/26, 7:40:00 p. m.] Dani: Le doy un 6/10`;

describe("Importador de WhatsApp con consentimiento por grupo", () => {
  it("conserva enlaces de álbum y reseñas, no mensajes personales largos por defecto", () => {
    const all = parseChat(SAMPLE);
    const selected = musicOnly(all);
    expect(all).toHaveLength(5);
    expect(all[0].at).toBe("2026-09-05T21:17");
    expect(all[2].text).toContain("Una segunda línea");
    expect(selected.some((m) => m.text.includes("contraseña"))).toBe(false);
    expect(albumLinks(selected)[0].url).toContain("OLAK5uy_");
  });
  it("reconoce enlaces del ecosistema Apple Music y fechas de Android", () => {
    const parsed = parseChat("19/10/26, 20:10 - Ana: https://music.apple.com/us/album/bloom/509665145");
    expect(parsed[0].date).toBe("2026-10-19");
    expect(albumLinks(parsed)).toHaveLength(1);
  });
  it("resuelve notas explícitas y medios puntos; nunca infiere una nota por sentimiento", () => {
    const m = parseChat(SAMPLE);
    expect(findRating([m[3]])?.rating).toBe(8.5);
    expect(findRating([m[4]])?.rating).toBe(6);
    expect(findRating([{ ...m[4], text: "Un 8 para mí" }])?.rating).toBe(8);
    expect(findRating([{ ...m[4], text: "Le doy 8 y medio" }])?.rating).toBe(8.5);
    expect(findRating([{ ...m[4], text: "Me emocionó el cierre de este disco" }])).toBeNull();
    expect(nearbyRating(m, "Caro", [2])?.rating).toBe(8.5);
    expect(findRating([{ ...m[4], text: "Le pongo 8.7/10" }])).toBeNull(); // No redondear notas de otra escala sin pedirlo.
  });
});
