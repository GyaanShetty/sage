"use client";

import { useEffect } from "react";
import { PageHead } from "@/components/page";
import { Standby } from "@/components/standby";
import { recoverFromStaleChunk, reportCrash } from "@/lib/crash";

/**
 * The boundary that matters most, because it is the one that fires.
 *
 * A route boundary inside the shell fails only the page. The nav, the clock,
 * the launcher and the status bar stay mounted and working, so a page that
 * throws costs one page rather than the application — the same bargain
 * TileGuard makes for a single pane, one level up.
 *
 * `reset()` re-renders the route. That genuinely fixes the common case, which
 * is a tile that read one bad payload from an endpoint that is fine on the
 * next request.
 */
export default function ShellError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // A stale chunk is not worth reporting: it is a deploy artefact, not a bug.
    if (!recoverFromStaleChunk(error)) reportCrash(error, "shell-error");
  }, [error]);

  return (
    <div className="pg">
      <PageHead title="This page stopped" facts={["Only this one. Everything else is still running."]}>
        <button className="act go" onClick={reset}>Try again</button>
        <button className="act" onClick={() => window.location.reload()}>Reload SAGE</button>
      </PageHead>
      <Standby sight="gyro" title={error.message || "It gave no reason"}>{error.digest ? `Reference ${error.digest}. It has been written to the log.` : "It has been written to the log."}</Standby>
    </div>
  );
}
