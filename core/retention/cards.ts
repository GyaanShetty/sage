import { startOfTodayUtc, tzDay } from "@/lib/config";
import { generateObject } from "ai";
import { z } from "zod";
import { getModel } from "@/infrastructure/llm";
import { ahead, deck, schedule, type Deck, type Row } from "./schedule";
import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";

export interface Card {
  id: string;
  front: string;
  back: string;
  source: string;
  from?: string;
  dueAt: string;     // ISO
}
type Stored = Omit<Card, "id"> & Row & { /** Every answer given, with its day, so the timing can be fitted to one person later. */ log?: [string, number][] };

const TYPE = "review.card";

/** What is due, and how the whole pile stands. Each card says how long every answer would put it away for. */
export async function readDeck(limit = 30, now = new Date()): Promise<{ cards: (Pick<Card, "id" | "front" | "back" | "source" | "from"> & { ahead: number[] })[] } & Deck> {
  const rows: (Stored & { id: string })[] = [], page = 1000;
  // A read stops at a thousand rows whatever it is asked for.
  for (let from = 0; from < 10 * page; from += page) {
    const { data, error } = await db.from("Event").select("id, payload").eq("userId", DEFAULT_USER_ID).eq("type", TYPE).order("payload->>dueAt").order("id").range(from, from + page - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []).map((r) => ({ id: r.id as string, ...(r.payload as Stored) })));
    if ((data?.length ?? 0) < page) break;
  }
  const due = rows.filter((r) => !(Date.parse(r.dueAt) > now.getTime())).slice(0, limit);
  return { ...deck(rows, now, tzDay), cards: due.map((r) => ({ id: r.id, front: r.front, back: r.back, source: r.source, ...(r.from ? { from: r.from } : {}), ahead: ahead(r, now) })) };
}

/** `at` is when it was answered. An answer that waited, for a card answered again since, changes nothing. */
export async function gradeCard(id: string, grade: number, at = new Date()): Promise<"saved" | "gone" | "failed"> {
  const { data, error: bad } = await db.from("Event").select("payload").eq("id", id).eq("userId", DEFAULT_USER_ID).eq("type", TYPE).maybeSingle();
  const c = data?.payload as Stored | undefined;
  if (bad) return "failed";
  if (!c) return "gone";
  if (c.last && Date.parse(c.last) >= at.getTime()) return "saved";
  const { dueInDays, ...next } = schedule(c, grade, at), rest = { ...c };
  delete rest.ease;
  const { error } = await db.from("Event").update({ payload: { ...rest, ...next, dueAt: new Date(at.getTime() + dueInDays * 864e5).toISOString(), log: [...(c.log ?? []), [tzDay(at), Math.min(5, Math.max(0, Math.round(grade) || 0))]].slice(-60) } }).eq("id", id);
  return error ? "failed" : "saved";
}

/** `from` is a page in here the card came from, such as a place in a book. */
export async function addCards(cards: { front: string; back: string }[], source: string, from?: string): Promise<number> {
  const rows = cards.filter((c) => c.front?.trim() && c.back?.trim()).map((c) => ({
    id: crypto.randomUUID(), userId: DEFAULT_USER_ID, type: TYPE,
    payload: { front: c.front.trim(), back: c.back.trim(), source, ...(from ? { from } : {}), reps: 0, dueAt: new Date().toISOString() },
  }));
  if (!rows.length) return 0;
  const { error } = await db.from("Event").insert(rows);
  if (error) throw new Error(error.message);
  return rows.length;
}

const genSchema = z.object({ cards: z.array(z.object({ front: z.string(), back: z.string() })) });

/** Generate review cards from the day's learning — notes + morning synthesis +
 *  learned memories — so consumption becomes retained knowledge. Once/day. */
export async function generateDailyCards(): Promise<number> {
  const day = tzDay(new Date());
  const { data: already } = await db.from("Event").select("id")
    .eq("userId", DEFAULT_USER_ID).eq("type", "review.generated")
    .gte("createdAt", startOfTodayUtc()).limit(1).maybeSingle();
  if (already) return 0;

  const model = getModel("fast");
  if (!model) return 0;

  const since = new Date(Date.now() - 26 * 3600e3).toISOString();
  const [{ data: notes }, { data: mems }, { data: syn }] = await Promise.all([
    db.from("Note").select("title").eq("userId", DEFAULT_USER_ID).gte("updatedAt", since).limit(10),
    db.from("Memory").select("content").eq("userId", DEFAULT_USER_ID).gte("createdAt", since).limit(15),
    db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", "morning.synthesis").order("createdAt", { ascending: false }).limit(1).maybeSingle(),
  ]);

  const synData = (syn?.payload as { data?: { summary?: string; connections?: string[] } } | null)?.data;
  const material = [
    ...(notes ?? []).map((n) => `Note: ${n.title}`),
    ...(mems ?? []).map((m) => `Learned: ${m.content}`),
    synData?.summary ? `Morning read: ${synData.summary}` : "",
    ...(synData?.connections ?? []),
  ].filter(Boolean).join("\n");
  if (!material) return 0;

  const { object } = await generateObject({
    model, schema: genSchema,
    system: "Turn today's learning into 3-6 concise spaced-repetition flashcards. Front = a sharp question; back = a crisp answer. Only genuinely worth-remembering concepts; skip trivia and anything time-bound.",
    prompt: material,
  }).catch(() => ({ object: { cards: [] } }));

  const n = await addCards(object.cards, "daily");
  await db.from("Event").insert({ id: crypto.randomUUID(), userId: DEFAULT_USER_ID, type: "review.generated", payload: { day, n } });
  return n;
}
