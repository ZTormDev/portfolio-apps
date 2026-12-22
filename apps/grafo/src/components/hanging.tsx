"use client";

import { useEffect, useRef } from "react";
import { Room, type Inset } from "@/lib/room/room";
import { hover, open, select, useRoom } from "@/lib/store";

const finder = () => document.querySelector(".finder")!;
/** Free room around the texts. On a phone the piece hangs from the line of the search field. */
const inset = (): Inset => {
  if (innerWidth >= 900) return { left: Math.min(430, innerWidth * 0.31), right: 30, top: 40, bottom: 104, bar: null };
  const fields = finder().querySelectorAll(".field");
  const bar = fields[fields.length - 1].getBoundingClientRect().bottom - 1;
  return { left: 8, right: 8, top: bar + 12, bottom: Math.round(innerHeight * 0.36) + 8, bar };
};

/** Canvas of the piece and the names that follow it. */
export function Hanging() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const names = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const room = new Room(canvas.current!, names.current!, { pick: select, hover, open: (id) => void open(id) });
    if (process.env.NODE_ENV !== "production") Object.assign(window, { room, store: useRoom });
    const feed = () => {
      const { piece } = useRoom.getState();
      if (piece) room.setPiece({ root: piece.root, nodes: [...piece.nodes.values()], edges: piece.edges, color: piece.color, weight: piece.weight, route: piece.route?.steps ?? null });
    };
    const look = () => {
      const { selected, hovered } = useRoom.getState();
      room.setFocus(selected, hovered);
    };
    const size = () => room.setInset(inset());
    size();
    look();
    feed();
    addEventListener("resize", size);
    const watch = new ResizeObserver(size);
    watch.observe(finder());
    const off = useRoom.subscribe((s, was) => {
      if (s.selected !== was.selected || s.hovered !== was.hovered) look();
      if (s.piece !== was.piece) feed();
      if (s.selected && s.selected !== was.selected) room.show(s.selected);
    });
    return () => {
      off();
      watch.disconnect();
      removeEventListener("resize", size);
      room.dispose();
    };
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden">
      <canvas ref={canvas} className="absolute inset-0 size-full touch-none" />
      <div ref={names} className="names" aria-hidden />
    </div>
  );
}
