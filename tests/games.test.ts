import { describe, it, expect } from "vitest";
import { monthAwards, duel, whoWrote, type Row } from "@/lib/domain/games";

describe("monthAwards", () => {
  const baseRows: Row[] = [
    {
      cycleId: "c1",
      title: "Abbey Road",
      artist: "The Beatles",
      cover: null,
      revealedAt: new Date("2026-03-10T12:00:00Z"),
      userId: "u1",
      name: "Andrés",
      color: "#3A5BFF",
      rating: 9,
      body: "Un disco perfecto de principio a fin, una obra maestra que redefine el pop.",
      quote: "Un disco perfecto.",
    },
    {
      cycleId: "c1",
      title: "Abbey Road",
      artist: "The Beatles",
      cover: null,
      revealedAt: new Date("2026-03-10T12:00:00Z"),
      userId: "u2",
      name: "Valeria",
      color: "#F2542D",
      rating: 9.5,
      body: "La mejor cara B de toda la historia del rock and roll.",
      quote: "La mejor cara B.",
    },
    {
      cycleId: "c2",
      title: "Metal Machine Music",
      artist: "Lou Reed",
      cover: null,
      revealedAt: new Date("2026-03-20T12:00:00Z"),
      userId: "u1",
      name: "Andrés",
      color: "#3A5BFF",
      rating: 2,
      body: "Inaudible ruido insoportable que no puedo recomendar.",
      quote: "Inaudible ruido.",
    },
    {
      cycleId: "c2",
      title: "Metal Machine Music",
      artist: "Lou Reed",
      cover: null,
      revealedAt: new Date("2026-03-20T12:00:00Z"),
      userId: "u2",
      name: "Valeria",
      color: "#F2542D",
      rating: 9,
      body: "Vanguardia pura y noise de altísimo nivel conceptual.",
      quote: "Vanguardia pura.",
    },
  ];

  it("calculates member awards and detects polarizing & consensus albums", () => {
    const res = monthAwards(baseRows);
    expect(res).not.toBeNull();
    expect(res?.awards.length).toBeGreaterThanOrEqual(4);

    // Hard reviewer: Andrés (avg = (9 + 2)/2 = 5.5) vs Valeria (avg = (9.5 + 9)/2 = 9.25)
    const hard = res?.awards.find((a) => a.title === "El más duro");
    expect(hard?.who).toBe("Andrés");

    const fan = res?.awards.find((a) => a.title === "El más fan");
    expect(fan?.who).toBe("Valeria");

    // Consensus album: Abbey Road has ratings 9 and 9.5 (variance ~ 0.06)
    const consensus = res?.awards.find((a) => a.title === "Mayor consenso de la tribu");
    expect(consensus?.who).toBe("Abbey Road");

    // Polarizing album: Metal Machine Music has ratings 2 and 9 (stdDev = 3.5)
    const polarizing = res?.awards.find((a) => a.title === "El disco más polarizante");
    expect(polarizing?.who).toBe("Metal Machine Music");
  });
});

describe("duel", () => {
  const rows: Row[] = [
    {
      cycleId: "c1",
      title: "OK Computer",
      artist: "Radiohead",
      cover: null,
      revealedAt: new Date("2026-02-01T12:00:00Z"),
      userId: "u1",
      name: "Lucas",
      color: "#3A5BFF",
      rating: 10,
      body: "Increíble disco.",
      quote: "Increíble.",
    },
    {
      cycleId: "c1",
      title: "OK Computer",
      artist: "Radiohead",
      cover: null,
      revealedAt: new Date("2026-02-01T12:00:00Z"),
      userId: "u2",
      name: "Camila",
      color: "#F2542D",
      rating: 5,
      body: "Sobrevalorado.",
      quote: "Sobrevalorado.",
    },
  ];

  it("calculates head-to-head clash between two users", () => {
    const d = duel(rows, "u1", "u2");
    expect(d).not.toBeNull();
    expect(d?.shared).toBe(1);
    expect(d?.avgGap).toBe(5);
    expect(d?.clash?.title).toBe("OK Computer");
  });
});
