import { render, type LoopId } from "@/core/sound/synth";

/** The arithmetic, off the page's own thread. */
self.onmessage = (e: MessageEvent<LoopId>) => {
  const l = render(e.data, (Date.now() % 997) + 1);
  (self as unknown as Worker).postMessage({ id: e.data, rate: l.rate, data: l.data }, [l.data[0].buffer, l.data[1].buffer]);
};
