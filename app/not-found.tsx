import Link from "next/link";
import type { Metadata } from "next";
import { Standby } from "@/components/standby";

export const metadata: Metadata = {
  title: "Not found",
  description: "That address does not exist in SAGE.",
};

/** A mistyped address, or a link to something since deleted. Both want a way back. */
export default function NotFound() {
  return (
    <main style={{ minHeight: "100dvh", display: "flex", background: "var(--deep, #070708)" }}>
      <Standby sight="gyro"
        title="Nothing at this address"
        actions={<><Link className="act go" href="/dashboard">Dashboard</Link><Link className="act" href="/workspace">Workspace</Link><Link className="act" href="/chat">Ask SAGE where it went</Link></>}
      >
        It was mistyped, or what was here has been deleted.
      </Standby>
    </main>
  );
}
