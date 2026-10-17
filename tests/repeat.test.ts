import { describe, expect, it } from "vitest";
import { normKey, repeatReason, type PastAlbum } from "../src/lib/domain/cycles";

const past: PastAlbum[] = [
  { title: "Bloom", artist: "Beach House", ordinal: 1, titleKey: normKey("Bloom"), artistKey: normKey("Beach House") },
  { title: "Kid A", artist: "Radiohead", ordinal: 3, titleKey: normKey("Kid A"), artistKey: normKey("Radiohead") },
];

describe("reglas de repetición", () => {
  it("normaliza tildes, mayúsculas, signos y artículos", () => {
    expect(normKey("The Beach House")).toBe(normKey("beach house"));
    expect(normKey("Canción (Remastered 2011)")).toBe("cancion");
  });
  it("bloquea un álbum ya escuchado, aunque cambie la escritura", () => {
    expect(repeatReason(past, 12, "BLOOM", "beach house")).toMatch(/ciclo 1/);
  });
  it("bloquea al mismo artista antes de 8 ciclos y lo permite después", () => {
    expect(repeatReason(past, 6, "OK Computer", "Radiohead")).toMatch(/desde el ciclo 11/);
    expect(repeatReason(past, 11, "OK Computer", "Radiohead")).toBeNull();
  });
  it("deja pasar lo nuevo", () => {
    expect(repeatReason(past, 4, "Blue", "Joni Mitchell")).toBeNull();
  });
});
