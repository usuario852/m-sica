/**
 * Datos de DEMOSTRACIÓN. Todo es ficticio: usuarios, álbumes, artistas y reseñas (marcados is_fixture).
 * Uso: npx tsx scripts/seed.ts   (usa PGLITE_DIR o DATABASE_URL como la app)
 */
import sharp from "sharp";
import { getDb } from "../src/lib/db";
import { register } from "../src/lib/domain/auth";
import { createGroup, currentInvite, decideJoin, requestJoin } from "../src/lib/domain/groups";
import { chooseAlbum, ensureOpenCycle } from "../src/lib/domain/cycles";
import { setListened, submitReview } from "../src/lib/domain/reviews";
import { revealCycle } from "../src/lib/domain/reveal";
import { fixtureCoverSvg } from "../src/lib/fixtureCover";
import { paletteFromBuffer } from "../src/lib/palette";

const PASSWORD = "demo-demo-1234";
const USERS = [["demo_ana", "Ana"], ["demo_beto", "Beto"], ["demo_caro", "Caro"], ["demo_dani", "Dani"]] as const;

const ALBUMS = [
  { seed: "mareas-largas", title: "Mareas Largas", artist: "Neón Sur (ficticio)", date: "2016-03-11", genres: ["Synth-pop", "Dream pop"], country: "PE" },
  { seed: "casa-de-sal", title: "Casa de Sal", artist: "Los Faroles Rotos (ficticio)", date: "1994-09-02", genres: ["Rock alternativo"], country: "AR" },
  { seed: "yoru-no-chizu", title: "夜の地図", artist: "青いラジオ (ficticio)", date: "2021-06-18", genres: ["City pop", "Ambient"], country: "JP" },
  { seed: "ceniza-y-oro", title: "Ceniza y Oro", artist: "Valeria Montes Cuarteto (ficticio)", date: "1977-11-05", genres: ["Jazz", "Bossa nova"], country: "BR" },
  { seed: "static-bloom", title: "Static Bloom", artist: "Glass Harbour (ficticio)", date: "2009-04-21", genres: ["Shoegaze", "Post-rock"], country: "GB" },
  { seed: "lunes-en-ruinas", title: "Lunes en Ruinas", artist: "Pequeño Cosmos (ficticio)", date: "2003-02-14", genres: ["Hip hop", "Rock alternativo"], country: "CL" },
  { seed: "ocho-pisos", title: "Ocho Pisos", artist: "Tía Marlene (ficticio)", date: "2018-10-26", genres: ["Cumbia", "Psicodelia"], country: "PE" },
];

const REVIEWS = [
  "Un disco que se deja escuchar de punta a punta; la producción es cálida y los coros se quedan pegados.",
  "Me costó entrar, pero a partir de la cuarta canción todo encaja. La segunda mitad es lo mejor.",
  "Demasiado largo para lo que dice. Hay ideas buenas, pero se repiten.",
  "Sorpresa de la temporada: arreglos cuidados, letras con humor y una batería enorme.",
];

async function coverFor(seed: string) {
  const svg = fixtureCoverSvg(seed);
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return { url: `/api/cover/${seed}`, palette: await paletteFromBuffer(png) };
}

async function main() {
  const db = await getDb();
  const exists = await db.query(`SELECT 1 FROM users WHERE username = 'demo_ana'`);
  if (exists[0]) {
    console.log("Los datos de demostración ya existen. Borra .data/pglite para reiniciar.");
    return;
  }
  const ids: string[] = [];
  for (const [u, n] of USERS) ids.push(await register(db, { username: u, displayName: n, password: PASSWORD }));
  const g = await createGroup(db, ids[0], "Club Demo (ficticio)");
  const code = (await currentInvite(db, ids[0], g.id))!;
  for (const id of ids.slice(1)) {
    await requestJoin(db, id, code);
    await decideJoin(db, ids[0], g.id, id, true);
  }
  const DAY = 86_400_000;
  const now = Date.now();
  for (let i = 0; i < ALBUMS.length; i++) {
    const a = ALBUMS[i];
    const cyc = await ensureOpenCycle(db, g.id, new Date(now - (ALBUMS.length - i + 1) * 7 * DAY));
    const picker = cyc.picker_id;
    const { url, palette } = await coverFor(a.seed);
    const isLast = i === ALBUMS.length - 1;
    await chooseAlbum(db, picker, cyc.id, {
      title: a.title, artist: a.artist, releaseDate: a.date, genres: a.genres, country: a.country,
      coverUrl: url, palette, isFixture: true, source: "fixture",
      tracklist: Array.from({ length: 8 }, (_, k) => ({ n: k + 1, title: `Pista ${k + 1} (ficticia)` })),
      context: "Álbum ficticio para demostración.",
    });
    const submitters = isLast ? ids.slice(0, 2) : ids;
    for (const [k, uid] of submitters.entries()) {
      await setListened(db, uid, cyc.id, true);
      const rating = Math.max(1, Math.min(10, 5 + ((i * 3 + k * 2) % 6)));
      const body = REVIEWS[(i + k) % REVIEWS.length];
      await submitReview(db, uid, cyc.id, { body, rating, quote: k % 2 === 0 ? body.split(";")[0].split(".")[0] : null });
    }
    if (!isLast) {
      const when = new Date(now - (ALBUMS.length - i) * 7 * DAY);
      await revealCycle(db, ids[0], cyc.id, when);
      await db.query(`UPDATE cycles SET starts_at=$2, target_at=$3 WHERE id=$1`, [cyc.id, new Date(when.getTime() - 6 * DAY), when]);
    }
  }
  console.log(`Listo. Usuarios: ${USERS.map(([u]) => u).join(", ")} · contraseña: ${PASSWORD} · grupo: /g/${g.slug}`);
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
