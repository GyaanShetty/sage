/** Asks the server, and always comes back with something that can be said. */
export async function call(url: string, method: string, body?: unknown): Promise<{ ok: boolean; error?: string; data?: unknown; missing?: boolean }> {
  return fetch(url, { method, ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}) }).then((r) => r.json()).catch(() => ({ ok: false, error: "SAGE didn't answer. Check the connection and try again." }));
}
