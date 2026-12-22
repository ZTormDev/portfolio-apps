import { Engine } from "./engine";
import type { Song } from "./song";

declare const sampleRate: number;
declare const currentTime: number;
declare class AudioWorkletProcessor {
  port: MessagePort;
  constructor(options?: unknown);
}
declare function registerProcessor(name: string, p: unknown): void;

export type ToWorklet =
  | { do: "song"; song: Song }
  | { do: "play"; pattern: number }
  | { do: "stop" }
  | { do: "queue"; pattern: number }
  | { do: "chain"; on: boolean }
  | { do: "touch"; track: number; degree: number; vel: number };

registerProcessor(
  "pulso",
  class extends AudioWorkletProcessor {
    private e = new Engine(sampleRate);
    private spare = new Float32Array(128);
    private blocks = 0;
    constructor(options: { processorOptions?: { song: Song; pattern: number; chain: boolean; bars: number } }) {
      super();
      const o = options.processorOptions;
      if (o?.song) {
        // offline: the song is known before the first sample
        this.e.set(o.song);
        this.e.chain = o.chain;
        this.e.next = o.pattern;
        this.e.limit = o.bars;
        this.e.play();
        return;
      }
      this.e.onStep = (news, offset) => this.port.postMessage({ ...news, when: currentTime + offset / sampleRate });
      this.port.onmessage = ({ data }: MessageEvent<ToWorklet>) => {
        const { e } = this;
        if (data.do === "song") e.set(data.song);
        else if (data.do === "play") {
          e.next = data.pattern;
          e.play();
        } else if (data.do === "stop") e.stop();
        else if (data.do === "queue") {
          e.next = data.pattern;
        } else if (data.do === "chain") e.chain = data.on;
        else e.touch(data.track, data.degree, data.vel);
      };
    }
    process(_: Float32Array[][], [out]: Float32Array[][]) {
      this.e.render(out[0], out[1] ?? this.spare);
      if (++this.blocks % 6 === 0) {
        this.port.postMessage({ levels: this.e.levels.slice(), when: currentTime });
        this.e.levels.fill(0);
      }
      return true;
    }
  },
);
