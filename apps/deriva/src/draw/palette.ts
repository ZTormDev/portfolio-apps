// Flat inks for each hour of the day, like a printed travel poster.
import type { Sun } from "@/world/bake";

export type Hour = "tarde" | "manana" | "noche" | "nieve";
export type Inks = {
  rockSun: string; rockMid: string; rockShade: string; rockDeep: string;
  earthSun: string; earthMid: string; earthShade: string;
  snowSun: string; snowShade: string;
  hazeNear: string; hazeFar: string;
  skyLow: string; skyMid: string; skyHigh: string; disc: string; core: string; title: string; cloud: string; cloudShade: string;
  tarSun: string; tarShade: string; lineSun: string; lineShade: string;
  smokeSun: string; smokeShade: string;
};
export type Look = {
  inks: Inks;
  /** Compass direction of the sun (degrees from the north, clockwise) and its height. */
  from: number; up: number;
  /** Metres of haze and height of the snow, above sea level. */
  haze: number; snow: number;
  night: boolean;
  grip: number;
  disc: number;
};
export const LOOKS: Record<Hour, Look> = {
  tarde: {
    from: 247, up: 20, haze: 7200, snow: 3350, night: false, grip: 1, disc: 1,
    inks: {
      rockSun: "#f7a35c", rockMid: "#d9683f", rockShade: "#7c3b52", rockDeep: "#43284e",
      earthSun: "#ffcf86", earthMid: "#e8935a", earthShade: "#8f4a5a",
      snowSun: "#fff3dc", snowShade: "#a58fb6",
      hazeNear: "#e79a78", hazeFar: "#ffd7a3",
      skyLow: "#ffe2a8", skyMid: "#f6b98a", skyHigh: "#3e8f9f", disc: "#fff6d8", core: "#f4592f", title: "#fff6d8", cloud: "#fff0cf", cloudShade: "#ee9a7c",
      tarSun: "#8d6474", tarShade: "#3f2f52", lineSun: "#fff0c9", lineShade: "#a98aa6",
      smokeSun: "#fff1dc", smokeShade: "#c99aa3",
    },
  },
  manana: {
    from: 62, up: 38, haze: 9000, snow: 3150, night: false, grip: 1, disc: 0,
    inks: {
      rockSun: "#d9c08a", rockMid: "#a9906a", rockShade: "#4d6a78", rockDeep: "#2b4a5e",
      earthSun: "#e9dca6", earthMid: "#bfae74", earthShade: "#587a7c",
      snowSun: "#ffffff", snowShade: "#9cc6d8",
      hazeNear: "#9cc3c4", hazeFar: "#dcebdc",
      skyLow: "#eef3d9", skyMid: "#9fd4d3", skyHigh: "#2f8fb3", disc: "#fffbe2", core: "#ffe9a0", title: "#fffbe2", cloud: "#ffffff", cloudShade: "#a9d5d8",
      tarSun: "#7f8a8c", tarShade: "#38505e", lineSun: "#ffffff", lineShade: "#93b3bd",
      smokeSun: "#ffffff", smokeShade: "#a9c6cf",
    },
  },
  noche: {
    from: 300, up: 42, haze: 6000, snow: 3200, night: true, grip: 1, disc: 1,
    inks: {
      rockSun: "#3f6d8c", rockMid: "#2b4f74", rockShade: "#17294d", rockDeep: "#0d1836",
      earthSun: "#4b7f94", earthMid: "#33607d", earthShade: "#1b3156",
      snowSun: "#b9dbe2", snowShade: "#47688f",
      hazeNear: "#234468", hazeFar: "#3d6d87",
      skyLow: "#4e8593", skyMid: "#214a6e", skyHigh: "#0a1230", disc: "#f3f4dc", core: "#f3f4dc", title: "#f3f4dc", cloud: "#5d90a0", cloudShade: "#2a5275",
      tarSun: "#33496b", tarShade: "#121c3a", lineSun: "#cfe3e0", lineShade: "#52709a",
      smokeSun: "#a8c4d2", smokeShade: "#486a92",
    },
  },
  nieve: {
    from: 25, up: 27, haze: 4200, snow: 2050, night: false, grip: 0.62, disc: 0,
    inks: {
      rockSun: "#b48d84", rockMid: "#86687a", rockShade: "#4c4a72", rockDeep: "#2f3159",
      earthSun: "#c9a596", earthMid: "#97788a", earthShade: "#575680",
      snowSun: "#fdfaf2", snowShade: "#a9b9dc",
      hazeNear: "#aab8da", hazeFar: "#d3daec",
      skyLow: "#f7ece2", skyMid: "#cfd6e8", skyHigh: "#8fa8d0", disc: "#ffffff", core: "#ffffff", title: "#d9472f", cloud: "#ffffff", cloudShade: "#c4cce4",
      tarSun: "#8d90a6", tarShade: "#565a82", lineSun: "#ffffff", lineShade: "#b5bfdd",
      smokeSun: "#ffffff", smokeShade: "#bcc7e2",
    },
  },
};
export const sunOf = (l: Look): Sun => { const a = (l.from * Math.PI) / 180, e = (l.up * Math.PI) / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };
