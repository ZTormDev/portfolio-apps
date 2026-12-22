export type Lang = "es" | "en";
const es = {
  tag: "La caja de ritmos que teje",
  play: "Tejer", stop: "Parar", playHint: "Espacio",
  preset: "Tela", tempo: "Tempo", slower: "Más lento", faster: "Más rápido",
  pattern: "Patrón", chain: "Encadenar", chainHint: "Toca los patrones uno tras otro",
  vary: "Variar", varyHint: "Cambia algunos puntos sin perder el ritmo",
  undo: "Deshacer", redo: "Rehacer", clear: "Vaciar", copy: "Copiar aquí",
  record: "Grabar", recordHint: "Toca con las teclas A a Ñ mientras se teje",
  dye: "Tinte", share: "Copiar enlace", shared: "Enlace copiado", wav: "Guardar audio", cloth: "Guardar tela", working: "Hilando…",
  tracks: ["Bombo", "Caja", "Palmas", "Hi-hat", "Platillo", "Conga", "Bajo", "Acordes", "Melodía"],
  knobs: [
    ["Tono", "Golpe", "Largo", "Empuje"], ["Tono", "Largo", "Aire", "Brillo"], ["Tono", "Largo", "Manos", "Aire"], ["Tono", "Largo", "Ruido", "Metal"], ["Tono", "Largo", "Ruido", "Metal"],
    ["Tono", "Largo", "Madera", "Caída"], ["Corte", "Silbido", "Largo", "Forma"], ["Brillo", "Ataque", "Largo", "Ancho"], ["Timbre", "Campana", "Largo", "Vibrato"],
  ],
  sends: ["Volumen", "Eco", "Sala"],
  all: "Todo", master: { swing: "Vaivén", pump: "Bombeo", tape: "Cinta", filter: "Filtro", echo: "Eco", hall: "Sala" },
  mute: "Silenciar", solo: "Solo",
  step: "Punto", force: "Fuerza", forces: ["suave", "normal", "fuerte"], chance: "Azar", hits: "Golpes", glide: "Deslizar", noStep: "Toca un punto para ajustarlo.",
  on: "activo", off: "vacío",
  key: "Tono", scales: ["menor", "mayor", "dórica", "frigia", "pentatónica"], notes: ["Do", "Do♯", "Re", "Mi♭", "Mi", "Fa", "Fa♯", "Sol", "La♭", "La", "Si♭", "Si"],
  made: "Hecha por", code: "Código", care: "100 % Web Audio", other: "English", mine: "Tela compartida",
  noGl: "Tu navegador no puede mostrar WebGL2, y la tela lo necesita.", noAudio: "Este navegador no deja usar AudioWorklet.",
};
const en: typeof es = {
  tag: "The drum machine that weaves",
  play: "Weave", stop: "Stop", playHint: "Space",
  preset: "Cloth", tempo: "Tempo", slower: "Slower", faster: "Faster",
  pattern: "Pattern", chain: "Chain", chainHint: "Plays the patterns one after another",
  vary: "Vary", varyHint: "Changes a few stitches without losing the beat",
  undo: "Undo", redo: "Redo", clear: "Clear", copy: "Copy here",
  record: "Record", recordHint: "Play with keys A to L while it weaves",
  dye: "Dye", share: "Copy link", shared: "Link copied", wav: "Save audio", cloth: "Save cloth", working: "Spinning…",
  tracks: ["Kick", "Snare", "Claps", "Hi-hat", "Open", "Conga", "Bass", "Chords", "Melody"],
  knobs: [
    ["Pitch", "Punch", "Length", "Drive"], ["Pitch", "Length", "Air", "Shine"], ["Pitch", "Length", "Hands", "Air"], ["Pitch", "Length", "Noise", "Metal"], ["Pitch", "Length", "Noise", "Metal"],
    ["Pitch", "Length", "Wood", "Drop"], ["Cutoff", "Whistle", "Length", "Shape"], ["Shine", "Attack", "Length", "Width"], ["Timbre", "Bell", "Length", "Vibrato"],
  ],
  sends: ["Volume", "Echo", "Hall"],
  all: "Everything", master: { swing: "Swing", pump: "Pump", tape: "Tape", filter: "Filter", echo: "Echo", hall: "Hall" },
  mute: "Mute", solo: "Solo",
  step: "Stitch", force: "Force", forces: ["soft", "normal", "strong"], chance: "Chance", hits: "Hits", glide: "Glide", noStep: "Touch a stitch to adjust it.",
  on: "on", off: "empty",
  key: "Key", scales: ["minor", "major", "dorian", "phrygian", "pentatonic"], notes: ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"],
  made: "Made by", code: "Code", care: "100% Web Audio", other: "Español", mine: "Shared cloth",
  noGl: "Your browser can't show WebGL2, and the cloth needs it.", noAudio: "This browser doesn't allow AudioWorklet.",
};
export const words = { es, en };
export type Words = typeof es;
