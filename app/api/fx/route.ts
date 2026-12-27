import { NextResponse } from "next/server";
import { rupeeRates } from "@/infrastructure/markets/fx";

export const dynamic = "force-dynamic";

export interface FxRate {
  pair: string;
  rate: number;
}

const SHOWN = ["USD", "EUR", "GBP", "JPY"];

/** Rupees per unit, for display. The yen is quoted per hundred, as it is everywhere. */
export async function GET() {
  const rates = await rupeeRates();
  const data: FxRate[] = SHOWN.filter((c) => rates[c]).map((c) => ({ pair: `${c}/INR`, rate: c === "JPY" ? rates[c] * 100 : rates[c] }));
  return NextResponse.json({ ok: true, data });
}
