import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/oido", () => ({
  callOpenAI: async (_db: unknown, _u: unknown, _g: unknown, kind: string) => kind === "import_review" ? { flags: [] } : ({
    cycles: [{ date: "2026-09-05", picker: "beto", album: "Disco Sintético", artist: "Banda Sintética", link_msg: 2,
      reviews: [{ who: "caro", rating_msg: 5, rating: 8, top: [], msgs: [4, 5] }] }],
  }),
}));
import { setup } from "./helpers";
import { approveCycle, buildDraft, updateDraft } from "@/lib/domain/importer";

const CHAT = `[5/09/26, 9:17:05 p. m.] beto: arrancamos con este disco
[5/09/26, 9:17:36 p. m.] beto: https://music.youtube.com/playlist?list=OLAK5uy_sintetico&si=x
[5/09/26, 9:20:00 p. m.] caro: ok
[12/09/26, 7:38:13 p. m.] caro: Muy buen disco, la producción es enorme y las canciones crecen.
[12/09/26, 7:39:17 p. m.] caro: Le pongo 8/10
[12/09/26, 7:44:00 p. m.] beto: ok`;

const deps = { findAlbum: async () => null, palette: async () => null };

describe("aprobación concurrente del importador", () => {
  it("seis aprobaciones simultáneas del mismo ciclo crean UN solo ciclo y UNA reseña", async () => {
    const { db, ids, g } = await setup(3);
    const d = await buildDraft(db, ids[0], g.id, CHAT);
    expect(d.cycles).toHaveLength(1);
    await updateDraft(db, ids[0], g.id, (x) => { x.mapping = { beto: ids[1], caro: ids[2] }; });
    const key = d.cycles[0].key;
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => approveCycle(db, ids[0], g.id, key, deps)));
    // Idempotente: todas terminan bien; ninguna devuelve un error SQL crudo.
    expect(results.map((r) => r.status === "fulfilled" ? "ok" : String((r as any).reason?.message))).toEqual(Array(6).fill("ok"));
    const cycles = await db.query<any>(`SELECT count(*)::int AS n FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1 AND a.title='Disco Sintético'`, [g.id]);
    expect(cycles[0].n).toBe(1);
    const albums = await db.query<any>(`SELECT count(*)::int AS n FROM albums WHERE group_id=$1 AND title='Disco Sintético'`, [g.id]);
    expect(albums[0].n).toBe(1);
    const reviews = await db.query<any>(`SELECT count(*)::int AS n FROM reviews WHERE imported`);
    expect(reviews[0].n).toBe(1);
  });
});
