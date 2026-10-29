/** Familias de géneros fijas (las que se muestran como chips grandes en el Archivo). Sirve en cliente y servidor. */
export const MAIN_GENRES = ["Rock", "Pop", "Latino", "Electrónica", "Hip hop", "R&B y soul", "Jazz", "Metal", "Folk", "Blues", "Reggae", "Clásica", "Experimental", "Otros"] as const;
export type MainGenre = (typeof MAIN_GENRES)[number];

const RULES: [RegExp, MainGenre][] = [
  [/metal|grindcore|djent|doom/, "Metal"],
  [/hip ?hop|rap|trap|boom ?bap|grime|drill/, "Hip hop"],
  [/salsa|son |^son$|bolero|cumbia|bachata|merengue|reggaet|latin|tango|bossa|samba|mpb|ranchera|mariachi|guaracha|chicha|huayno|vallenato|trova|nueva cancion|cubana|afro ?cuban|chachacha|mambo|danzon|guajira|flamenco|bolero/, "Latino"],
  [/electr|techno|house|trance|ambient|idm|dubstep|drum ?and ?bass|edm|synth ?pop|synthwave|trip ?hop|downtempo|chillwave|disco|garage|breakbeat|electro/, "Electrónica"],
  [/r&b|rnb|soul|funk|motown|neo ?soul|gospel|quiet storm/, "R&B y soul"],
  [/jazz|bebop|swing|fusion|big band|bop/, "Jazz"],
  [/blues/, "Blues"],
  [/reggae|ska|dub|dancehall|rocksteady/, "Reggae"],
  [/folk|cantautor|singer.?songwriter|country|americana|bluegrass/, "Folk"],
  [/classical|clasic|orquest|opera|baroque|barroc|chamber|contemporary classical|minimalis/, "Clásica"],
  [/experimental|avant|noise|drone|musique concrete/, "Experimental"],
  [/rock|punk|grunge|shoegaze|indie|alternative|alternativ|psych|psicod|garage rock|post-?punk|emo|new wave|britpop|stoner|prog|krautrock|surf|math rock|dream pop|slowcore/, "Rock"],
  [/pop|k-?pop|j-?pop|city pop|dance/, "Pop"],
];

export function mainOf(raw: string): MainGenre | null {
  const g = raw.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  if (!g) return null;
  for (const [re, m] of RULES) if (re.test(g)) return m;
  return null;
}
