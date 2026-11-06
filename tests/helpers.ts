import { createMemoryDb, type Db } from "@/lib/db";
import { register } from "@/lib/domain/auth";
import { createGroup, currentInvite, decideJoin, requestJoin } from "@/lib/domain/groups";
import { chooseAlbum, ensureOpenCycle } from "@/lib/domain/cycles";
import { setListened, submitReview } from "@/lib/domain/reviews";

export async function setup(n = 4) {
  const db = await createMemoryDb();
  const names = ["ana", "beto", "caro", "dani", "eli", "fer"].slice(0, n);
  const ids: string[] = [];
  for (const u of names) ids.push(await register(db, { username: u, displayName: u.toUpperCase(), password: "contraseña-segura-1" }));
  const g = await createGroup(db, ids[0], "Club de prueba");
  const code = (await currentInvite(db, ids[0], g.id))!;
  for (let i = 1; i < n; i++) {
    await requestJoin(db, ids[i], code);
    await decideJoin(db, ids[0], g.id, ids[i], true);
  }
  const cycle = await ensureOpenCycle(db, g.id);
  return { db, ids, g, code, cycle };
}

export async function withAlbum(db: Db, cycleId: string, pickerId: string, extra = {}) {
  return chooseAlbum(db, pickerId, cycleId, {
    title: "Álbum Ficticio",
    artist: "Banda Ficticia",
    releaseDate: "1999-05-01",
    genres: ["Rock"],
    isFixture: true,
    ...extra,
  });
}

/** Marca que estas personas llegaron al final de la revelación (como hace /api/reveal/seen al terminar las historias). */
export async function watched(db: Db, cycleId: string, userIds: string[]) {
  for (const u of userIds) {
    await db.query(`INSERT INTO reveal_views (cycle_id,user_id,last_scene,completed_at) VALUES ($1,$2,99,now())
      ON CONFLICT (cycle_id,user_id) DO UPDATE SET completed_at=COALESCE(reveal_views.completed_at, now())`, [cycleId, u]);
  }
}

export async function submitAs(db: Db, userId: string, cycleId: string, rating: number, body = "Reseña de prueba con suficiente texto.") {
  await setListened(db, userId, cycleId, true);
  return submitReview(db, userId, cycleId, { body, rating });
}
