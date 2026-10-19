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
  it("muestra etiqueta informativa de repetición como curiosidad histórica", () => {
    expect(repeatReason(past, 12, "BLOOM", "beach house")).toBe("Ya se escuchó en la semana 1");
    expect(repeatReason(past, 4, "OK Computer", "Radiohead")).toContain("Radiohead ya sonó en la semana 3");
    expect(repeatReason(past, 5, "Blue", "Joni Mitchell")).toBeNull();
  });
});
