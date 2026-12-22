const es = {
  where: "Cuesta Caracoles, Andes de Chile", loading: "Armando la cuesta", noGl: "Este juego necesita WebGL 2 y este navegador no lo tiene activo.", failed: "No se pudo cargar la cuesta.", retry: "Reintentar",
  stage: "Tramo", hour: "Hora", car: "Auto", rival: "Rival", go: "Partir", watchRun: "Mira al piloto", driving: "Maneja el piloto. Toma el volante con T", driven: "Bajada del piloto, no cuenta como récord", bends: "curvas", down: "de bajada", best: "Tu mejor", none: "Sin bajadas todavía",
  stages: { primeras: "Primeras curvas", caracoles: "Los Caracoles", portillo: "Portillo", entera: "La cuesta entera" }, hours: { tarde: "Tarde", manana: "Mañana", noche: "Noche", nieve: "Nieve" },
  cars: { cordillera: "Cordillera", taxi: "Taxi", cobre: "Cobre", laguna: "Laguna" }, rivals: { pilot: "El piloto de la casa", ghost: "Mi mejor bajada", none: "Nadie" },
  time: "Tiempo", points: "Puntos", curve: "Curva", close: "Rozando la barrera", slow: "Frena", wrong: "Vuelve al camino con R", ahead: "adelante", behind: "atrás", reverse: "R", start: "¡Ya!",
  grade: ["Por dentro", "Buena", "Muy buena", "¡Filete!"], hit: "¡Topón!",
  paused: "En pausa", resume: "Seguir", again: "Otra vez", leave: "Volver a la portada", next: "Siguiente tramo",
  keys: [["W o ↑", "Acelerar"], ["S o ↓", "Frenar y retroceder"], ["A D o ← →", "Volante"], ["Espacio", "Freno de mano"], ["E y Q", "Subir y bajar marcha"], ["R", "Volver al camino"], ["C", "Cambiar cámara"], ["T", "Que maneje el piloto"], ["M", "Sonido"], ["Esc", "Pausa"]], rescue: "Volver al camino", padOn: "Control conectado",
  how: "Frena antes de la curva. Al entrar, tira un toque de freno de mano con la flecha hacia ella y vuelve a acelerar: el acelerador sostiene el derrape, la flecha abre el ángulo y la contraria lo cierra. Si sueltas el acelerador, el auto se endereza.",
  tips: [["↑", "Acelerar"], ["↓", "Frenar"], ["← →", "Girar"], ["Espacio", "Freno de mano"]], hold: { brake: "Frena", slide: "Espacio y flecha", gas: "Sigue acelerando" }, slide: { brake: "Frena", slide: "Gira y freno de mano", gas: "Sostén el giro" }, alone: "Acelera y frena solo. Gira con el pulgar izquierdo y tira el freno de mano con el derecho", won: "Le ganaste al piloto por", beaten: "El piloto llegó antes, por",
  medals: ["Oro", "Plata", "Bronce"], record: "Tu mejor tiempo", recordPoints: "Tu mejor puntaje", angle: "Ángulo máximo", longest: "Derrape más largo", hits: "Golpes", top: "Velocidad máxima", perCurve: "Puntos por curva", forGold: "Para el oro", watch: "Ver la repetición", back: "Resultados",
  poster: "Descargar lámina", printing: "Imprimiendo", mute: "Silenciar", unmute: "Activar sonido", lang: "English", code: "Código", made: "Hecho por", pause: "Pausa", camera: "Cámara", brake: "Freno", hand: "Freno de mano", steer: "Volante", view: { near: "Cámara cerca", far: "Cámara lejos", hood: "Desde el capó" },
};
const en: typeof es = {
  where: "Cuesta Caracoles, Andes of Chile", loading: "Building the pass", noGl: "This game needs WebGL 2, and it is not active in this browser.", failed: "The pass could not be loaded.", retry: "Try again",
  stage: "Stretch", hour: "Hour", car: "Car", rival: "Rival", go: "Start", watchRun: "Watch the driver", driving: "The house driver has the wheel. Take it with T", driven: "Run by the house driver, not a record", bends: "hairpins", down: "of descent", best: "Your best", none: "No runs yet",
  stages: { primeras: "First hairpins", caracoles: "Los Caracoles", portillo: "Portillo", entera: "The whole pass" }, hours: { tarde: "Evening", manana: "Morning", noche: "Night", nieve: "Snow" },
  cars: { cordillera: "Cordillera", taxi: "Taxi", cobre: "Copper", laguna: "Lagoon" }, rivals: { pilot: "The house driver", ghost: "My best run", none: "Nobody" },
  time: "Time", points: "Points", curve: "Curve", close: "Grazing the rail", slow: "Brake", wrong: "Press R to get back on the road", ahead: "ahead", behind: "behind", reverse: "R", start: "Go!",
  grade: ["Tidy", "Good", "Very good", "Superb!"], hit: "Ouch!",
  paused: "Paused", resume: "Resume", again: "Again", leave: "Back to the cover", next: "Next stretch",
  keys: [["W or ↑", "Throttle"], ["S or ↓", "Brake and reverse"], ["A D or ← →", "Steering"], ["Space", "Handbrake"], ["E and Q", "Gear up and down"], ["R", "Back on the road"], ["C", "Change camera"], ["T", "Let the driver drive"], ["M", "Sound"], ["Esc", "Pause"]], rescue: "Back on the road", padOn: "Gamepad connected",
  how: "Brake before the hairpin. On the way in, tap the handbrake with the arrow towards it and get back on the throttle: the throttle holds the slide, the arrow opens the angle and the other one closes it. Lift the throttle and the car straightens up.",
  tips: [["↑", "Throttle"], ["↓", "Brake"], ["← →", "Steer"], ["Space", "Handbrake"]], hold: { brake: "Brake", slide: "Space and arrow", gas: "Stay on the throttle" }, slide: { brake: "Brake", slide: "Steer and handbrake", gas: "Hold the turn" }, alone: "It accelerates and brakes by itself. Steer with your left thumb and pull the handbrake with the right one", won: "You beat the house driver by", beaten: "The house driver was first, by",
  medals: ["Gold", "Silver", "Bronze"], record: "Your best time", recordPoints: "Your best score", angle: "Widest angle", longest: "Longest slide", hits: "Knocks", top: "Top speed", perCurve: "Points per hairpin", forGold: "For gold", watch: "Watch the replay", back: "Results",
  poster: "Download poster", printing: "Printing", mute: "Mute", unmute: "Sound on", lang: "Español", code: "Code", made: "Made by", pause: "Pause", camera: "Camera", brake: "Brake", hand: "Handbrake", steer: "Steering", view: { near: "Close camera", far: "Far camera", hood: "From the bonnet" },
};
export type Lang = "es" | "en";
export type Words = typeof es;
export const words: Record<Lang, Words> = { es, en };
export const clock = (t: number, digits = 2) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(digits).padStart(digits ? 3 + digits : 2, "0")}`; };
export const count = (n: number, l: Lang, digits = 0) => new Intl.NumberFormat(l === "es" ? "es-CL" : "en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: true }).format(n);
