import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export const maxDuration = 30;

/** Best first. Live models are retired every few months, and the browser moves
 *  down the list when one will not open. */
const LIVE_MODELS = [...new Set([process.env.SAGE_LIVE_MODEL, "gemini-live-1", "gemini-4-live", "gemini-2.5-flash-native-audio-preview-12-2025"].filter((m): m is string => !!m))];

/**
 * Mints a short-lived ephemeral token so the browser can open a realtime
 * Live API WebSocket directly to Gemini (full-duplex voice with barge-in)
 * without ever seeing the real API key.
 */
export async function POST(req: Request) {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey) return NextResponse.json({ ok: false, error: "No API key configured" }, { status: 500 });

  // The line is between the browser and Google, so this is the only place that
  // can write down why the last one ended.
  const { why } = (await req.json().catch(() => ({}))) as { why?: unknown };
  if (typeof why === "string" && why) console.warn(`[live] line ended: ${why.replace(/[\r\n]+/g, " ").slice(0, 240)}`);

  try {
    const client = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1alpha" } });
    const token = await client.authTokens.create({
      config: {
        uses: 1,
        expireTime: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        newSessionExpireTime: new Date(Date.now() + 2 * 60 * 1000).toISOString(),
      },
    });
    return NextResponse.json({ ok: true, data: { token: token.name, models: LIVE_MODELS } });
  } catch (err) {
    const message = err instanceof Error ? err.message : "token mint failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
