/** Repara títulos mal codificados (por ejemplo «Â¿Y TÃº…» en vez de «¿Y Tú…»): decodifica solo los trozos dañados. */
export function fixText(s: string): string {
  if (!s || !/[\u00C2-\u00F4][\u0080-\u00BF]/.test(s)) return s;
  const t = s.replace(/\u00E0(?=[\u0080-\u00BF])/g, "\u00C3");
  return t.replace(/[\u00C2-\u00F4][\u0080-\u00BF]+/g, (m) => {
    const b = Buffer.from(m, "latin1").toString("utf8");
    return b.includes("\uFFFD") ? m : b;
  });
}


/** Quita marcas de markdown que a veces devuelve la IA (asteriscos, almohadillas, guiones bajos). */
export function plain(s: string): string {
  return s.replace(/\*\*?|__|`|^#+\s*/gm, "").replace(/\s+—\s*y un saludo\.?$/i, ".").trim();
}
