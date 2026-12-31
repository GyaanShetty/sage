// SAGE on your Home Screen and Lock Screen. Runs in the free Scriptable app.
// The line above holds a private key: treat this script like a password.
const INK = new Color("#f2f2f2"), DIM = new Color("#a3a3a3"), GROUND = new Color("#141414"), TRACK = new Color("#333333");
const api = async (body) => {
  const r = new Request(`${SAGE.home}/api/webhook/glance`);
  r.headers = { Authorization: `Bearer ${SAGE.key}`, "Content-Type": "application/json" };
  r.timeoutInterval = 15;
  if (body) { r.method = "POST"; r.body = JSON.stringify(body); }
  const j = await r.loadJSON();
  if (!j.ok) throw new Error(j.error === "unauthorized" ? "This key was replaced. Copy the script again." : j.error);
  return j.data;
};
const fm = FileManager.local(), kept = fm.joinPath(fm.cacheDirectory(), "sage-glance.json");
const load = async () => {
  try { const d = await api(); fm.writeString(kept, JSON.stringify(d)); return { d }; } catch (e) {
    return fm.fileExists(kept) ? { d: JSON.parse(fm.readString(kept)), old: true } : { error: String(e.message || e) };
  }
};
const n = (v) => (v === null || v === undefined ? "–" : Math.round(v).toLocaleString());
const litres = (ml) => (ml / 1000).toFixed(2).replace(/\.?0+$/, "");
const isToday = (d) => new Date(d.at).toDateString() === new Date().toDateString();

function ring(of, size) {
  const c = new DrawContext(), mid = size / 2, dot = size / 9, r = mid - dot;
  c.size = new Size(size, size); c.opaque = false; c.respectScreenScale = true;
  const arc = (to, color) => { c.setFillColor(color); for (let a = 0; a <= to * 360; a += 3) { const t = ((a - 90) * Math.PI) / 180; c.fillEllipse(new Rect(mid + r * Math.cos(t) - dot / 2, mid + r * Math.sin(t) - dot / 2, dot, dot)); } };
  arc(1, TRACK); if (of > 0) arc(Math.min(1, of), INK);
  return c.getImage();
}
function text(on, s, size, color = INK, weight = "regular") {
  const t = on.addText(String(s)); t.textColor = color; t.lineLimit = 1; t.minimumScaleFactor = 0.6;
  t.font = weight === "light" ? Font.lightSystemFont(size) : weight === "medium" ? Font.mediumSystemFont(size) : Font.systemFont(size);
  return t;
}
function figure(on, label, value, of) {
  const s = on.addStack(); s.layoutVertically();
  text(s, label, 12, DIM); text(s, value, 24, INK, "light"); if (of) text(s, of, 12, DIM);
  return s;
}
function button(on, ml) {
  const b = on.addStack(); b.backgroundColor = new Color("#2a2a2a"); b.cornerRadius = 12; b.setPadding(8, 12, 8, 12);
  b.url = `scriptable:///run/${encodeURIComponent(Script.name())}?drink=${ml}`;
  text(b, `+${ml}`, 13, INK, "medium");
}
const burnedOf = (d) => (d.burned === null ? [`${n(d.active)}`, "kcal active"] : [`${n(d.burned)}`, "kcal burned"]);

function lock(d, family) {
  const w = new ListWidget();
  w.url = `${SAGE.home}/fitness`;
  if (family === "accessoryInline") text(w, `${n(d.steps)} steps, ${litres(d.water)} l`, 13);
  else if (family === "accessoryCircular") { w.addAccessoryWidgetBackground = true; const s = w.addStack(); s.layoutVertically(); s.centerAlignContent(); const a = text(w, litres(d.water), 18, INK, "medium"), b = text(w, `of ${litres(d.waterGoal)} l`, 10); a.centerAlignText(); b.centerAlignText(); }
  else { text(w, `${n(d.steps)} steps`, 15, INK, "medium"); text(w, `${burnedOf(d).join(" ")}`, 13); text(w, `${litres(d.water)} of ${litres(d.waterGoal)} l water`, 13); }
  return w;
}
function home(d, family, old) {
  const w = new ListWidget(); w.backgroundColor = GROUND; w.setPadding(16, 16, 14, 16); w.url = `${SAGE.home}/fitness`;
  const [kcal, what] = burnedOf(d);
  if (family === "small") {
    // A small widget is one button, so the drinks are on the larger ones.
    const line = (of, value, label) => {
      const row = w.addStack(); row.centerAlignContent(); row.addImage(ring(of, 36)).imageSize = new Size(36, 36); row.addSpacer(10);
      const s = row.addStack(); s.layoutVertically(); text(s, value, 19, INK, "light"); text(s, label, 11, DIM);
    };
    line(d.stepsGoal ? (d.steps || 0) / d.stepsGoal : 0, n(d.steps), "steps"); w.addSpacer();
    line(d.waterGoal ? d.water / d.waterGoal : 0, `${litres(d.water)} l`, `water, of ${litres(d.waterGoal)}`); w.addSpacer();
    text(w, `${kcal} ${what}`, 12, DIM);
    return w;
  }
  const row = w.addStack(); row.topAlignContent();
  figure(row, "Steps", n(d.steps), `of ${n(d.stepsGoal)}`); row.addSpacer(); figure(row, what === "kcal burned" ? "Burned" : "Active", kcal, `ate ${n(d.eaten)}`); row.addSpacer(); figure(row, "Water", `${litres(d.water)} l`, `of ${litres(d.waterGoal)} l`);
  w.addSpacer();
  if (family === "large") {
    text(w, "To do", 12, DIM); w.addSpacer(6);
    if (!d.tasks.length) text(w, "Nothing open", 15);
    for (const t of d.tasks) { const s = w.addStack(); s.url = `${SAGE.home}/workspace`; text(s, t.title, 15); s.addSpacer(); if (t.late) text(s, "late", 12, DIM); w.addSpacer(7); }
    w.addSpacer();
  }
  const foot = w.addStack(); foot.centerAlignContent();
  const gym = foot.addStack(); gym.layoutVertically(); gym.url = `${SAGE.home}/fitness?see=gym`; text(gym, d.workout.name, 14, INK, "medium"); text(gym, old ? "Offline, last seen" : d.workout.done ? `${d.workout.sets} set${d.workout.sets === 1 ? "" : "s"} done` : "today", 12, DIM);
  foot.addSpacer(); d.cups.slice(0, 2).forEach((ml, i) => { if (i) foot.addSpacer(6); button(foot, ml); });
  return w;
}
function sorry(why) { const w = new ListWidget(); w.backgroundColor = GROUND; text(w, "SAGE", 13, DIM); w.addSpacer(6); const t = text(w, why, 13); t.lineLimit = 5; return w; }

const ask = args.queryParameters || {};
if (!config.runsInWidget && ask.drink) {
  const a = new Alert();
  try { const d = await api({ ml: Number(ask.drink) }); fm.writeString(kept, JSON.stringify(d)); a.title = `${ask.drink} ml added`; a.message = `${litres(d.water)} of ${litres(d.waterGoal)} litres today.`; } catch (e) { a.title = "That did not save"; a.message = String(e.message || e); }
  a.addAction("Done"); await a.presentAlert();
} else {
  const { d, old, error } = await load(), family = config.widgetFamily || "medium";
  // Yesterday's figures are not today's: a new day starts from nothing.
  const day = d && !isToday(d) ? { ...d, steps: null, active: 0, burned: null, eaten: 0, water: 0, workout: { ...d.workout, done: false, sets: 0 } } : d;
  const w = !d ? sorry(error) : family.startsWith("accessory") ? lock(day, family) : home(day, family === "extraLarge" ? "large" : family, old);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60_000);
  if (config.runsInWidget) Script.setWidget(w); else await w.presentMedium();
}
Script.complete();
