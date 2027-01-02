import type { Grade, Idea, Subject } from "../index";

type Row = Omit<Idea, "d">;
/** One idea, in the order you would tell it. `rel` is ids with spaces between, and includes any that could be mistaken for it. */
export const row = (id: string, name: string, gist: string, how: string, eg: string, use: string, trap: string, ask: string, rel: string, grade: Grade = "tool", note?: string, ref?: string, doi?: string): Row =>
  ({ id, name, gist, how, eg, use, trap, ask, rel: rel.split(" ").filter(Boolean), ev: { grade, ...(note ? { note } : {}), ...(ref ? { ref, doi } : {}) } });
export const of = (d: Subject, rows: Row[]): Idea[] => rows.map((r) => ({ ...r, d }));
