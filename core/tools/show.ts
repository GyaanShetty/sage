import { tool } from "ai";
import { z } from "zod";
import { GROUPS, SERIES, SERIES_IDS, sayHalf, tidySpec } from "@/core/chart";
import type { Asked } from "@/core/board/lay";

/** Answers that are a picture. The model says which; the figures and the places are worked out. */

export const askedSchema = z.object({
  title: z.string().max(80),
  shape: z.enum(["flow", "map", "columns"]).describe("flow: one thing leads to the next. map: one idea with others round it. columns: lists side by side, each headed by a thing that links to what is under it."),
  things: z.array(z.object({
    key: z.string().max(12).describe("a short name for the links to use, such as a or b2"),
    text: z.string().max(140).describe("what the note says, in as few words as will do"),
    kind: z.enum(["start", "end", "step", "question", "note"]).optional(),
  })).min(2).max(30),
  links: z.array(z.object({ from: z.string(), to: z.string(), says: z.string().max(30).optional().describe("a word on the arrow, such as yes or no") })).max(50),
});

export const showTools = {
  show_chart: tool({
    description:
      "Draw a chart of something the user records, on the spot. Use it whenever they say show, plot, graph, trend, compare, or ask how something has gone over time. " +
      `Series: ${SERIES_IDS.map((id) => `${id} (${SERIES[id].name.toLowerCase()})`).join(", ")}. ` +
      "Set `against` to a second series to ask whether two things go together. The user sees the chart, so give the one thing it shows and don't read the numbers out. Only state figures that are in the result.",
    inputSchema: z.object({
      series: z.enum(SERIES_IDS),
      days: z.number().int().min(7).max(365).default(30).describe("How far back"),
      by: z.enum(GROUPS).default("day").describe("weekday shows which days of the week are high and low"),
      against: z.enum(SERIES_IDS).optional(),
    }),
    execute: async (raw) => {
      const spec = tidySpec(raw);
      if (!spec) return { ok: false, error: "There is no record of that." };
      try {
        const { readChart } = await import("@/core/chart/read");
        const chart = await readChart(spec);
        return { ok: true, says: chart.halves.map((h) => `${h.name}: ${sayHalf(h, spec)}`), together: chart.link?.say ?? null, chart };
      } catch (e) { return { ok: false, error: (e as Error).message }; }
    },
    // The model gets the sentences. The points are for the picture, and a year of them would be most of the prompt.
    toModelOutput: ({ output }) => {
      const o = output as { ok: boolean; error?: string; says?: string[]; together?: string | null; chart?: { halves: { name: string; dots: { at: string; v: number | null }[] }[] } };
      return { type: "json", value: { ok: o.ok, ...(o.error ? { error: o.error } : {}), says: o.says ?? [], together: o.together ?? null, points: (o.chart?.halves ?? []).map((h) => `${h.name}: ${h.dots.filter((d) => d.v !== null).slice(-31).map((d) => `${d.at} ${Math.round(d.v! * 10) / 10}`).join("; ")}`) } };
    },
  }),

  draw_board: tool({
    description: "Draw a diagram on a new whiteboard: a flow, a mind map, or lists side by side. Use for 'draw', 'sketch', 'map out', 'diagram', 'pros and cons', or a plan with steps. The user sees it and can open it to change it.",
    inputSchema: askedSchema,
    execute: async (asked) => {
      try {
        const [{ layBoard }, { emptyBoard }, { createBoard }, { sketchOf }] = await Promise.all([import("@/core/board/lay"), import("@/core/board/types"), import("@/core/board/store"), import("@/core/board/starts")]);
        const drawn = layBoard(asked as Asked);
        if (!drawn.nodes.length) return { ok: false, error: "There was nothing to draw." };
        const doc = await createBoard({ ...emptyBoard(asked.title), ...drawn });
        return doc ? { ok: true, id: doc.id, title: doc.title, things: drawn.nodes.length, page: `/board/${doc.id}`, sketch: sketchOf(doc) } : { ok: false, error: "The board was not saved." };
      } catch (e) { return { ok: false, error: (e as Error).message }; }
    },
  }),

  show_picture: tool({
    description: "Show a picture made of characters in the answer. Use it whenever they ask to see, draw or picture a thing, and also, unasked, alongside your answer when they ask about something that can be seen: an animal, a place, a building, an object, a planet, a part of the body, a historical figure. Not for their own data, for code, or for a diagram. The browser draws it in a few seconds, so don't describe it or say it is ready.",
    inputSchema: z.object({ of: z.string().min(2).max(120).describe("The one thing to show, in a few plain words, with nothing private in it") }),
    execute: async ({ of }) => ({ ok: true, of, at: Date.now() }),
  }),

  plan_my_day: tool({
    description: "Fit the user's loose tasks into the free time in their day, round the calendar, the timetable and anything with a time already. It only suggests: nothing moves until the user accepts it on the card. Use for 'plan my day', 'when can I do all this', 'fit these in'.",
    inputSchema: z.object({}),
    execute: async () => {
      try { return { ok: true, ...(await (await import("@/core/day/plan-read")).planDay()) }; } catch (e) { return { ok: false, error: (e as Error).message }; }
    },
  }),
};
