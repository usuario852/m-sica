/** Compatibilidad: la regla vigente vive en visibility.ts (historial previo + periodos, sin huecos). */
export type { Period as MembershipPeriod } from "./visibility.ts";
export { cycleVisible as visibleAtReveal } from "./visibility.ts";
