export type Lang = "es" | "en";
export type Article = { title: string; about: string; image: string | null; /** visits in the last days */ visits: number };
export type Node = Article & {
  /** article it was opened from; null for the first one */
  parent: string | null;
  opened: boolean;
};
export type Edge = { from: string; to: string };
export type Snapshot = { root: string; nodes: Node[]; edges: [number, number][] };
/** Steps between two articles: every row holds the articles that can be used at that step. */
export type Route = { steps: string[]; also: string[][]; exact: boolean };
