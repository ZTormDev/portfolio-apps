const PATHS = {
  play: "M7 4.5v15l12-7.5z",
  stop: "M6 6h12v12H6z",
  minus: "M5 11h14v2H5z",
  plus: "M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z",
  chain: "M4 7h9v2H6v6h7v2H4zm7 4h9V7h-7v2h5v6h-7v2h9v-4h-9z",
  vary: "M4 16h3l3-4-3-4H4V6h4l3.5 4.7L15 6h2V3l4 4-4 4V8h-1l-3 4 3 4h1v-3l4 4-4 4v-3h-2l-3.500-4.700L8 18H4z",
  rec: "M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z",
  clear: "M5 5h14v14H5zm2 2v10h10V7z",
  undo: "M9 5 3 10l6 5v-4h5a3.500 3.500 0 0 1 0 7H8v2h6a5.500 5.500 0 0 0 0-11H9z",
  redo: "m15 5 6 5-6 5v-4h-5a3.500 3.500 0 0 0 0 7h6v2h-6a5.500 5.500 0 0 1 0-11h5z",
  link: "M10 13a3 3 0 0 0 4.200 0l3.500-3.500a3 3 0 0 0-4.200-4.200L12 6.800l1.400 1.400 1.500-1.500a1 1 0 0 1 1.400 1.400l-3.500 3.500a1 1 0 0 1-1.400 0zm4-2a3 3 0 0 0-4.200 0l-3.500 3.500a3 3 0 0 0 4.200 4.200l1.500-1.500-1.400-1.400-1.500 1.500a1 1 0 0 1-1.400-1.400l3.500-3.500a1 1 0 0 1 1.400 0z",
  wave: "M3 10h2v4H3zm4-4h2v12H7zm4-3h2v18h-2zm4 5h2v8h-2zm4 2h2v4h-2z",
  cloth: "M5 3h14v14H5zm2 2v2h2V5zm4 0v2h2V5zm4 0v2h2V5zM9 7v2h2V7zm4 0v2h2V7zM7 9v2h2V9zm4 0v2h2V9zm4 0v2h2V9zm-6 2v2h2v-2zm4 0v2h2v-2zm-6 2v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2zM6 18h1v3H6zm3 0h1v3H9zm3 0h1v3h-1zm3 0h1v3h-1zm2 0h1v3h-1z",
};
export function Icon({ name, size = 18 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" fillRule="evenodd" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}
