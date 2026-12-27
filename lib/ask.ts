export async function ask<T>(url: string, body?: object): Promise<T> {
  const r = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined).then((x) => x.json()).catch(() => null);
  if (!r?.ok) throw new Error(r?.error ?? "No connection.");
  return r.data as T;
}
