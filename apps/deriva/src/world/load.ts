import { buildWorld, type RoadFile, type World } from "./world";

const unzip = async (name: string) => {
  const r = await fetch(`/world/${name}.bin`);
  if (!r.ok || !r.body) throw new Error(`${name}: ${r.status}`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  // Some servers already undo the compression.
  if (bytes[0] !== 31 || bytes[1] !== 139) return bytes;
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
};
export async function loadWorld(): Promise<World> {
  const [file, near, mid, far] = await Promise.all([fetch("/world/road.json").then((r) => r.json() as Promise<RoadFile>), unzip("near"), unzip("mid"), unzip("far")]);
  return buildWorld(file, near, mid, far);
}
