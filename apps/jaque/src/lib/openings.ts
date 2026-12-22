export type Opening = { eco: string; name: string };
type Book = Record<string, string>;

let cache: Promise<Book> | null = null;
export const loadBook = () => (cache ??= fetch("/openings.json").then((r) => r.json() as Promise<Book>));

const key = (fen: string) => fen.split(" ").slice(0, 2).join(" ");
export const inBook = (book: Book, fen: string) => key(fen) in book;

/** The deepest named position reached so far. */
export function openingOf(book: Book, fens: string[]): Opening | null {
  for (let i = fens.length - 1; i > 0; i--) {
    const hit = book[key(fens[i])];
    if (hit) return { eco: hit.slice(0, 3), name: hit.slice(4) };
  }
  return null;
}

// Spanish names. Families are fixed expressions; variations follow a few regular patterns.
const FAMILY: Record<string, string> = {
  "Sicilian Defense": "Defensa siciliana",
  "Ruy Lopez": "Apertura española",
  "French Defense": "Defensa francesa",
  "Queen's Gambit Declined": "Gambito de dama rehusado",
  "Queen's Gambit Accepted": "Gambito de dama aceptado",
  "Queen's Gambit": "Gambito de dama",
  "Italian Game": "Apertura italiana",
  "English Opening": "Apertura inglesa",
  "King's Gambit Accepted": "Gambito de rey aceptado",
  "King's Gambit Declined": "Gambito de rey rehusado",
  "King's Gambit": "Gambito de rey",
  "King's Indian Defense": "Defensa india de rey",
  "King's Indian Attack": "Ataque indio de rey",
  "Queen's Indian Defense": "Defensa india de dama",
  "Nimzo-Indian Defense": "Defensa nimzoindia",
  "Bogo-Indian Defense": "Defensa bogoindia",
  "Old Indian Defense": "Defensa india antigua",
  "Indian Defense": "Defensa india",
  "Queen's Pawn Game": "Apertura de peón de dama",
  "King's Pawn Game": "Apertura de peón de rey",
  "King's Pawn Opening": "Apertura de peón de rey",
  "King's Knight Opening": "Apertura de caballo de rey",
  "Semi-Slav Defense": "Defensa semieslava",
  "Slav Defense": "Defensa eslava",
  "Dutch Defense": "Defensa holandesa",
  "Scotch Game": "Apertura escocesa",
  "Petrov's Defense": "Defensa Petrov",
  "Four Knights Game": "Apertura de los cuatro caballos",
  "Three Knights Opening": "Apertura de los tres caballos",
  "Scandinavian Defense": "Defensa escandinava",
  "Bishop's Opening": "Apertura de alfil",
  "Vienna Game": "Apertura vienesa",
  "Modern Defense": "Defensa moderna",
  "Catalan Opening": "Apertura catalana",
  "Polish Opening": "Apertura polaca",
  "Hungarian Opening": "Apertura húngara",
  "Center Game": "Apertura del centro",
  "Center Game Accepted": "Apertura del centro aceptada",
  "Latvian Gambit": "Gambito letón",
  "Danish Gambit": "Gambito danés",
  "Danish Gambit Accepted": "Gambito danés aceptado",
  "Elephant Gambit": "Gambito elefante",
  "Portuguese Opening": "Apertura portuguesa",
  "London System": "Sistema Londres",
  "Colle System": "Sistema Colle",
  "Rat Defense": "Defensa rata",
  "Lion Defense": "Defensa del león",
  "Semi-Slav Defense Accepted": "Defensa semieslava aceptada",
  "Queen's Pawn": "Apertura de peón de dama",
  "Queen's Indian Accelerated": "Defensa india de dama acelerada",
  "Pseudo Queen's Indian Defense": "Defensa seudoindia de dama",
  "Van't Kruijs Opening": "Apertura Van't Kruijs",
};
const HEAD: [RegExp, string][] = [
  [/^(.+) Gambit Accepted$/, "gambito $1 aceptado"],
  [/^(.+) Gambit Declined$/, "gambito $1 rehusado"],
  [/^(.+) Defense with (.+)$/, "defensa $1 con $2"],
  [/^with (.+)$/, "con $1"],
  [/^(.+) Countergambit$/, "contragambito $1"],
  [/^(.+) Gambit$/, "gambito $1"],
  [/^(.+) Variation$/, "variante $1"],
  [/^(.+) Attack$/, "ataque $1"],
  [/^(.+) Defense$/, "defensa $1"],
  [/^(.+) System$/, "sistema $1"],
  [/^(.+) Line$/, "línea $1"],
  [/^(.+) (?:Opening|Game)$/, "apertura $1"],
  [/^(.+) Formation$/, "formación $1"],
];
const WORD: Record<string, string> = {
  Classical: "clásica",
  Exchange: "del cambio",
  Advance: "del avance",
  Main: "principal",
  Closed: "cerrada",
  Open: "abierta",
  Modern: "moderna",
  Old: "antigua",
  Dragon: "del dragón",
  Berlin: "berlinesa",
  "Two Knights": "de los dos caballos",
  "Three Knights": "de los tres caballos",
  "Four Knights": "de los cuatro caballos",
  English: "inglés",
  Scotch: "escocesa",
  Italian: "italiana",
  Spanish: "española",
  Sicilian: "siciliana",
  French: "francesa",
  Dutch: "holandesa",
  Slav: "eslava",
  "Semi-Slav": "semieslava",
  Vienna: "vienesa",
  "Anglo-Indian": "angloindia",
  "Anglo-Slav": "angloeslava",
  "King's Indian": "india de rey",
  "Queen's Indian": "india de dama",
  "Nimzo-Indian": "nimzoindia",
  "Queen's Knight": "del caballo de dama",
  "King's Knight": "del caballo de rey",
  "King's Bishop": "del alfil de rey",
  "Queen's Bishop": "del alfil de dama",
  Traditional: "tradicional",
  Central: "central",
  Quiet: "tranquila",
  Orthodox: "ortodoxa",
  Symmetrical: "simétrica",
  "Four Pawns": "de los cuatro peones",
  "Fried Liver": "del hígado frito",
  "King's English": "inglesa de rey",
  "Queen's English": "inglesa de dama",
  "King's Pawn": "del peón de rey",
  "Queen's Pawn": "del peón de dama",
  "Accelerated Dragon": "dragón acelerado",
  "Hyperaccelerated Dragon": "dragón hiperacelerado",
  Normal: "normal",
  Positional: "posicional",
  "Bishop's": "del alfil",
  Bishop: "del alfil",
  "Queen's": "de dama",
  "King's": "de rey",
  Knight: "del caballo",
  Queen: "de dama",
  Pawn: "de peón",
  "Two Pawns": "de los dos peones",
  "Three Pawns": "de los tres peones",
  "Poisoned Pawn": "del peón envenenado",
  Wing: "del flanco",
  Fianchetto: "del fianchetto",
  Center: "del centro",
  Double: "doble",
  "Double Fianchetto": "del doble fianchetto",
  Accelerated: "acelerada",
  Delayed: "diferida",
  Deferred: "diferida",
  Accepted: "aceptada",
  Declined: "rehusada",
  Defensive: "defensiva",
  Retreat: "de la retirada",
  Reversed: "invertida",
  Invitation: "de la invitación",
  Yugoslav: "yugoslava",
  Austrian: "austríaca",
  Russian: "rusa",
  Hungarian: "húngara",
  Polish: "polaca",
  Portuguese: "portuguesa",
  Norwegian: "noruega",
  Swiss: "suiza",
  Czech: "checa",
  Baltic: "báltica",
  Catalan: "catalana",
  Indian: "india",
  Scandinavian: "escandinava",
  Leningrad: "Leningrado",
  Moscow: "Moscú",
  "St. Petersburg": "San Petersburgo",
  Venice: "Venecia",
  Paris: "París",
  London: "Londres",
  Lion: "del león",
  "Lion's Jaw": "de las fauces del león",
  Hedgehog: "del erizo",
  Bayonet: "de la bayoneta",
  Bird: "Bird",
  Hybrid: "híbrida",
  Eastern: "oriental",
  Western: "occidental",
  New: "nueva",
  Early: "temprana",
  Kingside: "del flanco de rey",
  Queenside: "del flanco de dama",
};
/** Adjectives above are feminine (variante, defensa); gambits, attacks and systems need the other form. */
const MASCULINE: Record<string, string> = { berlinesa: "berlinés", inglés: "inglés", escocesa: "escocés", francesa: "francés", holandesa: "holandés", vienesa: "vienés", portuguesa: "portugués", tranquila: "tranquilo", "india de rey": "indio de rey", "india de dama": "indio de dama" };
const FEMININE: Record<string, string> = { inglés: "inglesa" };
const FIXED = /^(?:del?|central|normal|doble|posicional|tradicional|occidental|oriental|principal|[A-Z])/;
const agree = (word: string, head: string) => {
  if (!/^(?:contra)?gambito|^ataque|^sistema/.test(head)) return FEMININE[word] ?? word;
  return MASCULINE[word] ?? (FIXED.test(word) ? word : word.replace(/a$/, "o"));
};
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function localName(name: string, lang: "es" | "en") {
  const [family, ...rest] = name.split(/[:,] /).slice(0, 2);
  if (lang === "en") return [family, ...rest].join(": ");
  const part = (s: string) => {
    for (const [re, to] of HEAD) {
      const m = s.match(re);
      if (m) return to.replace("$1", WORD[m[1]] ? agree(WORD[m[1]], to) : m[1].replace(/'s$/, "")).replace("$2", m[2]);
    }
    return WORD[s] ?? s;
  };
  return [FAMILY[family] ?? upper(part(family)), ...rest.map(part)].join(", ");
}
