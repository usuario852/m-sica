import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/oido", () => ({
  // La segunda revisión semántica es una llamada independiente: sin flags verificados la nota queda pendiente.
  callOpenAI: async (_db: unknown, _u: unknown, _g: unknown, kind: string) => kind === "import_review" ? { flags: [] } : ({
    cycles: [{ date: "2026-09-05", picker: "beto", album: "Outlandos d'Amour", artist: "The Police", link_msg: 1,
      reviews: [{ who: "caro", rating_msg: 5, rating: 8, top: ["Roxanne", "So Lonely"], msgs: [3, 4, 5] }, { who: "dani", rating_msg: 6, rating: 9, top: [], msgs: [6, 4] }] }],
  }),
}));
import { setup } from "./helpers";
import { approveCycle, buildDraft, getDraft, updateDraft } from "@/lib/domain/importer";
import { parseChat, musicOnly } from "@/lib/import/whatsapp";

const CHAT = `[5/09/26, 11:34:38 a. m.] Melómanos: ‎Los mensajes y las llamadas están cifrados de extremo a extremo.
[5/09/26, 9:17:05 p. m.] beto: Ya manos, empezemos con el primer disco de the police
[5/09/26, 9:17:36 p. m.] beto: https://music.youtube.com/playlist?list=OLAK5uy_moODfiNK6nLsFS9CjXwFPqtQgUnWeRDNE&si=x
[5/09/26, 9:20:00 p. m.] caro: oe y qué tal el partido
[12/09/26, 7:38:13 p. m.] caro: Buen debut, la batería de Copeland es otra cosa, aunque hay temas de relleno.
continúa en otra línea
[12/09/26, 7:39:17 p. m.] caro: Le pongo 8.5/10
[12/09/26, 7:40:00 p. m.] dani: No me gustó el album, pero Roxanne es enorme. Le doy un 6/10
[12/09/26, 7:41:00 p. m.] dani: otra cosa
[12/09/26, 7:42:00 p. m.] beto: manito
[12/09/26, 7:43:00 p. m.] caro: ya
[12/09/26, 7:44:00 p. m.] dani: ok`;

describe("importador del chat", () => {
  it("lee el formato de iPhone, une líneas y filtra lo no musical", () => {
    const all = parseChat(CHAT);
    expect(all[4].text).toContain("continúa en otra línea");
    expect(all[2].at).toBe("2026-09-05T21:17");
    const mu = musicOnly(all);
    expect(mu.some((m) => m.text.includes("partido"))).toBe(false);
  });
  it("arma el borrador con texto original y nota escrita sin redondeos; ignora mensajes ajenos; aprueba y ordena", async () => {
    const { db, ids, g } = await setup(3); // ana (líder), beto, caro
    const d = await buildDraft(db, ids[0], g.id, CHAT);
    // Regresión: el mismo disco visto en dos ventanas de análisis no debe duplicar el ciclo.
    expect(d.cycles).toHaveLength(1);
    const c = d.cycles[0];
    expect(c.ytm).toContain("OLAK5uy_moODfiNK6nLsFS9CjXwFPqtQgUnWeRDNE");
    const car = c.reviews.find((r) => r.who === "caro")!;
    expect(car.rating).toBe(8.5);
    expect(car.ratingRaw).toBe("8.5");
    expect(car.text).toContain("batería de Copeland");
    expect(car.text).not.toContain("partido"); // mensaje no musical, nunca entra
    const dan = c.reviews.find((r) => r.who === "dani")!;
    expect(dan.rating).toBe(6); // la IA dijo 9, pero en el chat dice 6
    expect(dan.text).not.toContain("Copeland"); // el mensaje 3 es de caro, no se mezcla
    await updateDraft(db, ids[0], g.id, (x) => { x.mapping = { beto: ids[1], caro: ids[2], dani: null }; });
    const note = await approveCycle(db, ids[0], g.id, c.key, { findAlbum: async () => null, palette: async () => null });
    expect(note).toMatch(/1 reseña\(s\) nueva\(s\)/);
    expect(note).toContain("Sin cuenta: dani");
    const cyc = await db.query<any>(`SELECT ordinal, status FROM cycles WHERE group_id=$1 ORDER BY ordinal`, [g.id]);
    expect(cyc[0].status).toBe("revealed"); // el importado (5 sep) queda primero
    expect(cyc[cyc.length - 1].status).not.toBe("revealed"); // el ciclo abierto queda último
    await approveCycle(db, ids[0], g.id, c.key, { findAlbum: async () => null, palette: async () => null }); // repetir no duplica
    const n = await db.query<any>(`SELECT count(*)::int AS n FROM reviews WHERE imported`);
    expect(n[0].n).toBe(1);
    expect((await getDraft(db, g.id))!.cycles[0].status).toBe("imported");
    // Reimportar solo corrige datos reconstruidos de WhatsApp, conservando cada versión anterior.
    await updateDraft(db, ids[0], g.id, (x) => {
      const review = x.cycles[0].reviews.find((r) => r.who === "caro")!;
      review.text = "Reseña histórica reconstruida y corregida por el líder";
      review.rating = 9;
    });
    await approveCycle(db, ids[0], g.id, c.key, { findAlbum: async () => null, palette: async () => null }, { addMissing: false, replaceImported: true });
    const history = await db.query(`SELECT 1 FROM import_review_changes`);
    expect(history).toHaveLength(1);
    const final = await db.query<any>(`SELECT rating, body FROM reviews WHERE imported`);
    expect(final[0]).toMatchObject({ rating: 9, body: "Reseña histórica reconstruida y corregida por el líder" });
    // Ninguna reimportación puede convertir el ciclo histórico otra vez en semana abierta.
    await updateDraft(db, ids[0], g.id, (x) => { x.cycles[0].isOpen = true; });
    await expect(approveCycle(db, ids[0], g.id, c.key, { findAlbum: async () => null, palette: async () => null })).rejects.toThrow(/reabrirlo/);
  });

  it("importa un álbum como ciclo abierto en escucha cuando isOpen es true, conserva reseñas y permite a los demás reseñar", async () => {
    const { db, ids, g } = await setup(3); // ana (líder, ids[0]), beto (ids[1]), caro (ids[2])
    const d = await buildDraft(db, ids[0], g.id, CHAT);
    const c = d.cycles[0];
    await updateDraft(db, ids[0], g.id, (x) => {
      x.mapping = { beto: ids[1], caro: ids[2], dani: null };
      x.cycles[0].isOpen = true;
    });
    const note = await approveCycle(db, ids[0], g.id, c.key, { findAlbum: async () => null, palette: async () => null });
    expect(note).toContain("sigue en escucha");

    // El ciclo debe estar en status 'listening'
    const openCycles = await db.query<any>(`SELECT id, status, album_id, picker_id FROM cycles WHERE group_id=$1 AND status<>'revealed'`, [g.id]);
    expect(openCycles.length).toBe(1);
    expect(openCycles[0].status).toBe("listening");
    expect(openCycles[0].picker_id).toBe(ids[1]); // beto

    // Caro ya tiene su reseña importada y guardada
    const revs = await db.query<any>(`SELECT user_id, rating, imported, submitted_at FROM reviews WHERE cycle_id=$1`, [openCycles[0].id]);
    expect(revs.length).toBe(1);
    expect(revs[0].user_id).toBe(ids[2]); // caro
    expect(revs[0].imported).toBe(true);
    expect(revs[0].submitted_at).not.toBeNull();

    // Ana (que faltaba reseñar) puede enviar su reseña en la app
    const { submitAs } = await import("./helpers");
    await submitAs(db, ids[0], openCycles[0].id, 9, "Mi reseña desde la web antes de revelar");

    // Beto también puede enviar su reseña en la app
    await submitAs(db, ids[1], openCycles[0].id, 8, "La reseña de Beto desde la web");

    // Ahora todos han entregado y el líder puede revelar
    const { revealCycle } = await import("@/lib/domain/reveal");
    await revealCycle(db, ids[0], openCycles[0].id);

    const revealed = await db.query<any>(`SELECT status, revealed_at FROM cycles WHERE id=$1`, [openCycles[0].id]);
    expect(revealed[0].status).toBe("revealed");
    expect(revealed[0].revealed_at).not.toBeNull();
  });

  it("permite al líder reasignar el turno de la semana activa a otro miembro", async () => {
    const { db, ids, g, cycle } = await setup(3);
    const { setCyclePicker } = await import("@/lib/domain/groups");
    expect(cycle.picker_id).toBe(ids[0]); // inicialmente ana
    await setCyclePicker(db, ids[0], g.id, cycle.id, ids[2]); // se reasigna a caro
    const updated = await db.query<any>(`SELECT picker_id FROM cycles WHERE id=$1`, [cycle.id]);
    expect(updated[0].picker_id).toBe(ids[2]);

    // Un no propietario no puede reasignar el turno
    await expect(setCyclePicker(db, ids[1], g.id, cycle.id, ids[0])).rejects.toThrow();
  });
});
