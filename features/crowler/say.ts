import { rupees } from "@/lib/money";

export const money = (n: number) => rupees(n, 2);
export const pct = (n: number, digits = 2) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(digits)}%`;
export const tone = (n: number) => (n > 0 ? "up" : n < 0 ? "dn" : "");
export const dayName = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

export async function call<T>(url: string, body?: object): Promise<T> {
  const r = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined).then((x) => x.json()).catch(() => null);
  if (!r?.ok) throw new Error(r?.error ?? "No answer");
  return r.data as T;
}
