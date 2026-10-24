import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { citedReport } from "@/lib/ai/research";

describe("citedReport", () => {
  it("convierte las anotaciones de la búsqueda en [n] y numera las fuentes sin repetir", () => {
    const text = "Grabaron en Texas ([subpop.com](https://www.subpop.com/x)). Duró nueve semanas ([Wiki](https://en.wikipedia.org/wiki/B)) y usaron cinta ([subpop.com](https://www.subpop.com/x)).";
    const ann = (u: string, title: string, frag: string) => { const s = text.indexOf(frag); return { type: "url_citation", url: u, title, start_index: s, end_index: s + frag.length }; };
    const output = [
      { type: "web_search_call", action: { sources: [{ url: "https://bandcamp.com/a", title: "Bandcamp" }] } },
      { type: "message", content: [{ type: "output_text", text, annotations: [
        ann("https://www.subpop.com/x", "Sub Pop", "([subpop.com](https://www.subpop.com/x))"),
        ann("https://en.wikipedia.org/wiki/B", "Wikipedia", "([Wiki](https://en.wikipedia.org/wiki/B))"),
      ] }] },
    ];
    const r = citedReport(output);
    expect(r.sources.map((s) => s.url)).toEqual(["https://en.wikipedia.org/wiki/B", "https://www.subpop.com/x", "https://bandcamp.com/a"]);
    expect(r.text).toContain("Grabaron en Texas  [2]");
    expect(r.text).toContain("nueve semanas  [1]");
    expect(r.text).not.toContain("https://");
  });
  it("ignora enlaces locales o no https", () => {
    const r = citedReport([{ type: "web_search_call", action: { sources: [{ url: "http://x.com" }, { url: "https://localhost/a" }, { url: "https://ok.example.org/a", title: "Ok" }] } }]);
    expect(r.sources.map((s) => s.url)).toEqual(["https://ok.example.org/a"]);
  });
});
