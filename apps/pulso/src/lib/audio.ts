import type { StepNews } from "@/engine/engine";
import { isBlank, type Song } from "@/engine/song";
import type { ToWorklet } from "@/engine/worklet";
import { useLoom } from "./store";

export type News = StepNews & { when: number };
const FILE = "/engine.js";

/** The door to the audio thread. What it plays comes back with the time it will be heard. */
class Sound {
  ctx: AudioContext | null = null;
  news: News[] = [];
  levels = new Float32Array(9);
  /** what sounds now, kept by the loom */
  step = 0;
  at = 0;
  beat = 0.12;
  private node: AudioWorkletNode | null = null;
  private ready: Promise<void> | null = null;

  private open() {
    return (this.ready ??= (async () => {
      const ctx = new AudioContext({ latencyHint: "interactive" });
      if (!ctx.audioWorklet) throw new Error("worklet");
      await ctx.audioWorklet.addModule(FILE);
      const node = new AudioWorkletNode(ctx, "pulso", { numberOfInputs: 0, outputChannelCount: [2] });
      node.connect(ctx.destination);
      node.port.onmessage = ({ data }) => {
        if (data.levels) for (let i = 0; i < 9; i++) this.levels[i] = Math.max(this.levels[i], data.levels[i]);
        else this.news.push(data);
      };
      this.ctx = ctx;
      this.node = node;
      const { song, chain } = useLoom.getState();
      this.send({ do: "song", song });
      this.send({ do: "chain", on: chain });
      let heard = useLoom.getState();
      useLoom.subscribe((s) => {
        if (s.song !== heard.song) this.send({ do: "song", song: s.song });
        if (s.chain !== heard.chain) this.send({ do: "chain", on: s.chain });
        if (s.view !== heard.view && s.playing && !s.chain) this.send({ do: "queue", pattern: s.view });
        heard = s;
      });
    })());
  }

  send(m: ToWorklet) {
    this.node?.port.postMessage(m);
  }

  /** Time of what the speakers are playing right now. */
  get now() {
    const c = this.ctx;
    return c ? c.currentTime - (c.outputLatency || c.baseLatency || 0.01) : 0;
  }

  /** Stitch closest to this moment, to write what is played by hand. */
  get nearest() {
    return this.step + (this.now - this.at > this.beat / 2 ? 1 : 0);
  }

  async toggle() {
    const { playing, view } = useLoom.getState();
    if (playing) {
      this.send({ do: "stop" });
      this.news = [];
      useLoom.setState({ playing: false });
      return;
    }
    useLoom.setState({ playing: true, live: view, said: null });
    try {
      await this.open();
      await this.ctx!.resume();
      this.news = [];
      this.send({ do: "play", pattern: view });
    } catch {
      this.ready = null;
      useLoom.setState({ playing: false, said: "noAudio" });
    }
  }

  async touch(track: number, degree: number, vel = 0.8) {
    try {
      await this.open();
      await this.ctx!.resume();
      this.send({ do: "touch", track, degree, vel });
    } catch {}
  }

  /** Renders to a file, faster than real time and with the same code that plays live. */
  async wav(song: Song, pattern: number, chain: boolean) {
    const used = song.patterns.filter((p) => !isBlank(p)).length;
    const bars = chain ? Math.max(1, used) * 2 : 4;
    const rate = 48000;
    const length = Math.ceil(((bars * 240) / song.bpm + 3) * rate);
    const ctx = new OfflineAudioContext(2, length, rate);
    await ctx.audioWorklet.addModule(FILE);
    new AudioWorkletNode(ctx, "pulso", { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { song, pattern, chain, bars } }).connect(ctx.destination);
    const buffer = await ctx.startRendering();
    const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(1)];
    const out = new DataView(new ArrayBuffer(44 + length * 4));
    const text = (at: number, s: string) => Array.from(s).forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
    text(0, "RIFF");
    out.setUint32(4, 36 + length * 4, true);
    text(8, "WAVEfmt ");
    out.setUint32(16, 16, true);
    out.setUint16(20, 1, true);
    out.setUint16(22, 2, true);
    out.setUint32(24, rate, true);
    out.setUint32(28, rate * 4, true);
    out.setUint16(32, 4, true);
    out.setUint16(34, 16, true);
    text(36, "data");
    out.setUint32(40, length * 4, true);
    for (let i = 0; i < length; i++) {
      out.setInt16(44 + i * 4, l[i] * 32767, true);
      out.setInt16(46 + i * 4, r[i] * 32767, true);
    }
    return new Blob([out], { type: "audio/wav" });
  }
}
export const sound = new Sound();
