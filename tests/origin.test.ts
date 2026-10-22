import { describe, expect, it } from "vitest";
import { isCrossOrigin } from "@/lib/http/origin";
const req = (url: string, h: Record<string, string>) => new Request(url, { method: "POST", headers: h });
describe("protección de origen (CSRF)", () => {
  it("acepta el mismo sitio aunque req.url diga localhost (next start / proxy)", () => {
    expect(isCrossOrigin(req("http://localhost:3100/api/x", { origin: "http://127.0.0.1:3100", host: "127.0.0.1:3100" }), {})).toBe(false);
    expect(isCrossOrigin(req("http://localhost/api/x", { origin: "https://musica.vercel.app", host: "internal", "x-forwarded-host": "musica.vercel.app" }), {})).toBe(false);
    expect(isCrossOrigin(req("http://localhost/api/x", { origin: "https://musica.app", host: "internal" }), { NEXT_PUBLIC_APP_URL: "https://musica.app" })).toBe(false);
  });
  it("rechaza otro sitio, orígenes inválidos y esquemas raros", () => {
    expect(isCrossOrigin(req("https://musica.vercel.app/api/x", { origin: "https://evil.example", host: "musica.vercel.app" }), {})).toBe(true);
    expect(isCrossOrigin(req("https://musica.vercel.app/api/x", { origin: "null", host: "musica.vercel.app" }), {})).toBe(true);
    expect(isCrossOrigin(req("https://musica.vercel.app/api/x", { origin: "https://musica.vercel.app.evil.example", host: "musica.vercel.app" }), {})).toBe(true);
  });
  it("sin Origin (navegación o cliente no navegador) no se bloquea aquí", () => {
    expect(isCrossOrigin(req("https://musica.vercel.app/api/x", { host: "musica.vercel.app" }), {})).toBe(false);
  });
});
