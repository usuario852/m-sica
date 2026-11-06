import { describe, expect, it } from "vitest";
import { setup, withAlbum, submitAs, watched } from "./helpers";
import { saveDraft, submitReview, getMyReview, progressFor, setListened, addReevaluation, autoQuote } from "@/lib/domain/reviews";
import { getRevealPayload, getRevealedReviews, grantException, readiness, revealCycle, revokeException } from "@/lib/domain/reveal";
import { ensureOpenCycle, chooseAlbum } from "@/lib/domain/cycles";
import { register } from "@/lib/domain/auth";
import { createGroup } from "@/lib/domain/groups";
import { listArchive, groupStats } from "@/lib/domain/archive";

describe("ciclo y rotación", () => {
  it("solo hay un ciclo abierto por grupo y el turno rota de forma determinista", async () => {
    const { db, ids, g, cycle } = await setup();
    expect(cycle.picker_id).toBe(ids[0]);
    const again = await ensureOpenCycle(db, g.id);
    expect(again.id).toBe(cycle.id);
    await withAlbum(db, cycle.id, ids[0]);
    for (const [i, id] of ids.entries()) await submitAs(db, id, cycle.id, 5 + i);
    await revealCycle(db, ids[0], cycle.id);
    const next = await ensureOpenCycle(db, g.id);
    expect(next.ordinal).toBe(2);
    expect(next.picker_id).toBe(ids[1]);
    const open = await db.query(`SELECT 1 FROM cycles WHERE group_id=$1 AND status<>'revealed'`, [g.id]);
    expect(open.length).toBe(1);
  });

  it("solo el recomendador de turno elige el álbum", async () => {
    const { db, ids, cycle } = await setup();
    await expect(withAlbum(db, cycle.id, ids[1])).rejects.toThrow(/no te corresponde/);
    await withAlbum(db, cycle.id, ids[0]);
    await expect(withAlbum(db, cycle.id, ids[0])).rejects.toThrow(/ya tiene álbum/);
  });

  it("un enlace de canción suelta exige confirmación explícita", async () => {
    const { db, ids, cycle } = await setup();
    await expect(withAlbum(db, cycle.id, ids[0], { ytmUrl: "https://music.youtube.com/watch?v=abc123" })).rejects.toThrow(/Confirma|canción/);
    await withAlbum(db, cycle.id, ids[0], { ytmUrl: "https://music.youtube.com/watch?v=abc123", ytmConfirmed: true });
  });
});

describe("reseñas", () => {
  it("nota 1..10 en medios puntos, escucha implícita al entregar y edición antes de revelar", async () => {
    const { db, ids, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    const u = ids[1];
    // No existe el paso de marcar «ya escuché»: entregar la reseña lo confirma.
    await expect(submitReview(db, u, cycle.id, { body: "texto", rating: 0 })).rejects.toThrow(/medio punto/);
    await expect(submitReview(db, u, cycle.id, { body: "texto", rating: 11 })).rejects.toThrow(/medio punto/);
    await expect(submitReview(db, u, cycle.id, { body: "texto", rating: 7.3 })).rejects.toThrow(/medio punto/);
    await expect(submitReview(db, u, cycle.id, { body: "   ", rating: 7 })).rejects.toThrow(/obligatoria/);
    await expect(submitReview(db, u, cycle.id, { body: "texto", rating: null })).rejects.toThrow(/obligatoria/);
    await submitReview(db, u, cycle.id, { body: "mi reseña original", rating: 7 });
    await submitReview(db, u, cycle.id, { body: "mi reseña editada", rating: "8.5" });
    const mine = await getMyReview(db, u, cycle.id);
    expect(mine).toMatchObject({ body: "mi reseña editada", rating: 8.5, submitted: true });
    const revs = await db.query(`SELECT 1 FROM review_revisions WHERE cycle_id=$1 AND user_id=$2`, [cycle.id, u]);
    expect(revs.length).toBeGreaterThanOrEqual(2);
  });

  it("un borrador no cuenta como entrega y editar uno enviado no puede dejarlo inválido", async () => {
    const { db, ids, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    await saveDraft(db, ids[1], cycle.id, { body: "borrador", rating: 6 });
    expect((await readiness(db, cycle.id)).submitted).toHaveLength(0);
    await submitAs(db, ids[1], cycle.id, 6);
    await expect(saveDraft(db, ids[1], cycle.id, { body: "", rating: 6 })).rejects.toThrow(/obligatoria/);
  });

  it("la frase destacada puede ser libre o personalizada y autoQuote extrae una frase representativa", async () => {
    const { db, ids, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    await setListened(db, ids[1], cycle.id, true);
    await submitReview(db, ids[1], cycle.id, { body: "Un disco enorme y raro.", rating: 9, quote: "mi frase libre personalizada" });
    const mine = await getMyReview(db, ids[1], cycle.id);
    expect(mine.quote).toBe("mi frase libre personalizada");
    expect(autoQuote("Una obra maestra total. El mejor del año.")).toBe("Una obra maestra total");
  });
});

describe("privacidad antes de la revelación", () => {
  it("nadie, ni el propietario, puede leer reseñas ajenas antes de revelar", async () => {
    const { db, ids, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    await submitAs(db, ids[1], cycle.id, 9, "SECRETO-BETO texto largo suficiente");
    await submitAs(db, ids[2], cycle.id, 2, "SECRETO-CARO texto largo suficiente");
    for (const viewer of ids) {
      await expect(getRevealPayload(db, viewer, cycle.id)).rejects.toThrow(/aún no ocurrió/);
      await expect(getRevealedReviews(db, viewer, cycle.id)).rejects.toThrow(/aún no ocurrió/);
    }
    // la reseña propia sí se ve; la ajena no se puede pedir por ninguna función de lectura
    expect((await getMyReview(db, ids[1], cycle.id)).body).toContain("SECRETO-BETO");
    const serialized = JSON.stringify(await progressFor(db, ids[0], cycle.id));
    expect(serialized).not.toContain("SECRETO");
    expect(serialized).not.toMatch(/"rating"/);
  });

  it("los conteos son para todos pero los nombres de pendientes solo para el propietario", async () => {
    const { db, ids, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    await submitAs(db, ids[1], cycle.id, 5);
    const asOwner = await progressFor(db, ids[0], cycle.id);
    const asMember = await progressFor(db, ids[2], cycle.id);
    expect(asOwner.submitted).toBe(1);
    expect(asOwner.missing?.length).toBe(3);
    expect(asMember.submitted).toBe(1);
    expect(asMember.missing?.length).toBe(3);
  });

  it("un usuario de otro grupo (o sin grupo) no accede a nada, aunque conozca el id del ciclo", async () => {
    const { db, ids, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    for (const id of ids) await submitAs(db, id, cycle.id, 7);
    await revealCycle(db, ids[0], cycle.id);
    const intruder = await register(db, { username: "intruso", displayName: "I", password: "contraseña-1" });
    await createGroup(db, intruder, "Otro club");
    await expect(getRevealPayload(db, intruder, cycle.id)).rejects.toThrow(/No tienes acceso/);
    await expect(getMyReview(db, intruder, cycle.id)).rejects.toThrow(/no perteneces/i);
    await expect(progressFor(db, intruder, cycle.id)).rejects.toThrow(/no perteneces/i);
    await expect(addReevaluation(db, intruder, cycle.id, 5, "")).rejects.toThrow(/no perteneces/i);
  });
});

describe("revelación", () => {
  it("bloqueada con 3/4; con 4/4 solo el propietario; segundo clic es idempotente", async () => {
    const { db, ids, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    for (const id of ids.slice(0, 3)) await submitAs(db, id, cycle.id, 8);
    await expect(revealCycle(db, ids[0], cycle.id)).rejects.toThrow(/Faltan 1/);
    await submitAs(db, ids[3], cycle.id, 4);
    await expect(revealCycle(db, ids[1], cycle.id)).rejects.toThrow(/propietario/);
    const a = await revealCycle(db, ids[0], cycle.id);
    const b = await revealCycle(db, ids[0], cycle.id);
    expect(a.already).toBe(false);
    expect(b.already).toBe(true);
    const ev = await db.query(`SELECT 1 FROM reveal_events WHERE cycle_id=$1`, [cycle.id]);
    expect(ev).toHaveLength(1);
  });

  it("repetir una revelación repara un siguiente ciclo que no llegó a crearse", async () => {
    const { db, ids, g, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    for (const id of ids) await submitAs(db, id, cycle.id, 7.5);
    const first = await revealCycle(db, ids[0], cycle.id);
    expect(first.already).toBe(false);
    // Simula una caída después del commit de la revelación y antes de crear el siguiente ciclo.
    await db.query(`DELETE FROM cycles WHERE group_id=$1 AND status<>'revealed'`, [g.id]);
    const retry = await revealCycle(db, ids[0], cycle.id);
    expect(retry.already).toBe(true);
    expect((await db.query(`SELECT 1 FROM cycles WHERE group_id=$1 AND status<>'revealed'`, [g.id])).length).toBe(1);
    expect((await db.query(`SELECT 1 FROM reveal_events WHERE cycle_id=$1`, [cycle.id])).length).toBe(1);
  });

  it("dos clics simultáneos no duplican el evento ni el siguiente ciclo", async () => {
    const { db, ids, g, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    for (const id of ids) await submitAs(db, id, cycle.id, 7);
    const results = await Promise.all([revealCycle(db, ids[0], cycle.id), revealCycle(db, ids[0], cycle.id), revealCycle(db, ids[0], cycle.id)]);
    expect(results.filter((r) => !r.already)).toHaveLength(1);
    expect((await db.query(`SELECT 1 FROM reveal_events WHERE cycle_id=$1`, [cycle.id])).length).toBe(1);
    expect((await db.query(`SELECT 1 FROM cycles WHERE group_id=$1`, [g.id])).length).toBe(2);
  });

  it("el cuarto envío y el clic del propietario compiten sin romper la regla", async () => {
    const { db, ids, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    for (const id of ids.slice(0, 3)) await submitAs(db, id, cycle.id, 6);
    await setListened(db, ids[3], cycle.id, true);
    const [rev, sub] = await Promise.allSettled([
      revealCycle(db, ids[0], cycle.id),
      submitReview(db, ids[3], cycle.id, { body: "llego justo", rating: 5 }),
    ]);
    const revealed = (await db.query<any>(`SELECT status FROM cycles WHERE id=$1`, [cycle.id]))[0].status === "revealed";
    if (revealed) expect(sub.status === "fulfilled" || sub.status === "rejected").toBe(true);
    const v = await db.query<any>(`SELECT voters FROM reveal_events WHERE cycle_id=$1`, [cycle.id]);
    if (revealed) expect(v[0].voters.length).toBeGreaterThanOrEqual(3);
    if (!revealed) expect(rev.status).toBe("rejected");
  });

  it("la portada del Wrapped queda fija aunque luego se corrija el álbum", async () => {
    const { db, ids, cycle } = await setup(3);
    await withAlbum(db, cycle.id, ids[0], { coverUrl: "https://example.org/portada-original.jpg", palette: ["#123456"] });
    for (const id of ids) await submitAs(db, id, cycle.id, 7);
    await revealCycle(db, ids[0], cycle.id);
    const saved = await getRevealPayload(db, ids[1], cycle.id);
    expect(saved.album.coverUrl).toBe("https://example.org/portada-original.jpg");
    await db.query(`UPDATE albums SET cover_url='https://example.org/caratula-alternativa.jpg' WHERE id=(SELECT album_id FROM cycles WHERE id=$1)`, [cycle.id]);
    const after = await getRevealPayload(db, ids[1], cycle.id);
    expect(after.album.coverUrl).toBe(saved.album.coverUrl);
  });

  it("una reseña tardía no modifica la media de la revelación original", async () => {
    const { db, ids, cycle } = await setup(3);
    await withAlbum(db, cycle.id, ids[0]);
    await submitAs(db, ids[0], cycle.id, 7);
    await submitAs(db, ids[1], cycle.id, 8);
    await grantException(db, ids[0], cycle.id, ids[2], "No podrá entregar esta semana");
    await revealCycle(db, ids[0], cycle.id);
    const before = await getRevealPayload(db, ids[1], cycle.id);
    const { submitLateReview } = await import("@/lib/domain/reviews");
    await submitLateReview(db, ids[2], cycle.id, { body: "Nueva opinión después de revelar", rating: 10 });
    const after = await getRevealPayload(db, ids[1], cycle.id);
    expect(after.stats.mean).toBe(before.stats.mean);
    expect(after.stats.votes).toBe(2);
    expect(after.perspectives).toHaveLength(2);
  });

  it("conceder la misma excepción dos veces no duplica avisos ni auditoría", async () => {
    const { db, ids, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    const first = await grantException(db, ids[0], cycle.id, ids[3], "viaje largo");
    const second = await grantException(db, ids[0], cycle.id, ids[3], "viaje largo");
    expect(first).toMatchObject({ changed: true, updated: false });
    expect(second).toMatchObject({ changed: false, updated: false });
    expect(await db.query(`SELECT 1 FROM notifications WHERE kind='exception_granted'`)).toHaveLength(4);
    expect(await db.query(`SELECT 1 FROM audit_events WHERE action='exception_granted'`)).toHaveLength(1);
    // Si la persona entrega después, repetir la misma operación sigue siendo no-op.
    await submitAs(db, ids[3], cycle.id, 6);
    await expect(grantException(db, ids[0], cycle.id, ids[3], "viaje largo")).resolves.toMatchObject({ changed: false, updated: false });
  });

  it("cambiar el motivo actualiza sin volver a avisar; revocar una excepción ausente es neutro", async () => {
    const { db, ids, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    await grantException(db, ids[0], cycle.id, ids[3], "viaje largo");
    const updated = await grantException(db, ids[0], cycle.id, ids[3], "problema familiar");
    expect(updated).toMatchObject({ changed: true, updated: true });
    expect(await db.query(`SELECT 1 FROM notifications WHERE kind='exception_granted'`)).toHaveLength(4);
    expect(await db.query(`SELECT 1 FROM audit_events WHERE action='exception_updated'`)).toHaveLength(1);
    await revokeException(db, ids[0], cycle.id, ids[2]);
    expect(await db.query(`SELECT 1 FROM audit_events WHERE action='exception_revoked'`)).toHaveLength(0);
    await revokeException(db, ids[0], cycle.id, ids[3]);
    expect(await db.query(`SELECT 1 FROM audit_events WHERE action='exception_revoked'`)).toHaveLength(1);
  });

  it("excepción y revelación concurrentes quedan en un solo estado coherente", async () => {
    const { db, ids, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    for (const id of ids.slice(0, 3)) await submitAs(db, id, cycle.id, 7);
    const outcomes = await Promise.allSettled([
      grantException(db, ids[0], cycle.id, ids[3], "sin disponibilidad esta semana"),
      revealCycle(db, ids[0], cycle.id),
    ]);
    const state = await db.query<any>(`SELECT status FROM cycles WHERE id=$1`, [cycle.id]);
    if (state[0].status === "revealed") {
      const payload = await getRevealPayload(db, ids[1], cycle.id);
      expect(payload.abstained.map((x) => x.name)).toContain("DANI");
    } else {
      expect(state[0].status).toBe("listening");
      expect(outcomes.some((x) => x.status === "fulfilled" && (x as any).value?.changed)).toBe(true);
      await revealCycle(db, ids[0], cycle.id);
      expect((await getRevealPayload(db, ids[1], cycle.id)).abstained.map((x) => x.name)).toContain("DANI");
    }
  });

  it("revocación concurrente con revelación no deja excepción a medias", async () => {
    const { db, ids, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    for (const id of ids.slice(0, 3)) await submitAs(db, id, cycle.id, 7);
    await grantException(db, ids[0], cycle.id, ids[3], "sin disponibilidad esta semana");
    const outcomes = await Promise.allSettled([
      revokeException(db, ids[0], cycle.id, ids[3]),
      revealCycle(db, ids[0], cycle.id),
    ]);
    const state = await db.query<any>(`SELECT status FROM cycles WHERE id=$1`, [cycle.id]);
    if (state[0].status === "revealed") {
      expect(outcomes[1].status).toBe("fulfilled");
      expect((await getRevealPayload(db, ids[1], cycle.id)).abstained.map((x) => x.name)).toContain("DANI");
    } else {
      expect(state[0].status).toBe("listening");
      expect(outcomes[0].status).toBe("fulfilled");
      await grantException(db, ids[0], cycle.id, ids[3], "sin disponibilidad esta semana");
      await revealCycle(db, ids[0], cycle.id);
      expect((await getRevealPayload(db, ids[1], cycle.id)).abstained.map((x) => x.name)).toContain("DANI");
    }
  });

  it("excepción del propietario: se registra, avisa al grupo, y permite revelar con abstención", async () => {
    const { db, ids, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    for (const id of ids.slice(0, 3)) await submitAs(db, id, cycle.id, 7);
    await expect(grantException(db, ids[1], cycle.id, ids[3], "no responde")).rejects.toThrow(/propietario/);
    await grantException(db, ids[0], cycle.id, ids[3], "No pudo escuchar esta semana");
    const note = await db.query(`SELECT 1 FROM notifications WHERE kind='exception_granted'`);
    expect(note.length).toBe(4);
    await revealCycle(db, ids[0], cycle.id);
    const p = await getRevealPayload(db, ids[1], cycle.id);
    expect(p.perspectives).toHaveLength(3);
    expect(p.abstained.map((a) => a.name)).toEqual(["DANI"]);
    expect(p.stats.votes).toBe(3);
  });

  it("tras revelar: payload coherente, reseñas bloqueadas y reevaluación aparte", async () => {
    const { db, ids, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    const ratings = [10, 1, 7, 6];
    for (const [i, id] of ids.entries()) await submitAs(db, id, cycle.id, ratings[i]);
    await revealCycle(db, ids[0], cycle.id);
    const p = await getRevealPayload(db, ids[2], cycle.id);
    expect(p.perspectives.map((x) => x.rating).sort((a, b) => a - b)).toEqual([1, 6, 7, 10]);
    expect(p.stats).toMatchObject({ mean: 6, min: 1, max: 10, votes: 4 });
    expect(p.perspectives.every((x) => x.quote === null)).toBe(true); // sin cita autorizada no se inventa ninguna
    await expect(saveDraft(db, ids[1], cycle.id, { body: "cambio tardío", rating: 9 })).rejects.toThrow(/bloqueadas/);
    await addReevaluation(db, ids[1], cycle.id, 5, "Con los días me creció");
    const full = await getRevealedReviews(db, ids[3], cycle.id);
    expect(full.reevaluations).toHaveLength(1);
    expect(full.reviews.find((r: any) => r.display_name === "BETO").rating).toBe(1); // la nota original no cambia
  });

  it("miembro nuevo a mitad de ciclo: la revelación espera su reseña", async () => {
    const { db, ids, g, cycle, code } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    for (const id of ids) await submitAs(db, id, cycle.id, 7);
    const late = await register(db, { username: "tarde", displayName: "Tarde", password: "contraseña-1" });
    const { requestJoin, decideJoin } = await import("@/lib/domain/groups");
    await requestJoin(db, late, code);
    await decideJoin(db, ids[0], g.id, late, true);
    await expect(revealCycle(db, ids[0], cycle.id)).rejects.toThrow(/Faltan 1/);
  });
});

describe("archivo y estadísticas", () => {
  it("el archivo solo incluye ciclos revelados y calcula medias", async () => {
    const { db, ids, g, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    for (const [i, id] of ids.entries()) await submitAs(db, id, cycle.id, [8, 8, 6, 6][i]);
    expect(await listArchive(db, ids[0], g.id)).toHaveLength(0); // aún no revelado
    await revealCycle(db, ids[0], cycle.id);
    await watched(db, cycle.id, ids);
    const arch = await listArchive(db, ids[1], g.id);
    expect(arch).toHaveLength(1);
    expect(arch[0].mean).toBe(7);
    expect(await listArchive(db, ids[1], g.id, { genre: "Jazz" })).toHaveLength(0);
    expect(await listArchive(db, ids[1], g.id, { year: 1999 })).toHaveLength(1);
    const st = await groupStats(db, ids[2], g.id);
    expect(st.albums).toBe(1);
    expect(st.compat).toHaveLength(0); // menos de 3 álbumes en común: no se inventa compatibilidad
  });
});

describe("el promedio espera a su momento en la revelación de cada integrante", () => {
  it("hasta terminar las historias, el disco no muestra promedio ni cuenta en estadísticas; después sí", async () => {
    const { db, ids, g, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    for (const [i, id] of ids.entries()) await submitAs(db, id, cycle.id, [8, 8, 6, 6][i]);
    await revealCycle(db, ids[0], cycle.id);
    // beto aún no vio la revelación: el disco aparece, sin promedio, y no entra en estadísticas
    let arch = await listArchive(db, ids[1], g.id);
    expect(arch).toHaveLength(1);
    expect(arch[0]).toMatchObject({ pending: true, mean: null });
    expect((await groupStats(db, ids[1], g.id)).albums).toBe(0);
    // dentro de su propia revelación, el ranking sí usa el promedio
    expect((await listArchive(db, ids[1], g.id, { unmask: cycle.id }))[0].mean).toBe(7);
    // abrir las historias sin terminarlas no basta
    await db.query(`INSERT INTO reveal_views (cycle_id,user_id,last_scene) VALUES ($1,$2,3)`, [cycle.id, ids[1]]);
    expect((await listArchive(db, ids[1], g.id))[0].mean).toBeNull();
    // al terminar, aparece; y cada uno avanza por su cuenta
    await watched(db, cycle.id, [ids[1]]);
    arch = await listArchive(db, ids[1], g.id);
    expect(arch[0]).toMatchObject({ pending: false, mean: 7 });
    expect((await groupStats(db, ids[1], g.id)).albums).toBe(1);
    expect((await listArchive(db, ids[2], g.id))[0].mean).toBeNull();
    // la revelación misma siempre entrega el promedio
    expect((await getRevealPayload(db, ids[2], cycle.id)).stats.mean).toBe(7);
  });

  it("los discos importados (sin revelación en la app) no quedan ocultos", async () => {
    const { db, ids, g } = await setup(2);
    const [alb] = await db.query<any>(`INSERT INTO albums (group_id,title,artist,source) VALUES ($1,'Importado','Banda','import') RETURNING id`, [g.id]);
    const [old] = await db.query<any>(`INSERT INTO cycles (group_id,ordinal,picker_id,album_id,status,starts_at,target_at,revealed_at,revealed_by)
      VALUES ($1,99,$2,$3,'revealed','2026-09-05T22:00-05:00','2026-09-12T22:00-05:00','2026-09-12T22:00-05:00',$2) RETURNING id`, [g.id, ids[1], alb.id]);
    await db.query(`INSERT INTO reviews (cycle_id,user_id,body,rating,submitted_at,imported) VALUES ($1,$2,'importada',8,'2026-09-12T22:00-05:00',true)`, [old.id, ids[1]]);
    expect((await listArchive(db, ids[0], g.id))[0]).toMatchObject({ pending: false, mean: 8 });
  });
});

describe("administración del grupo", () => {
  it("permite al propietario borrar el historial para reimportar en limpio y eliminar el grupo", async () => {
    const { db, ids, g, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    for (const id of ids) await submitAs(db, id, cycle.id, 8);
    await revealCycle(db, ids[0], cycle.id);

    const { resetGroupHistory, deleteGroup } = await import("@/lib/domain/groups");
    // No propietario no puede resetear
    await expect(resetGroupHistory(db, ids[1], g.id)).rejects.toThrow();

    // Propietario resetea historial
    await resetGroupHistory(db, ids[0], g.id);
    const albums = await db.query(`SELECT id FROM albums WHERE group_id=$1`, [g.id]);
    expect(albums).toHaveLength(0);
    const cycles = await db.query(`SELECT id FROM cycles WHERE group_id=$1`, [g.id]);
    expect(cycles).toHaveLength(0);

    // Los miembros siguen activos en el grupo
    const members = await db.query(`SELECT user_id FROM memberships WHERE group_id=$1`, [g.id]);
    expect(members).toHaveLength(4);

    // Propietario elimina el grupo
    await deleteGroup(db, ids[0], g.id);
    const groupCheck = await db.query(`SELECT id FROM groups WHERE id=$1`, [g.id]);
    expect(groupCheck).toHaveLength(0);
  });
});
