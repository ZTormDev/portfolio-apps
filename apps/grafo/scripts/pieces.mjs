/**
 * Builds the piece that hangs when the app opens: public/pieces/<lang>.json.
 * The list below only says which articles take part. Titles, descriptions, pictures and
 * every link between them come from Wikipedia. Run: node scripts/pieces.mjs
 */
import { writeFile } from "node:fs/promises";

const ROOT = "Leonardo da Vinci";
const LISTS = {
  es: ["La Gioconda", "La última cena (Leonardo)", "Hombre de Vitruvio", "La dama del armiño", "La Virgen de las rocas", "Salvator Mundi (Leonardo)", "Ginebra de Benci", "Santa Ana, la Virgen y el Niño", "Códice Atlántico", "Ornitóptero", "Helicóptero", "Paracaídas", "Aeronáutica", "Hermanos Wright", "Andrea del Verrocchio", "Miguel Ángel", "Rafael Sanzio", "Sandro Botticelli", "Donatello", "Masaccio", "Giotto", "Alberto Durero", "Giorgio Vasari", "Filippo Brunelleschi", "Catedral de Santa María del Fiore", "Leon Battista Alberti", "Piero della Francesca", "Luca Pacioli", "De divina proportione", "Número áureo", "Vitruvio", "Euclides", "Arquímedes", "Perspectiva", "Sfumato", "Claroscuro", "Caravaggio", "Pintura al óleo", "Renacimiento", "Humanismo", "Florencia", "Milán", "Roma", "Venecia", "Vinci", "Amboise", "Castillo de Clos-Lucé", "Francisco I de Francia", "Ludovico Sforza", "Lorenzo de Médici", "Casa de Médici", "César Borgia", "Nicolás Maquiavelo", "Isabel de Este", "Papa León X", "Capilla Sixtina", "David (Miguel Ángel)", "La escuela de Atenas", "Platón", "Aristóteles", "El nacimiento de Venus (Botticelli)", "Galería Uffizi", "Museo del Louvre", "Anatomía", "Andrés Vesalio", "Galeno", "Corazón", "Cráneo", "Galileo Galilei", "Nicolás Copérnico", "Johannes Gutenberg", "Francesco Melzi", "Salai", "Sigmund Freud", "Marcel Duchamp"],
  en: ["Mona Lisa", "The Last Supper (Leonardo)", "Vitruvian Man", "Lady with an Ermine", "Virgin of the Rocks", "Salvator Mundi (Leonardo)", "Ginevra de' Benci", "Annunciation (Leonardo)", "The Virgin and Child with Saint Anne (Leonardo)", "Codex Atlanticus", "Codex Leicester", "Leonardo's aerial screw", "Ornithopter", "Helicopter", "Parachute", "Early flying machines", "Wright brothers", "Andrea del Verrocchio", "Michelangelo", "Raphael", "Sandro Botticelli", "Donatello", "Masaccio", "Giotto", "Albrecht Dürer", "Giorgio Vasari", "Filippo Brunelleschi", "Florence Cathedral", "Leon Battista Alberti", "Piero della Francesca", "Luca Pacioli", "Divina proportione", "Golden ratio", "Vitruvius", "Euclid", "Archimedes", "Perspective (graphical)", "Sfumato", "Chiaroscuro", "Caravaggio", "Oil painting", "Renaissance", "Renaissance humanism", "Florence", "Milan", "Rome", "Venice", "Vinci, Tuscany", "Amboise", "Clos Lucé", "Francis I of France", "Ludovico Sforza", "Lorenzo de' Medici", "House of Medici", "Cesare Borgia", "Niccolò Machiavelli", "Isabella d'Este", "Pope Leo X", "Sistine Chapel", "David (Michelangelo)", "The School of Athens", "Plato", "Aristotle", "The Birth of Venus", "Uffizi", "Louvre", "Anatomy", "Andreas Vesalius", "Galen", "Heart", "Skull", "Galileo Galilei", "Nicolaus Copernicus", "Johannes Gutenberg", "Santa Maria delle Grazie, Milan", "Francesco Melzi", "Salaì", "Sigmund Freud", "Marcel Duchamp"],
};
const FAN = 11;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, (i + 1) * n));

async function ask(lang, params) {
  for (let k = 0; k < 5; k++) {
    const r = await fetch(`https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({ format: "json", formatversion: "2", redirects: "1", ...params })}`, { headers: { "User-Agent": "grafo-pieces/1.0" } });
    if (r.ok) {
      await wait(500);
      return r.json();
    }
    const after = Number(r.headers.get("retry-after")) || 3 * 2 ** k;
    console.log(lang, r.status, "waiting", after, "s");
    await wait(after * 1000);
  }
  throw new Error("Wikipedia is not answering");
}

for (const [lang, list] of Object.entries(LISTS)) {
  const found = new Map();
  for (const some of chunks([ROOT, ...list], 40)) {
    const r = await ask(lang, { action: "query", titles: some.join("|"), prop: "pageimages|description|pageviews", pithumbsize: "250", pilimit: "50", pvipdays: "5" });
    for (const p of r.query.pages) {
      if (p.missing) console.log(lang, "missing:", p.title);
      else found.set(p.title, { title: p.title, about: p.description ?? "", image: p.thumbnail?.source.replace(/\?.*$/, "") ?? null, visits: Object.values(p.pageviews ?? {}).reduce((s, v) => s + (v ?? 0), 0) });
    }
  }
  const titles = [...found.keys()];
  const near = new Map(titles.map((t) => [t, new Set()]));
  const links = [];
  for (const a of chunks(titles, 40))
    for (const b of chunks(titles, 40)) {
      let more = {};
      do {
        const r = await ask(lang, { action: "query", titles: a.join("|"), prop: "links", pltitles: b.join("|"), pllimit: "max", ...more });
        for (const p of r.query.pages)
          for (const l of p.links ?? [])
            if (l.title !== p.title && near.has(l.title)) {
              if (!near.get(p.title).has(l.title)) links.push([p.title, l.title]);
              near.get(p.title).add(l.title);
              near.get(l.title).add(p.title);
            }
        more = r.continue;
      } while (more);
    }
  // every article hangs from the least loaded one it is linked with, nearest to the root first
  const parent = new Map([[ROOT, null]]);
  const load = new Map();
  let ring = [ROOT];
  while (ring.length) {
    const next = [];
    const open = titles.filter((t) => !parent.has(t)).sort((a, b) => near.get(a).size - near.get(b).size);
    for (const t of open) {
      const by = ring.filter((r) => near.get(r).has(t) && (load.get(r) ?? 0) < (r === ROOT ? 13 : FAN)).sort((a, b) => (load.get(a) ?? 0) / near.get(a).size - (load.get(b) ?? 0) / near.get(b).size)[0];
      if (!by) continue;
      parent.set(t, by);
      load.set(by, (load.get(by) ?? 0) + 1);
      next.push(t);
    }
    ring = next;
  }
  const kept = titles.filter((t) => parent.has(t));
  const at = new Map(kept.map((t, i) => [t, i]));
  console.log(lang, kept.length, "articles,", links.length, "links; left out:", titles.filter((t) => !parent.has(t)).join(", ") || "none", "; without picture:", kept.filter((t) => !found.get(t).image).join(", ") || "none");
  await writeFile(new URL(`../public/pieces/${lang}.json`, import.meta.url), JSON.stringify({
    root: ROOT,
    nodes: kept.map((t) => ({ ...found.get(t), parent: parent.get(t), opened: false })),
    edges: links.filter(([a, b]) => at.has(a) && at.has(b)).map(([a, b]) => [at.get(a), at.get(b)]),
  }));
}
