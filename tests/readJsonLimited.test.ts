import { describe, expect, it } from "vitest";
import { InvalidJsonBodyError, readJsonLimited, readRequestBytesLimited, RequestBodyTooLargeError } from "@/lib/http/readJsonLimited";

describe("readJsonLimited", () => {
  it("parsea JSON UTF-8 válido con caracteres musicales y emoji", async () => {
    const req = new Request("https://example.test/api/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "álbum — canción 🌙", slug: "club-uno" }),
    });
    await expect(readJsonLimited(req, 1024)).resolves.toEqual({ text: "álbum — canción 🌙", slug: "club-uno" });
  });

  it("corta el cuerpo por bytes aunque no haya Content-Length", async () => {
    const req = new Request("https://example.test/api/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "x".repeat(128) }),
    });
    await expect(readJsonLimited(req, 32)).rejects.toBeInstanceOf(RequestBodyTooLargeError);
  });

  it("permite leer bytes acotados para formularios multipart sin Content-Length fiable", async () => {
    const bytes = new TextEncoder().encode("--boundary\r\nContent-Disposition: form-data; name=\"slug\"\r\n\r\nclub\r\n--boundary--");
    const req = new Request("https://example.test/api/upload", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=boundary" },
      body: bytes,
    });
    await expect(readRequestBytesLimited(req, 1024)).resolves.toEqual(bytes);
  });

  it("rechaza cuerpos multipart que exceden el límite por bytes reales", async () => {
    const req = new Request("https://example.test/api/upload", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=boundary" },
      body: new Uint8Array(257),
    });
    await expect(readRequestBytesLimited(req, 256)).rejects.toBeInstanceOf(RequestBodyTooLargeError);
  });

  it("rechaza un Content-Length declarado mayor al límite antes de leer", async () => {
    const req = new Request("https://example.test/api/import", {
      method: "POST",
      headers: { "content-length": "9999" },
      body: "{}",
    });
    await expect(readJsonLimited(req, 32)).rejects.toBeInstanceOf(RequestBodyTooLargeError);
  });

  it("rechaza JSON malformado y UTF-8 inválido como cuerpo no válido", async () => {
    const req = new Request("https://example.test/api/import", { method: "POST", body: "{no-json" });
    await expect(readJsonLimited(req, 1024)).rejects.toBeInstanceOf(InvalidJsonBodyError);

    const badUtf8 = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new Uint8Array([0xff, 0xfe])); controller.close(); } });
    const invalid = new Request("https://example.test/api/import", { method: "POST", body: badUtf8, duplex: "half" } as RequestInit & { duplex: "half" });
    await expect(readJsonLimited(invalid, 1024)).rejects.toBeInstanceOf(InvalidJsonBodyError);
  });
});
