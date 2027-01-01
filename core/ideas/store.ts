import { mdToDoc } from "@/core/brain/md";
import { addNote, freeName } from "@/core/brain/store";
import { addCards } from "@/core/retention/cards";
import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { answered, cardsOf, ideaBy, noteOf, placeOf, type Idea, type State, type States } from "./index";

/** One row for each idea you have touched, and one for each you added. */
const STATE = "idea.state", OWN = "idea.own", rowOf = (id: string) => `${STATE}:${id}`;

export interface Kept { states: States; own: Idea[] }
export async function kept(): Promise<Kept> {
  const { data, error } = await db.from("Event").select("type, payload").eq("userId", DEFAULT_USER_ID).in("type", [STATE, OWN]).order("createdAt", { ascending: true }).limit(1000);
  if (error) throw new Error(error.message);
  const out: Kept = { states: {}, own: [] };
  for (const r of data ?? []) if (r.type === OWN) out.own.push(r.payload as Idea); else { const { idea, ...s } = r.payload as State & { idea: string }; out.states[idea] = s; }
  return out;
}
async function put(id: string, type: string, payload: object): Promise<void> {
  await ensureDefaultUser();
  const { error } = await db.from("Event").upsert({ id, userId: DEFAULT_USER_ID, type, payload }, { onConflict: "id" });
  if (error) throw new Error(error.message);
}
async function stateOf(id: string): Promise<State> {
  const { data, error } = await db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("id", rowOf(id)).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? (data.payload as State) : { right: 0 };
}
const change = async (id: string, to: (s: State) => State): Promise<State> => { const next = to(await stateOf(id)); await put(rowOf(id), STATE, { ...next, idea: id }); return next; };

export async function theIdea(id: string): Promise<Idea | null> {
  const known = ideaBy(id); if (known) return known;
  const { data, error } = await db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", OWN).eq("id", `${OWN}:${id}`).maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.payload as Idea) ?? null;
}
export const markRead = (id: string) => change(id, (s) => ({ ...s, read: s.read ?? new Date().toISOString() }));
export const markAnswer = (id: string, right: boolean) => change(id, (s) => answered(s, right));

export async function toCards(i: Idea): Promise<State> {
  const s = await stateOf(i.id); if (s.card) return s;
  await addCards(cardsOf(i), i.name, placeOf(i.id)); return change(i.id, (x) => ({ ...x, card: true }));
}
/** One note for an idea. Asked for again, it is the same note. */
export async function toNote(i: Idea): Promise<{ id: string }> {
  const s = await stateOf(i.id);
  if (s.note) { const { data } = await db.from("Note").select("id").eq("userId", DEFAULT_USER_ID).eq("id", s.note).maybeSingle(); if (data) return { id: s.note }; }
  const n = await addNote(await freeName(i.name), mdToDoc(noteOf(i)), "Ideas"); await change(i.id, (x) => ({ ...x, note: n.id })); return { id: n.id };
}
export const addOwn = (i: Idea) => put(`${OWN}:${i.id}`, OWN, i);
export async function dropOwn(id: string): Promise<void> {
  const { error } = await db.from("Event").delete().eq("userId", DEFAULT_USER_ID).in("id", [`${OWN}:${id}`, rowOf(id)]);
  if (error) throw new Error(error.message);
}
