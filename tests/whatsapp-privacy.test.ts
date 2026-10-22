import { describe, expect, it } from "vitest";
import { parseChat, musicOnly } from "@/lib/import/whatsapp";
// Regresión de la auditoría original (P0-04): un mensaje largo NO musical se enviaba a la IA.
const CHAT = `[5/09/26, 9:17:05 p. m.] beto: https://music.youtube.com/playlist?list=OLAK5uy_x
[6/09/26, 10:00:00 a. m.] caro: Oye, mañana tengo la cita con el banco por lo del préstamo hipotecario y después paso por la clínica a recoger los resultados de mi papá, ¿alguien me puede prestar el carro?
[6/09/26, 10:05:00 a. m.] dani: Mi jefe me dijo que si no termino el informe trimestral el lunes me descuentan el bono, estoy pensando renunciar y mudarme a Arequipa con mi hermana la verdad
[12/09/26, 7:39:17 p. m.] caro: Le pongo 8.5/10, la batería del segundo tema es enorme
[12/09/26, 7:40:00 p. m.] dani: ok`;
describe("privacidad del importador de WhatsApp", () => {
  it("mensajes personales largos no se seleccionan para la IA; enlaces y notas sí", () => {
    const sel = musicOnly(parseChat(CHAT)).map((m) => m.text);
    expect(sel.some((t) => /préstamo|clínica|jefe|renunciar/.test(t))).toBe(false);
    expect(sel.some((t) => t.includes("music.youtube.com"))).toBe(true);
    expect(sel.some((t) => t.includes("8.5/10"))).toBe(true);
  });
});
