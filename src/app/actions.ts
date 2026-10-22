"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { DomainError, invalid } from "@/lib/domain/errors";
import * as auth from "@/lib/domain/auth";
import * as groups from "@/lib/domain/groups";
import * as cycles from "@/lib/domain/cycles";
import * as reviews from "@/lib/domain/reviews";
import * as reveal from "@/lib/domain/reveal";
import { clearSession, clientIp, homeFor, requireGroup, requireUser, setSessionCookie } from "@/lib/session";
import { paletteFromUrl } from "@/lib/palette";
import { artistCountry } from "@/lib/music/musicbrainz";

/**
 * Oído procesa los EVENTOS (revelación, importación, fuentes, edición) sin esperar a un cron:
 * después de responder, drena la cola persistente con tiempo acotado. El cron es solo respaldo.
 */
async function kickOido() {
  try {
    const { after } = await import("next/server");
    after(async () => {
      const { drainAiJobs } = await import("@/lib/ai/workRunner");
      await drainAiJobs(await getDb(), { maxJobs: 2, budgetMs: 55_000 });
    });
  } catch { /* fuera de un request (tests/scripts): la cola queda para el cron */ }
}

type Back = string;
const s = (f: FormData, k: string) => String(f.get(k) ?? "");

function withMsg(url: string, kind: "e" | "m", msg: string) {
  const u = new URL(url, "http://x");
  u.searchParams.set(kind, msg);
  return u.pathname + u.search;
}

/** Ejecuta una acción de dominio; los errores esperables vuelven a la página con un mensaje. */
async function guarded<T>(back: Back, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof DomainError) redirect(withMsg(back, "e", e.message));
    throw e;
  }
}

// ---------- cuenta ----------
export async function registerAction(f: FormData) {
  const db = await getDb();
  const code = s(f, "code").trim();
  const back = code ? `/register?code=${encodeURIComponent(code)}` : "/register";
  await guarded(back, async () => {
    const id = await auth.register(db, { username: s(f, "username"), displayName: s(f, "displayName"), password: s(f, "password") });
    const sess = await auth.createSession(db, id);
    await setSessionCookie(sess.token, sess.expires);
  });
  redirect(code ? `/onboarding?code=${encodeURIComponent(code)}` : "/onboarding");
}

export async function loginAction(f: FormData) {
  const db = await getDb();
  const nextTarget = s(f, "next");
  const isSafeNext = nextTarget && nextTarget.startsWith("/") && !nextTarget.startsWith("//");
  const back = isSafeNext ? `/login?next=${encodeURIComponent(nextTarget)}` : "/login";
  await guarded(back, async () => {
    const sess = await auth.login(db, { username: s(f, "username"), password: s(f, "password"), ip: await clientIp() });
    await setSessionCookie(sess.token, sess.expires);
  });
  if (isSafeNext) {
    redirect(nextTarget);
  }
  const u = await requireUser();
  redirect(await homeFor(u));
}

export async function logoutAction() {
  await clearSession();
  redirect("/login");
}

export async function redeemResetAction(f: FormData) {
  const db = await getDb();
  await guarded("/reset", () => auth.redeemResetCode(db, { username: s(f, "username"), code: s(f, "code"), newPassword: s(f, "password") }));
  redirect(withMsg("/login", "m", "Contraseña cambiada. Ya puedes entrar."));
}

export async function prefsAction(f: FormData) {
  const u = await requireUser();
  const db = await getDb();
  await guarded("/settings", () =>
    auth.updatePrefs(db, u.id, {
      theme: s(f, "theme") || undefined,
      autoplayReveal: f.get("autoplay") === "on",
      displayName: s(f, "displayName") || undefined,
    }),
  );
  redirect(withMsg("/settings", "m", "Preferencias guardadas."));
}

export async function colorAction(f: FormData) {
  const u = await requireUser();
  const db = await getDb();
  await guarded("/settings", () => auth.setColor(db, u.id, s(f, "color")));
  redirect(withMsg("/settings", "m", "Listo, ese es tu color."));
}

export async function passwordAction(f: FormData) {
  const u = await requireUser();
  const db = await getDb();
  await guarded("/settings", () => auth.changePassword(db, u.id, s(f, "current"), s(f, "next")));
  redirect(withMsg("/login", "m", "Contraseña cambiada. Vuelve a entrar."));
}

// ---------- grupos ----------
export async function createGroupAction(f: FormData) {
  const u = await requireUser();
  const db = await getDb();
  const g = await guarded("/onboarding", () => groups.createGroup(db, u.id, s(f, "name")));
  redirect(`/g/${g.slug}`);
}

export async function joinGroupAction(f: FormData) {
  const u = await requireUser();
  const db = await getDb();
  await guarded("/onboarding", () => groups.requestJoin(db, u.id, s(f, "code")));
  redirect(withMsg("/onboarding", "m", "Solicitud enviada. El propietario debe aprobarla."));
}

export async function decideJoinAction(slug: string, userId: string, approve: boolean) {
  const { user, ctx } = await requireGroup(slug);
  await guarded(`/g/${slug}/members`, async () => groups.decideJoin(await getDb(), user.id, ctx.groupId, userId, approve));
  revalidatePath(`/g/${slug}`);
  redirect(`/g/${slug}/members`);
}

export async function rotateInviteAction(slug: string) {
  const { user, ctx } = await requireGroup(slug);
  await guarded(`/g/${slug}/members`, async () => groups.rotateInvite(await getDb(), user.id, ctx.groupId));
  redirect(`/g/${slug}/members`);
}

export async function moveMemberAction(slug: string, userId: string, dir: -1 | 1) {
  const { user, ctx } = await requireGroup(slug);
  await guarded(`/g/${slug}/members`, async () => groups.moveMember(await getDb(), user.id, ctx.groupId, userId, dir));
  redirect(`/g/${slug}/members`);
}

export async function setCyclePickerAction(slug: string, cycleId: string, f: FormData) {
  const { user, ctx } = await requireGroup(slug);
  const pickerId = s(f, "pickerId");
  await guarded(`/g/${slug}/members`, async () => groups.setCyclePicker(await getDb(), user.id, ctx.groupId, cycleId, pickerId));
  revalidatePath(`/g/${slug}`);
  redirect(withMsg(`/g/${slug}/members`, "m", "Turno de esta semana reasignado con éxito."));
}

export async function correctHistoricalPickerAction(slug: string, cycleId: string, f: FormData) {
  const { user, ctx } = await requireGroup(slug);
  const back = `/g/${slug}/archive/${cycleId}`;
  await guarded(back, async () => groups.correctHistoricalPicker(await getDb(), user.id, ctx.groupId,
    cycleId, s(f, "pickerId"), s(f, "reason")));
  revalidatePath(`/g/${slug}/archive`);
  revalidatePath(back);
  redirect(withMsg(back, "m", "Atribución corregida; el cambio quedó registrado."));
}

export async function transferOwnerAction(slug: string, userId: string) {
  const { user, ctx } = await requireGroup(slug);
  await guarded(`/g/${slug}/members`, async () => groups.transferOwnership(await getDb(), user.id, ctx.groupId, userId));
  redirect(`/g/${slug}/members`);
}

export async function leaveGroupAction(slug: string) {
  const { user, ctx } = await requireGroup(slug);
  await guarded(`/g/${slug}/members`, async () => groups.leaveGroup(await getDb(), user.id, ctx.groupId));
  redirect("/onboarding");
}

export async function resetGroupHistoryAction(slug: string, f: FormData) {
  const { user, ctx } = await requireGroup(slug);
  if (s(f, "confirmName").trim() !== ctx.name) redirect(withMsg(`/g/${slug}/members`, "e", "Escribe el nombre exacto del grupo para confirmar el borrado."));
  await guarded(`/g/${slug}/members`, async () => groups.resetGroupHistory(await getDb(), user.id, ctx.groupId));
  revalidatePath(`/g/${slug}`);
  redirect(withMsg(`/g/${slug}/import`, "m", "Se borró todo el historial del grupo. Ya puedes subir tu chat de WhatsApp en limpio."));
}

export async function deleteGroupAction(slug: string, f: FormData) {
  const { user, ctx } = await requireGroup(slug);
  if (s(f, "confirmName").trim() !== ctx.name) redirect(withMsg(`/g/${slug}/members`, "e", "Escribe el nombre exacto del grupo para confirmar su eliminación."));
  await guarded(`/g/${slug}/members`, async () => groups.deleteGroup(await getDb(), user.id, ctx.groupId));
  redirect(withMsg("/onboarding", "m", "El grupo ha sido eliminado."));
}

export async function issueResetAction(slug: string, userId: string) {
  const { user, ctx } = await requireGroup(slug);
  const code = await guarded(`/g/${slug}/members`, async () => auth.issueResetCode(await getDb(), user.id, ctx.groupId, userId));
  redirect(withMsg(`/g/${slug}/members`, "m", `Código para entregar en persona (válido 30 minutos, un solo uso): ${code}`));
}

export async function updateMemberProfileAction(slug: string, f: FormData) {
  const { user } = await requireGroup(slug);
  const db = await getDb();
  const displayName = s(f, "displayName").trim();
  const color = s(f, "color").trim();
  const back = `/g/${slug}/members`;

  await guarded(back, async () => {
    if (displayName && displayName !== user.displayName) {
      await auth.updatePrefs(db, user.id, { displayName });
    }
    if (color && color.toLowerCase() !== user.avatarColor.toLowerCase()) {
      await auth.setColor(db, user.id, color);
    }
  });

  revalidatePath(`/g/${slug}`);
  revalidatePath(`/g/${slug}/members`);
  redirect(withMsg(back, "m", "Tu perfil en el club ha sido actualizado."));
}

// ---------- álbum ----------
export async function chooseAlbumAction(slug: string, cycleId: string, f: FormData) {
  const { user } = await requireGroup(slug);
  const db = await getDb();
  const coverUrl = s(f, "coverUrl").trim() || null;
  const palette = coverUrl ? await paletteFromUrl(coverUrl) : null;
  let tracklist: { n: number; title: string; lengthMs?: number | null }[] = s(f, "tracklist")
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean)
    .map((title, i) => ({ n: i + 1, title }));
  try {
    const tj = JSON.parse(s(f, "tracklistJson") || "null");
    if (Array.isArray(tj)) tracklist = tj.slice(0, 80).map((t: any, i: number) => ({ n: i + 1, title: String(t.title ?? "").slice(0, 300), lengthMs: Number.isFinite(t.lengthMs) ? Number(t.lengthMs) : null })).filter((t) => t.title);
  } catch { /* se queda con la lista escrita a mano */ }
  const back = `/g/${slug}/pick`;
  let country = s(f, "country").trim() || null;
  if (!country && s(f, "artist").trim()) {
    try { country = await artistCountry(s(f, "artist")); } catch { country = null; }
  }
  const targetDate = s(f, "targetDate");
  const targetTime = s(f, "targetTime");
  const customTarget = targetDate && targetTime ? cycles.limaToUtc(targetDate, targetTime) : null;
  await guarded(back, () =>
    cycles.chooseAlbum(db, user.id, cycleId, {
      title: s(f, "title"),
      artist: s(f, "artist"),
      releaseDate: s(f, "releaseDate") || null,
      country,
      deezerId: /^\d{1,15}$/.test(s(f, "deezerId")) ? s(f, "deezerId") : null,
      label: s(f, "label") || null,
      genres: s(f, "genres").split(",").map((g) => g.trim()).filter(Boolean),
      coverUrl,
      palette,
      mbid: s(f, "mbid") || null,
      edition: s(f, "edition") || null,
      tracklist,
      context: s(f, "context") || null,
      ytmUrl: s(f, "ytmUrl") || null,
      ytmConfirmed: f.get("ytmConfirmed") === "on",
      altLinks: [1, 2].map((i) => ({ label: s(f, `altLabel${i}`), url: s(f, `altUrl${i}`) })).filter((l) => l.url.trim()),
      source: s(f, "deezerId") ? "deezer" : s(f, "mbid") ? "musicbrainz" : "manual",
    }, customTarget),
  );
  // Trivia sin notas ajenas puede prepararse durante la escucha;
  // la ficha editorial y las interpretaciones esperan hasta la revelación.
  try {
    const { aiEnabled } = await import("@/lib/ai/budget");
    if (aiEnabled()) {
      const { after } = await import("next/server");
      after(async () => {
        const c = (await db.query<any>(`SELECT group_id, album_id FROM cycles WHERE id=$1`, [cycleId]))[0];
        if (!c?.album_id) return;
        const o = await import("@/lib/ai/oido");
        // El contenido de trivia debe ser factual; no usarlo para revelar reseñas ni notas.
        await o.aiInBackground(db, c.group_id, `trivia:${c.album_id}`, () => o.albumTrivia(db, user.id, c.album_id));
      });
    }
  } catch { /* se arma al abrir la ficha */ }
  redirect(`/g/${slug}`);
}

export async function updateAlbumCoverAction(slug: string, albumId: string, f: FormData) {
  const { user } = await requireGroup(slug);
  const coverUrl = s(f, "coverUrl").trim();
  const back = s(f, "back") || `/g/${slug}/album/${albumId}`;
  await guarded(back, async () => {
    if (!coverUrl) throw invalid("Debes ingresar una URL de imagen válida.");
    if (!/^https?:\/\/.+/i.test(coverUrl)) throw invalid("El enlace de la portada debe empezar con http:// o https://");
    const db = await getDb();
    const pal = await paletteFromUrl(coverUrl).catch(() => null);
    await cycles.updateAlbum(db, user.id, albumId, { coverUrl, palette: pal });
  });
  revalidatePath(`/g/${slug}`);
  revalidatePath(`/g/${slug}/archive`);
  revalidatePath(`/g/${slug}/album/${albumId}`);
  redirect(withMsg(back, "m", "Portada actualizada correctamente."));
}

export async function updateAlbumLinkAction(slug: string, albumId: string, f: FormData) {
  const { user } = await requireGroup(slug);
  const back = `/g/${slug}/album/${albumId}`;
  await guarded(back, async () =>
    cycles.updateAlbum(await getDb(), user.id, albumId, {
      ytmUrl: s(f, "ytmUrl") || null,
      ytmConfirmed: f.get("ytmConfirmed") === "on",
      altLinks: [1, 2].map((i) => ({ label: s(f, `altLabel${i}`), url: s(f, `altUrl${i}`) })).filter((l) => l.url.trim()),
    }),
  );
  redirect(withMsg(back, "m", "Enlaces actualizados."));
}

// ---------- reseñas ----------
export async function reviewAction(slug: string, cycleId: string, f: FormData) {
  const { user } = await requireGroup(slug);
  const db = await getDb();
  const back = `/g/${slug}/review`;
  const intent = s(f, "intent");
  await guarded(back, async () => {
    const body = s(f, "body");
    const quote = s(f, "quote").trim() || (intent === "submit" ? reviews.autoQuote(body) : null);
    const input = { body, rating: s(f, "rating") || null, quote, favTrack: s(f, "favTrack") || null, top: s(f, "top") || "[]" };
    if (intent === "submit") await reviews.submitReview(db, user.id, cycleId, input);
    else await reviews.saveDraft(db, user.id, cycleId, input);
  });
  redirect(withMsg(back, "m", intent === "submit" ? "Reseña enviada. Puedes editarla hasta la revelación." : "Borrador guardado."));
}

/**
 * Autoguardado SOLO del texto: conserva la nota y el top ya guardados, nunca marca "escuchado" y nunca toca
 * una reseña entregada (autosave=true). El borrador completo lo guarda ReviewAutoSave.
 */
export async function autoSaveDraftAction(slug: string, cycleId: string, body: string, quote?: string) {
  const { user } = await requireGroup(slug);
  const db = await getDb();
  const mine = await reviews.getMyReview(db, user.id, cycleId);
  if (mine.submitted) return { ok: true, savedAt: new Date().toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" }) };
  await reviews.saveDraft(db, user.id, cycleId, {
    body,
    quote: quote ? quote.trim() : null,
    rating: mine.rating ?? null,
    top: JSON.stringify(mine.top ?? []),
  }, true);
  return { ok: true, savedAt: new Date().toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" }) };
}

export async function addReevaluationAction(slug: string, cycleId: string, f: FormData) {
  const { user } = await requireGroup(slug);
  const back = `/g/${slug}/archive/${cycleId}`;
  await guarded(back, async () => reviews.addReevaluation(await getDb(), user.id, cycleId, s(f, "rating"), s(f, "note")));
  redirect(back);
}

// ---------- revelación ----------
export async function revealAction(slug: string, cycleId: string) {
  const { user } = await requireGroup(slug);
  const revealed = await guarded(`/g/${slug}`, async () => reveal.revealCycle(await getDb(), user.id, cycleId));
  // El Wrapped se anuncia con push una sola vez, sin retrasar la navegacion del propietario.
  if (!revealed.already) {
    try {
      const { after } = await import("next/server");
      after(async () => {
        const db = await getDb();
        const { activeMemberIds } = await import("@/lib/domain/groups");
        const { sendTo } = await import("@/lib/push");
        const members = await activeMemberIds(db, revealed.groupId);
        await Promise.allSettled(members.map((uid) => sendTo(db, uid, {
          title: "La revelacion ya esta aqui",
          body: "Tu grupo acaba de revelar el album. Abre Música para vivir el Wrapped.",
          url: `/g/${slug}/reveal/${cycleId}`,
          tag: `reveal-${cycleId}`,
        })));
      });
    } catch { /* El Wrapped funciona aunque los push no esten disponibles. */ }
  }
  try {
    const { aiEnabled } = await import("@/lib/ai/budget");
    if (aiEnabled()) {
      const { after } = await import("next/server");
      after(async () => {
        const db = await getDb();
        const { loadWrapped } = await import("@/lib/domain/wrapped");
        const w = await loadWrapped(db, cycleId, user.id);
        const o = await import("@/lib/ai/oido");
        await o.wrappedInBackground(db, user.id, cycleId, w.choque ? { a: w.choque.a.name, b: w.choque.b.name } : null);
        const g = (await db.query<any>(`SELECT group_id FROM cycles WHERE id=$1`, [cycleId]))[0];
        if (!g) return;
        await o.aiInBackground(db, g.group_id, `sum:${cycleId}`, () => o.summarize(db, user.id, cycleId));
        await o.aiInBackground(db, g.group_id, `wa:${cycleId}`, () => o.waMessage(db, user.id, cycleId));
      });
    }
  } catch { /* la escena se arma al abrir la revelación */ }
  await kickOido();
  redirect(`/g/${slug}/reveal/${cycleId}`);
}

export async function exceptionAction(slug: string, cycleId: string, userId: string, f: FormData) {
  const { user } = await requireGroup(slug);
  await guarded(`/g/${slug}`, async () => reveal.grantException(await getDb(), user.id, cycleId, userId, s(f, "reason")));
  redirect(`/g/${slug}`);
}

export async function revokeExceptionAction(slug: string, cycleId: string, userId: string) {
  const { user } = await requireGroup(slug);
  await guarded(`/g/${slug}`, async () => reveal.revokeException(await getDb(), user.id, cycleId, userId));
  redirect(`/g/${slug}`);
}

export async function commentAction(slug: string, cycleId: string, f: FormData) {
  const { user } = await requireGroup(slug);
  const back = `/g/${slug}/archive/${cycleId}`;
  await guarded(back, async () => reveal.addComment(await getDb(), user.id, cycleId, s(f, "body")));
  redirect(back);
}

export async function reactAction(slug: string, cycleId: string, reviewUserId: string, emoji: string) {
  const { user } = await requireGroup(slug);
  await guarded(`/g/${slug}/archive/${cycleId}`, async () => reveal.toggleReaction(await getDb(), user.id, cycleId, reviewUserId, emoji));
  redirect(`/g/${slug}/archive/${cycleId}`);
}

export async function toggleReactionOptimisticAction(slug: string, cycleId: string, reviewUserId: string, emoji: string) {
  const { user } = await requireGroup(slug);
  await reveal.toggleReaction(await getDb(), user.id, cycleId, reviewUserId, emoji);
  revalidatePath(`/g/${slug}/archive/${cycleId}`);
  return { ok: true };
}

export async function predictAction(slug: string, cycleId: string, f: FormData) {
  const { user } = await requireGroup(slug);
  const guess = Number(s(f, "guess"));
  const { savePrediction } = await import("@/lib/domain/predictions");
  await guarded(`/g/${slug}`, async () => savePrediction(await getDb(), user.id, cycleId, guess));
  revalidatePath(`/g/${slug}`);
  redirect(`/g/${slug}`);
}

export async function dismissNotificationsAction(slug: string) {
  const { user, ctx } = await requireGroup(slug);
  await (await getDb()).query(`UPDATE notifications SET read_at = now() WHERE user_id=$1 AND group_id=$2 AND read_at IS NULL`, [user.id, ctx.groupId]);
  redirect(`/g/${slug}`);
}

// ---------- Oído (IA) ----------
/** Lectura posterior al Wrapped, siempre autorizada dentro del dominio. */
export async function generateReviewReadingAction(slug: string, cycleId: string) {
  const { user, ctx } = await requireGroup(slug);
  const back = `/g/${slug}/archive/${cycleId}`;
  const db = await getDb();
  const own = await db.query(`SELECT 1 FROM cycles WHERE id=$1 AND group_id=$2`, [cycleId, ctx.groupId]);
  if (!own[0]) redirect(withMsg(`/g/${slug}/archive`, "e", "Ese ciclo no pertenece a este club."));
  const { generateReviewReading } = await import("@/lib/ai/reviewReading");
  await guarded(back, () => generateReviewReading(db, user.id, cycleId));
  revalidatePath(back);
  redirect(back + "#entre-lineas");
}

/** Lectura longitudinal por integrante; sin divulgar reseñas del ciclo vigente. */
export async function generateTrajectoryAction(slug: string, memberId: string) {
  const { user, ctx } = await requireGroup(slug);
  const back = `/g/${slug}/perfiles/${memberId}`;
  if (!/^[0-9a-f-]{36}$/i.test(memberId)) redirect(`/g/${slug}/perfiles`);
  const { generateTrajectoryReading } = await import("@/lib/ai/trajectory");
  const db = await getDb();
  await guarded(back, () => generateTrajectoryReading(db, user.id, ctx.groupId, memberId));
  revalidatePath(back);
  redirect(back + "#evolucion-oido");
}

export async function oidoSummaryAction(slug: string, cycleId: string) {
  const { user } = await requireGroup(slug);
  const back = `/g/${slug}/ai?tab=sum&c=${cycleId}`;
  const { summarize } = await import("@/lib/ai/oido");
  await guarded(back, async () => summarize(await getDb(), user.id, cycleId));
  redirect(back);
}
export async function oidoAskAction(slug: string, f: FormData) {
  const { user, ctx } = await requireGroup(slug);
  const back = `/g/${slug}/ai?tab=chat`;
  const { ask } = await import("@/lib/ai/oido");
  await guarded(back, async () => ask(await getDb(), user.id, ctx.groupId, s(f, "q")));
  redirect(back);
}
export async function oidoRecsAction(slug: string) {
  const { user, ctx } = await requireGroup(slug);
  const back = `/g/${slug}/ai?tab=rec`;
  const { recommend } = await import("@/lib/ai/oido");
  await guarded(back, async () => recommend(await getDb(), user.id, ctx.groupId));
  redirect(back);
}

export async function setTargetAction(slug: string, cycleId: string, f: FormData) {
  const { user } = await requireGroup(slug);
  const back = `/g/${slug}`;
  const nowLima = new Date(Date.now() - 5 * 3600_000);
  const addDaysLima = (days: number) => {
    const d = new Date(nowLima.getTime() + days * 86_400_000);
    return d.toISOString().slice(0, 10);
  };
  let when: Date | null = null;
  const preset = s(f, "preset");
  if (preset === "tonight") {
    when = cycles.limaToUtc(addDaysLima(0), "22:00");
  } else if (preset === "tomorrow") {
    when = cycles.limaToUtc(addDaysLima(1), "22:00");
  } else if (preset === "plus_2d") {
    when = cycles.limaToUtc(addDaysLima(2), "22:00");
  } else if (preset === "plus_7d") {
    when = cycles.limaToUtc(addDaysLima(7), "22:00");
  } else if (preset === "next_saturday") {
    const dayOfWeek = nowLima.getUTCDay();
    const daysUntilSaturday = (6 - dayOfWeek + 7) % 7 || 7;
    when = cycles.limaToUtc(addDaysLima(daysUntilSaturday), "22:00");
  } else {
    when = cycles.limaToUtc(s(f, "date"), s(f, "time"));
  }
  await guarded(back, async () => {
    if (!when) throw new DomainError("INVALID", "Pon una fecha y una hora válidas.");
    await cycles.setTarget(await getDb(), user.id, cycleId, when);
  });
  redirect(withMsg(back, "m", "Listo, hora de cierre actualizada."));
}

export async function reassignReviewAction(slug: string, cycleId: string, fromUserId: string, f: FormData) {
  const { user } = await requireGroup(slug);
  const toUserId = s(f, "toUserId");
  const back = `/g/${slug}/archive/${cycleId}`;
  await guarded(back, async () => reviews.reassignReview(await getDb(), user.id, cycleId, fromUserId, toUserId));
  revalidatePath(back);
  redirect(withMsg(back, "m", "Reseña reasignada correctamente."));
}

/** Corrección histórica auditada de una nota importada mal leída. El texto original no cambia. */
export async function correctImportedRatingAction(slug: string, cycleId: string, userId: string, f: FormData) {
  const { user } = await requireGroup(slug);
  const back = `/g/${slug}/archive/${cycleId}`;
  if (!/^[0-9a-f-]{36}$/i.test(cycleId) || !/^[0-9a-f-]{36}$/i.test(userId)) redirect(`/g/${slug}/archive`);
  const r = await guarded(back, async () => reviews.correctImportedRating(await getDb(), user.id, cycleId, userId, s(f, "rating"), s(f, "reason")));
  revalidatePath(back);
  revalidatePath(`/g/${slug}/archive`);
  revalidatePath(`/g/${slug}/stats`);
  redirect(withMsg(back, "m", `Nota corregida de ${r.previous} a ${r.rating}. Media, rankings y Wrapped ya usan la nota corregida.`));
}

export async function assignOrphanReviewAction(slug: string, cycleId: string, f: FormData) {
  const { user } = await requireGroup(slug);
  const toUserId = s(f, "toUserId");
  const body = s(f, "body");
  const rating = Number(s(f, "rating"));
  const favTrack = s(f, "favTrack") || null;
  let top: string[] = [];
  try { top = JSON.parse(s(f, "top") || "[]"); } catch { top = []; }
  const back = `/g/${slug}/archive/${cycleId}`;
  await guarded(back, async () => reviews.assignOrphanReview(await getDb(), user.id, cycleId, toUserId, { body, rating, favTrack, top }));
  revalidatePath(back);
  redirect(withMsg(back, "m", "Reseña huérfana asignada al miembro."));
}
export async function albumStoryAction(slug: string, albumId: string) {
  const { user } = await requireGroup(slug);
  const back = `/g/${slug}/album/${albumId}`;
  const { albumStory } = await import("@/lib/ai/oido");
  await guarded(back, async () => albumStory(await getDb(), user.id, albumId));
  redirect(back + "#historia");
}
export async function lateReviewAction(slug: string, cycleId: string, f: FormData) {
  const { user } = await requireGroup(slug);
  const back = `/g/${slug}/archive/${cycleId}`;
  await guarded(back, async () => reviews.submitLateReview(await getDb(), user.id, cycleId, { body: s(f, "body"), rating: s(f, "rating") || null, top: s(f, "top") || "[]" }));
  redirect(withMsg(back, "m", "Listo, tu reseña ya está con las demás."));
}

// ---------- importador del chat ----------
export async function importMappingAction(slug: string, f: FormData) {
  const { user, ctx } = await requireGroup(slug);
  const back = `/g/${slug}/import`;
  const { updateDraft } = await import("@/lib/domain/importer");
  const members = await groups.listMembers(await getDb(), ctx.groupId);
  await guarded(back, async () => updateDraft(await getDb(), user.id, ctx.groupId, (d) => {
    for (const p of d.people) {
      const v = s(f, `map:${p.name}`);
      d.mapping[p.name] = members.some((m) => m.user_id === v) ? v : null;
    }
  }));
  redirect(withMsg(back, "m", "Guardé quién es quién."));
}
export async function importEditAction(slug: string, key: string, f: FormData) {
  const { user, ctx } = await requireGroup(slug);
  const back = `/g/${slug}/import#${key}`;
  const { updateDraft } = await import("@/lib/domain/importer");
  await guarded(back, async () => updateDraft(await getDb(), user.id, ctx.groupId, (d) => {
    const c = d.cycles.find((x) => x.key === key);
    if (!c) return;
    c.title = s(f, "title").trim().slice(0, 200);
    c.artist = s(f, "artist").trim().slice(0, 200);
    c.picker = s(f, "picker") || c.picker;
    c.isOpen = f.get("isOpen") === "on";
    const y = s(f, "ytm").trim();
    let accepted: string | null = null;
    try {
      const u = new URL(y);
      const allowed = ["music.youtube.com", "open.spotify.com", "music.apple.com", "www.deezer.com", "deezer.com", "www.youtube.com", "youtube.com"];
      if (u.protocol === "https:" && (allowed.includes(u.hostname) || (u.hostname.endsWith(".bandcamp.com") && u.hostname.length > ".bandcamp.com".length))) {
        u.searchParams.delete("si");
        accepted = u.toString();
      }
    } catch { /* enlace vacío o no válido */ }
    c.ytm = accepted;
    if (/^\d{4}-\d{2}-\d{2}$/.test(s(f, "date"))) c.date = s(f, "date");
    c.reviews.forEach((r, i) => {
      const raw = s(f, `rating:${i}`).replace(",", ".");
      const v = Number(raw);
      if (raw && (!Number.isFinite(v) || v < 1 || v > 10 || !Number.isInteger(v * 2))) throw invalid(`Nota de ${r.who}: debe ser del 1 al 10 en medios puntos.`);
      const choice = s(f, `ratingChoice:${i}`);
      if (r.needsRatingReview && choice && choice !== "manual") {
        const selected = r.ratingOptions?.find(o => String(o.messageId) === choice);
        if (!selected) throw invalid(`Evidencia de nota no válida para ${r.who}.`);
        r.rating = selected.rating;
        r.ratingRaw = selected.raw;
        r.ratingMessageId = selected.messageId;
        r.needsRatingReview = false;
      } else if (r.needsRatingReview && choice !== "manual") {
        r.rating = null;
      } else {
        r.rating = raw ? v : null;
        r.ratingMessageId = null;
        r.needsRatingReview = false;
      }
      r.include = f.get(`include:${i}`) === "on";
      r.top = s(f, `top:${i}`).split("|").map((x) => x.trim()).filter(Boolean).slice(0, 20);
    });
    if (s(f, "skip") === "1") c.status = "skipped";
    if (s(f, "restore") === "1") { c.status = "pending"; c.note = undefined; }
  }));
  redirect(back.replace(/#.*/, "") + `?m=${encodeURIComponent("Cambios guardados.")}#${key}`);
}
export async function importApproveAction(slug: string, key: string, f: FormData) {
  const { user, ctx } = await requireGroup(slug);
  const back = `/g/${slug}/import`;
  const { approveCycle } = await import("@/lib/domain/importer");
  const { findAlbum } = await import("@/lib/music/deezer");
  const { findOriginalCover } = await import("@/lib/music/covers");
  let note = "";
  await guarded(back, async () => {
    note = await approveCycle(await getDb(), user.id, ctx.groupId, key,
      { findAlbum, fallbackAlbum: findOriginalCover, palette: paletteFromUrl },
      { addMissing: f.get("addMissing") === "on", replaceImported: f.get("replaceImported") === "on" });
  });
  await kickOido();
  redirect(withMsg(back, "m", `Importado: ${note}`) + `#${key}`);
}
export async function importDiscardAction(slug: string) {
  const { user, ctx } = await requireGroup(slug);
  const { discardDraft } = await import("@/lib/domain/importer");
  await guarded(`/g/${slug}/import`, async () => discardDraft(await getDb(), user.id, ctx.groupId));
  redirect(`/g/${slug}/import`);
}
/** Aportar una fuente PUBLICA al dossier sin reescribir los datos historicos del club. */
export async function addAlbumSourceAction(slug: string, albumId: string, f: FormData) {
  const { user, ctx } = await requireGroup(slug);
  const back = `/g/${slug}/album/${albumId}?tab=historia`;
  const { addSourceLink } = await import("@/lib/ai/research");
  await guarded(back, async () => addSourceLink(await getDb(), user.id, ctx.groupId, albumId, s(f, "sourceUrl")));
  revalidatePath(`/g/${slug}/album/${albumId}`);
  await kickOido();
  redirect(withMsg(back, "m", "Fuente incorporada. Oído vuelve a investigar en segundo plano."));
}

export async function refreshAlbumResearchAction(slug: string, albumId: string) {
  const { user, ctx } = await requireGroup(slug);
  const back = `/g/${slug}/album/${albumId}?tab=historia`;
  const { refreshResearch } = await import("@/lib/ai/research");
  await guarded(back, async () => refreshResearch(await getDb(), user.id, ctx.groupId, albumId));
  revalidatePath(`/g/${slug}/album/${albumId}`);
  await kickOido();
  redirect(withMsg(back, "m", "Oído busca nuevas fuentes en segundo plano. Tus reseñas y puntuaciones no cambian."));
}

export async function albumStoryResetAction(slug: string, albumId: string) {
  const { user } = await requireGroup(slug);
  const back = `/g/${slug}/album/${albumId}`;
  const { albumStory } = await import("@/lib/ai/oido");
  await guarded(back, async () => albumStory(await getDb(), user.id, albumId, { force: true }));
  redirect(back + "#historia");
}
export async function triviaAction(slug: string, albumId: string) {
  const { user } = await requireGroup(slug);
  const back = `/g/${slug}/ai?tab=play`;
  const { albumTrivia } = await import("@/lib/ai/oido");
  await guarded(back, async () => albumTrivia(await getDb(), user.id, albumId));
  redirect(back + "#trivia");
}
export async function waMessageAction(slug: string, cycleId: string) {
  const { user } = await requireGroup(slug);
  const back = `/g/${slug}/archive/${cycleId}`;
  const { waMessage } = await import("@/lib/ai/oido");
  await guarded(back, async () => waMessage(await getDb(), user.id, cycleId));
  redirect(back + "#wa");
}

/** Corregir evidencia omitida antes o después de importar, con auditoría. */
export async function importLinkEvidenceAction(slug: string, f: FormData) {
  const { user, ctx } = await requireGroup(slug);
  const back = `/g/${slug}/import`;
  const messageId = Number(s(f, 'messageId'));
  const target = s(f, 'target');
  const splitAt = target.lastIndexOf('|');
  const cycleKey = splitAt < 0 ? '' : target.slice(0, splitAt);
  const reviewIndex = Number(splitAt < 0 ? NaN : target.slice(splitAt + 1));
  if (!Number.isSafeInteger(messageId) || !Number.isSafeInteger(reviewIndex)) redirect(withMsg(back, 'e', 'Identificador inválido.'));
  const { linkUnresolvedRating } = await import('@/lib/domain/importer');
  await guarded(back, async () => linkUnresolvedRating(await getDb(), user.id, ctx.groupId, messageId, cycleKey, reviewIndex));
  revalidatePath(back);
  redirect(withMsg(back, 'm', 'Evidencia vinculada y cambio auditado.'));
}
