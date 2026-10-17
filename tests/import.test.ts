import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/oido", () => ({
  callOpenAI: async () => ({
    cycles: [{ date: "2026-09-05", picker: "ronald", album: "Outlandos d'Amour", artist: "The Police", link_msg: 1,
      reviews: [{ who: "figue", rating_msg: 5, rating: 8, top: ["Roxanne", "So Lonely"], msgs: [3, 4, 5] }, { who: "jeremy", rating_msg: 6, rating: 9, top: [], msgs: [6, 4] }] }],
  }),
}));
import { setup } from "./helpers";
import { approveCycle, buildDraft, getDraft, updateDraft } from "@/lib/domain/importer";
import { parseChat, musicOnly } from "@/lib/import/whatsapp";

const CHAT = `[5/09/26, 11:34:38 a. m.] Melómanos: ‎Los mensajes y las llamadas están cifrados de extremo a extremo.
[5/09/26, 9:17:05 p. m.] ronald: Ya manos, empezemos con el primer disco de the police
[5/09/26, 9:17:36 p. m.] ronald: https://music.youtube.com/playlist?list=OLAK5uy_moODfiNK6nLsFS9CjXwFPqtQgUnWeRDNE&si=x
[5/09/26, 9:20:00 p. m.] figue: oe y qué tal el partido
[12/09/26, 7:38:13 p. m.] figue: Buen debut, la batería de Copeland es otra cosa, aunque hay temas de relleno.
continúa en otra línea
[12/09/26, 7:39:17 p. m.] figue: Le pongo 8.7/10
[12/09/26, 7:40:00 p. m.] jeremy: No me gustó el album, pero Roxanne es enorme. Le doy un 6/10
[12/09/26, 7:41:00 p. m.] jeremy: otra cosa
[12/09/26, 7:42:00 p. m.] ronald: manito
[12/09/26, 7:43:00 p. m.] figue: ya
[12/09/26, 7:44:00 p. m.] jeremy: ok`;

describe("importador del chat", () => {
  it("lee el formato de iPhone, une líneas y filtra lo no musical", () => {
    const all = parseChat(CHAT);
    expect(all[4].text).toContain("continúa en otra línea");
    expect(all[2].at).toBe("2026-09-05T21:17");
    const mu = musicOnly(all);
    expect(mu.some((m) => m.text.includes("partido"))).toBe(false);
  });
  it("arma el borrador con texto original, nota escrita y redondeo; ignora mensajes ajenos; aprueba y ordena", async () => {
    const { db, ids, g } = await setup(3); // ana (líder), beto, caro
    const d = await buildDraft(db, ids[0], g.id, CHAT);
    const c = d.cycles[0];
    expect(c.ytm).toContain("OLAK5uy_moODfiNK6nLsFS9CjXwFPqtQgUnWeRDNE");
    const fig = c.reviews.find((r) => r.who === "figue")!;
    expect(fig.rating).toBe(8.5);
    expect(fig.ratingRaw).toBe("8.7");
    expect(fig.text).toContain("batería de Copeland");
    expect(fig.text).not.toContain("partido"); // mensaje no musical, nunca entra
    const jer = c.reviews.find((r) => r.who === "jeremy")!;
    expect(jer.rating).toBe(6); // la IA dijo 9, pero en el chat dice 6
    expect(jer.text).not.toContain("Copeland"); // el mensaje 3 es de figue, no se mezcla
    await updateDraft(db, ids[0], g.id, (x) => { x.mapping = { ronald: ids[1], figue: ids[2], jeremy: null }; });
    const note = await approveCycle(db, ids[0], g.id, c.key, { findAlbum: async () => null, palette: async () => null });
    expect(note).toMatch(/1 reseña importada; sin cuenta todavía: jeremy/);
    const cyc = await db.query<any>(`SELECT ordinal, status FROM cycles WHERE group_id=$1 ORDER BY ordinal`, [g.id]);
    expect(cyc[0].status).toBe("revealed"); // el importado (5 sep) queda primero
    expect(cyc[cyc.length - 1].status).not.toBe("revealed"); // el ciclo abierto queda último
    await approveCycle(db, ids[0], g.id, c.key, { findAlbum: async () => null, palette: async () => null }); // repetir no duplica
    const n = await db.query<any>(`SELECT count(*)::int AS n FROM reviews WHERE imported`);
    expect(n[0].n).toBe(1);
    expect((await getDraft(db, g.id))!.cycles[0].status).toBe("imported");
  });
});
