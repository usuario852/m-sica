import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { publicSourceUrl, toolSources, verifiedFindings } from "@/lib/ai/research";

const SEARCH_OUTPUT = [
  { type: "web_search_call", action: { sources: [
    { url: "https://label.example.com/releases/a", title: "Label: A" },
    { url: "https://magazine.example.org/reviews/a", title: "Review of A" },
  ] } },
  { type: "message", content: [{ type: "output_text", annotations: [
    { type: "url_citation", url: "https://label.example.com/releases/a", title: "Label: A" },
  ] }] },
];

describe("investigacion musical con fuentes comprobables", () => {
  it("acepta solo enlaces publicos https sin credenciales ni hosts internos", () => {
    expect(publicSourceUrl("https://artist.bandcamp.com/album/rare-record")).toBe("https://artist.bandcamp.com/album/rare-record");
    expect(verifiedFindings([{ dato: "El disco se publico en una edicion muy limitada.", categoria: "contexto", source_url: "https://catalog.example.org/album?id=2" }], [{ title: "Otro disco", origin: "web", url: "https://catalog.example.org/album?id=1" }])).toHaveLength(0);
    for (const bad of ["javascript:alert(1)", "http://example.com", "https://127.0.0.1/path", "https://localhost/test", "https://name:secret@music.example.com", "https://[::1]/admin", "https://192.168.1.1/path"]) {
      expect(publicSourceUrl(bad)).toBeNull();
    }
  });
  it("no acepta como respaldo un enlace inventado por el modelo", () => {
    const sources = toolSources(SEARCH_OUTPUT);
    expect(sources).toHaveLength(2);
    expect(verifiedFindings([
      { dato: "El disco fue producido en el estudio del sello independiente.", categoria: "grabacion", source_url: "https://label.example.com/releases/a" },
      { dato: "La prensa local reseño favorablemente el lanzamiento del disco.", categoria: "recepcion", source_url: "https://unverified.example.com/article" },
      { dato: "El album gano un premio inexistente", categoria: "premios", source_url: "https://magazine.example.org/reviews/a" },
    ], sources)).toEqual([
      { fact: "El disco fue producido en el estudio del sello independiente.", kind: "grabacion", sourceUrl: "https://label.example.com/releases/a", sourceTitle: "Label: A" },
    ]);
  });
  it("no trata como verificados los enlaces que solo introdujo el propietario", () => {
    expect(verifiedFindings([{ dato: "Un disco oscuro de 2020 tiene un productor famoso.", categoria: "grabacion", source_url: "https://unknown.example.com" }], [])).toHaveLength(0);
  });
});

describe("atlas de conexiones con procedencia", () => {
  it("descarta relaciones sin fuentes web, inventadas, repetidas o auto-referenciales", async () => {
    const { verifiedConnections } = await import("@/lib/ai/research");
    const sources = toolSources(SEARCH_OUTPUT);
    const connections = verifiedConnections([
      { artista: "Banda A", tipo: "influencia_recibida", explicacion: "El grupo cita a Banda A como inspiracion en la entrevista.", source_url: "https://label.example.com/releases/a" },
      { artista: "Banda A", tipo: "influencia_recibida", explicacion: "La misma relacion aparecio varias veces en una fuente.", source_url: "https://label.example.com/releases/a" },
      { artista: "Beach House", tipo: "influencia_ejercida", explicacion: "No debe ser una conexion hacia el mismo artista.", source_url: "https://label.example.com/releases/a" },
      { artista: "Banda B", tipo: "produccion", explicacion: "Esto no puede apoyarse en un enlace no recuperado.", source_url: "https://inventada.example.com" },
      { artista: "Banda C", tipo: "influencia_confirmada", explicacion: "Esta categoria no existe y debe rechazarse.", source_url: "https://label.example.com/releases/a" },
    ], sources, "Beach House");
    expect(connections).toEqual([{ artist: "Banda A", kind: "influencia_recibida", detail: "El grupo cita a Banda A como inspiracion en la entrevista.", sourceUrl: "https://label.example.com/releases/a", sourceTitle: "Label: A" }]);
  });
});

describe("control de acceso a la cache de Oido", () => {
  it("no lee investigaciones guardadas antes de comprobar la membresia", async () => {
    const { researchAlbum } = await import("@/lib/ai/research");
    const queries: string[] = [];
    const db = {
      async query(sql: string) {
        queries.push(sql);
        if (sql.includes("FROM albums a")) return [{ title: "Disco", artist: "Grupo", group_id: "club-secreto", release_date: null, revealed: true }];
        if (sql.includes("FROM memberships")) return [];
        if (sql.includes("FROM ai_outputs")) throw new Error("Se ha filtrado una cache privada");
        return [];
      },
    } as any;
    await expect(researchAlbum(db, "usuario-externo", "disco-1")).rejects.toThrow();
    expect(queries.some((q) => q.includes("FROM ai_outputs"))).toBe(false);
  });
  it("no consulta investigaciones del disco mientras no se ha revelado", async () => {
    const { researchAlbum } = await import("@/lib/ai/research");
    const queries: string[] = [];
    const db = { async query(sql: string) {
      queries.push(sql);
      if (sql.includes("FROM albums a")) return [{ title: "Disco", artist: "Grupo", group_id: "club", release_date: null, revealed: false }];
      if (sql.includes("FROM memberships")) return [{ ok: 1 }];
      if (sql.includes("FROM ai_outputs")) throw new Error("La cache no debe estar disponible");
      return [];
    } } as any;
    await expect(researchAlbum(db, "integrante", "disco-1")).rejects.toThrow(/revelar/);
    expect(queries.some((q) => q.includes("FROM ai_outputs"))).toBe(false);
  });
});
