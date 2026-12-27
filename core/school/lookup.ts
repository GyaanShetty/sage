import { LESSONS, lessonAt, type Lesson } from "@/core/school/course";
import { TERMS } from "@/core/school/glossary";

const bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * The word and the lesson somebody means by a few typed or spoken words.
 *
 * An exact name always wins: "p/e" is two letters once the slash is gone, and
 * they are also in "capex" and "expense ratio".
 */
export function lookUp(topic: string): { term?: (typeof TERMS)[number]; lesson?: Lesson } {
  const said = topic.toLowerCase().replace(/^(?:an?|the)\s+/, "").trim(), q = bare(said);
  if (!q) return {};
  const term = TERMS.find((x) => bare(x.w) === q) ?? TERMS.find((x) => bare(x.w).startsWith(q) || (q.length > 3 && q.startsWith(bare(x.w))));
  const lesson = LESSONS.find((l) => bare(l.title) === q || l.id === q)
    ?? (term?.see ? lessonAt(term.see) : undefined)
    ?? LESSONS.find((l) => bare(l.title).includes(q))
    ?? LESSONS.find((l) => l.say.join(" ").toLowerCase().includes(said));
  return { term, lesson };
}
