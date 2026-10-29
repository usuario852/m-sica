/** Las 7 caras del logo. El ícono de inicio es siempre la C; dentro de la app rota una por día (hora de Lima). */
export const LOGOS = ["C", "A", "G", "B", "I", "J", "K"] as const;
export function logoOfToday(now = new Date()): string {
  const day = Math.floor((now.getTime() - 5 * 3600_000) / 86_400_000);
  return `/logos/${LOGOS[((day % LOGOS.length) + LOGOS.length) % LOGOS.length]}.svg`;
}
