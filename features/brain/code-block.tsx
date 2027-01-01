"use client";

import CodeBlock from "@tiptap/extension-code-block";
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { Diagram } from "@/components/diagram";

function Block({ node }: NodeViewProps) {
  return (
    <NodeViewWrapper className="bn-code">
      <pre spellCheck={false}><NodeViewContent<"code"> as="code" /></pre>
      {node.attrs.language === "mermaid" && <div contentEditable={false}><Diagram text={node.textContent} live /></div>}
    </NodeViewWrapper>
  );
}

/** Code as it always was, and a picture under it when it describes one. */
export const Code = CodeBlock.extend({ addNodeView: () => ReactNodeViewRenderer(Block) });
