import { describe, expect, it } from "vitest";
import { verifyTrajectoryObservations } from "@/lib/ai/trajectoryCore";
import type { TrajectoryEntry } from "@/lib/domain/memberTrajectory";

const samples: TrajectoryEntry[] = [
  { cycleId: "old", ordinal: 1, albumTitle: "Disco A", artist: "A", coverUrl: null, revealedAt: "2026-01-01T00:00:00.000Z", rating: 8, body: "Me gusta la producción áspera y las guitarras saturadas." },
  { cycleId: "new", ordinal: 2, albumTitle: "Disco B", artist: "B", coverUrl: null, revealedAt: "2026-02-01T00:00:00.000Z", rating: 8.5, body: "Las guitarras saturadas me siguen gustando, aunque esta mezcla es más limpia." },
];

describe("Trayectorias musicales: evidencia literal y dos momentos históricos", () => {
  const valid = {
    titulo: "Atención a las guitarras",
    lectura: "En estas reseñas parece interesarle la textura de las guitarras.",
    evidencias: [{ ciclo: "old", cita: "las guitarras saturadas" }, { ciclo: "new", cita: "Las guitarras saturadas me siguen gustando" }],
  };
  it("acepta solo pruebas de dos ciclos diferentes", () => {
    expect(verifyTrajectoryObservations([valid], samples)).toHaveLength(1);
    expect(verifyTrajectoryObservations([{ ...valid, evidencias: [valid.evidencias[0], valid.evidencias[0]] }], samples)).toHaveLength(0);
  });
  it("rechaza citas inventadas y ciclos de otros grupos", () => {
    expect(verifyTrajectoryObservations([{ ...valid, evidencias: [valid.evidencias[0], { ciclo: "extranjero", cita: valid.evidencias[1].cita }] }], samples)).toHaveLength(0);
    expect(verifyTrajectoryObservations([{ ...valid, evidencias: [valid.evidencias[0], { ciclo: "new", cita: "Me gustó mucho el piano" }] }], samples)).toHaveLength(0);
  });
  it("no acepta una observación sin explicación ni citas suficientemente largas", () => {
    expect(verifyTrajectoryObservations([{ ...valid, lectura: "" }], samples)).toHaveLength(0);
    expect(verifyTrajectoryObservations([{ ...valid, evidencias: [{ ciclo: "old", cita: "guitarras" }, valid.evidencias[1]] }], samples)).toHaveLength(0);
  });
  it("limita el número de tendencias y preserva el nombre del álbum desde la base", () => {
    const obs = verifyTrajectoryObservations([valid, ...[1, 2, 3, 4].map((x) => ({ ...valid, titulo: `Idea ${x}` }))], samples);
    expect(obs).toHaveLength(3);
    expect(obs[0].evidence[0]).toMatchObject({ albumTitle: "Disco A", cycleId: "old" });
  });
});
