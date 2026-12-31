/* global SAGE, chrome, document */
const $ = (id) => document.getElementById(id), n = (v) => (v === null ? "–" : Math.round(v).toLocaleString()), litres = (ml) => `${(ml / 1000).toFixed(2).replace(/\.?0+$/, "")} l`;
const say = (t) => { $("said").textContent = t; };

function draw(d) {
  $("all").removeAttribute("aria-busy");
  $("steps").textContent = n(d.steps); $("steps-of").textContent = d.steps === null ? "nothing from your phone yet" : `of ${n(d.stepsGoal)}`; $("steps-bar").style.width = `${Math.min(100, ((d.steps || 0) / d.stepsGoal) * 100)}%`;
  $("burn-k").textContent = d.burned === null ? "Active" : "Burned"; $("burn").textContent = n(d.burned === null ? d.active : d.burned); $("burn-of").textContent = `kcal, ate ${n(d.eaten)}`;
  $("water").textContent = `${litres(d.water)} of ${litres(d.waterGoal)}`; $("water-bar").style.width = `${Math.min(100, (d.water / d.waterGoal) * 100)}%`;
  $("cups").replaceChildren(...d.cups.map((ml) => { const b = document.createElement("button"); b.type = "button"; b.textContent = `+${ml} ml`; b.onclick = () => send({ ml }, `${ml} ml added`); return b; }));
  const a = document.createElement("span"), b = document.createElement("span"); a.textContent = d.workout.name; b.textContent = d.workout.done ? `${d.workout.sets} set${d.workout.sets === 1 ? "" : "s"} done` : "today"; $("workout").replaceChildren(a, b);
  $("tasks").replaceChildren(...(d.tasks.length ? d.tasks : [{ title: "Nothing open", late: false }]).map((t) => { const li = document.createElement("li"), s = document.createElement("span"); s.textContent = t.title; s.title = t.title; li.append(s); if (t.late) { const m = document.createElement("small"); m.textContent = "late"; li.append(m); } return li; }));
}
async function call(body) {
  const r = await fetch(`${SAGE.home}/api/webhook/glance`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${SAGE.key}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }), j = await r.json();
  if (!j.ok) throw new Error(r.status === 401 ? "This key was replaced. Download the extension again from SAGE." : j.error);
  await chrome.storage.local.set({ glance: j.data });
  void chrome.action.setBadgeText({ text: `${Math.min(999, Math.round((j.data.water / j.data.waterGoal) * 100))}%` });
  draw(j.data);
}
async function send(body, done) {
  const all = document.querySelectorAll("button"); all.forEach((b) => { b.disabled = true; });
  try { await call(body); say(done); return true; } catch (e) { say(`That did not save. ${e.message}`); return false; } finally { document.querySelectorAll("button").forEach((b) => { b.disabled = false; }); }
}
$("home").href = `${SAGE.home}/dashboard`; $("workout").href = `${SAGE.home}/fitness?see=gym`;
$("add").onsubmit = async (e) => { e.preventDefault(); const task = $("what").value.trim(); if (task && await send({ task }, "Task added")) $("what").value = ""; };
$("side").onclick = async () => { const w = await chrome.windows.getCurrent(); await chrome.sidePanel.open({ windowId: w.id }); window.close(); };
// At the side it stays open, so it has to keep itself fresh, and it has no use for its own button.
if (window.innerWidth > 345 || window.innerHeight > 620) $("side").hidden = true;
chrome.storage.local.get("glance").then(({ glance }) => { if (glance && new Date(glance.at).toDateString() === new Date().toDateString()) draw(glance); });
const refresh = () => call().catch((e) => say(`Could not reach SAGE. ${e.message}`));
void refresh(); setInterval(() => { if (!document.hidden) void refresh(); }, 5 * 60_000);
