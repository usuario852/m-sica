import type { ClubYear, YearAlbum, YearMember } from './clubYear';

/** Deterministic highlights. Never invent quotes or use unrevealed reviews. */
export type YearHighlight = { kind: 'album' | 'person' | 'moment'; kicker: string; heading: string; detail: string; cover?: string | null; accent?: string };
export function yearHighlights(data: ClubYear): YearHighlight[] {
  if (data.albums === 0) return [];
  const result: YearHighlight[] = [];
  const favorite: YearAlbum | undefined = data.top[0];
  if (favorite) result.push({kind:'album',kicker:'EL DISCO DEL AÑO',heading:favorite.title,detail:`${favorite.artist} · ${favorite.mean.toFixed(1)} / 10 · ${favorite.votes} notas`,cover:favorite.cover});
  const divided: YearAlbum | undefined = data.divisive.find(a => a.cycleId !== favorite?.cycleId) ?? data.divisive[0];
  if (divided && divided.spread > 0) result.push({kind:'album',kicker:'EL GRAN DESACUERDO',heading:divided.title,detail:`${divided.spread.toFixed(1)} puntos entre la nota mayor y la menor`,cover:divided.cover});
  for (const person of data.people) result.push(personHighlight(person));
  return result;
}
function personHighlight(person: YearMember): YearHighlight {
  const range = person.mostDifferent >= 2 ? 'Hubo al menos una opinión bastante diferente del promedio del club.' : 'Sus puntuaciones se mantuvieron relativamente cerca de la media del club.';
  return {kind:'person',kicker:'UNA VOZ, SU PROPIO AÑO',heading:person.name,detail:`${person.votes} ${person.votes === 1 ? 'reseña' : 'reseñas'} · media ${person.mean.toFixed(1)} / 10. ${range}`,accent:person.color};
}
