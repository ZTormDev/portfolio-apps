// Wood on wood, synthesised: a short click exciting three resonances.
let ctx: AudioContext | null = null;

function knock(at: number, pitch: number, gain: number) {
  const c = ctx!;
  const noise = c.createBufferSource();
  const buf = c.createBuffer(1, c.sampleRate * 0.03, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  noise.buffer = buf;
  for (const [f, q, g] of [
    [210, 9, 1],
    [540, 12, 0.55],
    [1350, 8, 0.22],
  ]) {
    const band = c.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = f * pitch;
    band.Q.value = q;
    const amp = c.createGain();
    amp.gain.setValueAtTime(g * gain * 5, at);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
    noise.connect(band).connect(amp).connect(c.destination);
  }
  noise.start(at);
}

const KNOCKS = {
  move: [[0.22, 1, 0.8]],
  capture: [
    [0.18, 1.25, 0.9],
    [0.27, 0.9, 0.8],
  ],
  check: [
    [0.2, 1.1, 1],
    [0.32, 1.5, 0.5],
  ],
  end: [
    [0.2, 1, 1],
    [0.42, 0.8, 0.8],
    [0.7, 0.62, 0.9],
  ],
};

export function playSound(kind: keyof typeof KNOCKS) {
  if (!navigator.userActivation?.hasBeenActive) return; // browsers mute pages nobody has touched
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") return void ctx.resume();
    const t = ctx.currentTime + 0.01;
    const p = 0.94 + Math.random() * 0.12;
    for (const [at, pitch, gain] of KNOCKS[kind]) knock(t + at, p * pitch, gain);
  } catch {
    // no audio device: play in silence
  }
}
