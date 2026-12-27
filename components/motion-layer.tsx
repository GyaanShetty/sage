"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/** A hairline along the top edge: how far down the page you are. */
export function MotionLayer() {
  const pathname = usePathname();
  const line = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const main = document.querySelector("main");
    if (!main) return;
    let pending = 0;
    const draw = () => {
      pending = 0;
      const max = main.scrollHeight - main.clientHeight;
      if (line.current) line.current.style.transform = `scaleX(${max > 0 ? main.scrollTop / max : 0})`;
    };
    const onScroll = () => { pending ||= requestAnimationFrame(draw); };
    onScroll();
    main.addEventListener("scroll", onScroll, { passive: true });
    return () => { cancelAnimationFrame(pending); main.removeEventListener("scroll", onScroll); };
  }, [pathname]);

  return <div ref={line} className="scroll-progress" aria-hidden />;
}
