import { describe, it, expect } from "vitest";
import { computeBadges, type RawReviewRecord } from "@/lib/domain/badges";

describe("computeBadges", () => {
  const members = [
    { id: "u1", name: "Carlos", color: "#3A5BFF", role: "owner" },
    { id: "u2", name: "Elena", color: "#F2542D", role: "member" },
    { id: "u3", name: "Mateo", color: "#17A864", role: "member" },
  ];

  it("handles empty reviews cleanly with zeroed stats and no badges", () => {
    const stats = computeBadges(members, []);
    expect(stats.size).toBe(3);
    expect(stats.get("u1")?.reviewsCount).toBe(0);
    expect(stats.get("u1")?.badges).toEqual([]);
  });

  it("correctly calculates average given, received and assigns hard/generous/sniper badges", () => {
    const records: RawReviewRecord[] = [
      // Cycle 1: picker u1 (Carlos). Ratings: Carlos 8, Elena 9, Mateo 4 -> mean 7.0
      { cycleId: "c1", pickerId: "u1", userId: "u1", rating: 8, body: "Buen disco", submittedAt: "2026-01-01T10:00:00Z" },
      { cycleId: "c1", pickerId: "u1", userId: "u2", rating: 9, body: "Increible obra de arte", submittedAt: "2026-01-01T11:00:00Z" },
      { cycleId: "c1", pickerId: "u1", userId: "u3", rating: 4, body: "No me gusto", submittedAt: "2026-01-01T12:00:00Z" },

      // Cycle 2: picker u2 (Elena). Ratings: Carlos 7, Elena 10, Mateo 5 -> mean 7.33
      { cycleId: "c2", pickerId: "u2", userId: "u1", rating: 7, body: "Sólido", submittedAt: "2026-01-08T10:00:00Z" },
      { cycleId: "c2", pickerId: "u2", userId: "u2", rating: 10, body: "Maravilla sonora magistral", submittedAt: "2026-01-08T09:00:00Z" },
      { cycleId: "c2", pickerId: "u2", userId: "u3", rating: 5, body: "Regular", submittedAt: "2026-01-08T14:00:00Z" },
    ];

    const stats = computeBadges(members, records);

    // Mateo (u3) gave 4 and 5 (avg 4.5) -> Lowest -> Crítico Exigente
    const mateo = stats.get("u3");
    expect(mateo?.avgGiven).toBe(4.5);
    expect(mateo?.badges.some((b) => b.id === "hard")).toBe(true);

    // Elena (u2) gave 9 and 10 (avg 9.5) -> Highest -> Corazón Dulce
    const elena = stats.get("u2");
    expect(elena?.avgGiven).toBe(9.5);
    expect(elena?.badges.some((b) => b.id === "generous")).toBe(true);

    // Carlos (u1) gave 8 and 7 -> Distance to means: |8-7|=1, |7-7.33|=0.33 -> avg ~0.67 -> Sniper!
    const carlos = stats.get("u1");
    expect(carlos?.badges.some((b) => b.id === "sniper")).toBe(true);
  });

  it("awards punctual badge when a member has 3 or more on-time reviews and zero late reviews", () => {
    const records: RawReviewRecord[] = [
      { cycleId: "c1", pickerId: "u1", userId: "u1", rating: 8, body: "Buena", submittedAt: "2026-01-01T10:00:00Z", late: false },
      { cycleId: "c2", pickerId: "u2", userId: "u1", rating: 8, body: "Buena", submittedAt: "2026-01-08T10:00:00Z", late: false },
      { cycleId: "c3", pickerId: "u3", userId: "u1", rating: 8, body: "Buena", submittedAt: "2026-01-15T10:00:00Z", late: false },
      { cycleId: "c1", pickerId: "u1", userId: "u2", rating: 8, body: "Tarde", submittedAt: "2026-01-01T10:00:00Z", late: true },
      { cycleId: "c2", pickerId: "u2", userId: "u2", rating: 8, body: "Buena", submittedAt: "2026-01-08T10:00:00Z", late: false },
      { cycleId: "c3", pickerId: "u3", userId: "u2", rating: 8, body: "Buena", submittedAt: "2026-01-15T10:00:00Z", late: false },
    ];
    const stats = computeBadges(members, records);
    expect(stats.get("u1")?.badges.some((b) => b.id === "punctual")).toBe(true);
    expect(stats.get("u2")?.badges.some((b) => b.id === "punctual")).toBe(false);
  });
});
