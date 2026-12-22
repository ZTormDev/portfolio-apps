/**
 * satellite.js re-exported without its WebAssembly runtimes.
 * The package entry also exports an emscripten pthreads build whose self-spawning worker
 * sends Turbopack's production build into a loop; we only need the plain JS propagator.
 */
export { twoline2satrec } from "../../node_modules/satellite.js/dist/io.js";
export { propagate, gstime } from "../../node_modules/satellite.js/dist/propagation.js";
export { jday } from "../../node_modules/satellite.js/dist/ext.js";
export { sunPos } from "../../node_modules/satellite.js/dist/sun.js";
export { shadowFraction } from "../../node_modules/satellite.js/dist/shadow.js";
export {
  degreesLat,
  degreesLong,
  degreesToRadians,
  ecfToLookAngles,
  eciToEcf,
  eciToGeodetic,
} from "../../node_modules/satellite.js/dist/transforms.js";
export type { SatRec } from "../../node_modules/satellite.js/dist/propagation/SatRec.js";
