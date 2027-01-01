import { Extension } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { LINK, TAG } from "@/core/brain";
import { Code } from "./code-block";

export const again = new PluginKey<DecorationSet>("brain-links");

/**
 * [[Links]] and #tags, drawn while they stay plain words.
 *
 * Nothing is added to the document. The brackets are put away unless the caret
 * is inside them, so a note reads clean and can still be edited as written.
 */
function draw(state: EditorState, known: (title: string) => boolean): DecorationSet {
  const out: Decoration[] = [], { from, to, empty } = state.selection, code = state.schema.marks.code;
  state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    if (node.type.name === "codeBlock") return false;
    const text = node.textBetween(0, node.content.size, undefined, "\ufffc"), at = pos + 1, taken: [number, number][] = [];
    for (const m of text.matchAll(LINK)) {
      const a = at + m.index, b = a + m[0].length, title = m[1].trim();
      if (code && state.doc.rangeHasMark(a, b, code)) continue;
      taken.push([a, b]);
      const inside = empty && from >= a && to <= b, open = m[3] ? a + m[0].lastIndexOf("|") + 1 : a + 2;
      out.push(Decoration.inline(a, b, { class: `bn-l${known(title) ? "" : " new"}`, "data-to": title }));
      if (!inside) out.push(Decoration.inline(a, open, { class: "bn-hide" }), Decoration.inline(b - 2, b, { class: "bn-hide" }));
    }
    for (const m of text.matchAll(TAG)) {
      const a = at + m.index, b = a + m[0].length;
      if (!taken.some(([x, y]) => a < y && b > x) && !(code && state.doc.rangeHasMark(a, b, code))) out.push(Decoration.inline(a, b, { class: "bn-t", "data-tag": m[1].toLowerCase() }));
    }
    return false;
  });
  return DecorationSet.create(state.doc, out);
}

/** What a note can hold. Everything that opens one uses this list: an editor that lacks a part of it throws that part away. */
export const parts = (known: (title: string) => boolean, hint: string) => [
  StarterKit.configure({ codeBlock: false, heading: { levels: [1, 2, 3] }, link: { openOnClick: true, HTMLAttributes: { rel: "noreferrer noopener", target: "_blank" } } }),
  Code, TaskList, TaskItem.configure({ nested: true }), Placeholder.configure({ placeholder: hint }),
  Extension.create({
    name: "brainLinks",
    addProseMirrorPlugins: () => [new Plugin<DecorationSet>({
      key: again,
      state: { init: (_, s) => draw(s, known), apply: (tr, was, _old, s) => (tr.docChanged || tr.selectionSet || tr.getMeta(again) ? draw(s, known) : was) },
      props: { decorations: (s) => again.getState(s) },
    })],
  }),
];
