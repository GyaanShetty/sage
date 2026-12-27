import { NextResponse } from "next/server";
import { readRegisters } from "@/core/registers";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/** The school, the vault and the product desk in a few figures each. */
export async function GET() {
  return NextResponse.json({ ok: true, data: await readRegisters() });
}
