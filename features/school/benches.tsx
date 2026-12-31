"use client";

import { Lines as Waiting } from "@/components/skeleton";
import { useMemo, useState, type ComponentType } from "react";
import { Candles, Lines } from "@/components/candles";
import type { Bench } from "@/core/school/course";
import { basketSwing, bondPrice, candleSays, charges, climbBack, fill, gainsTax, monthly, optionValue, payoff, peThen, RATES, realValue, sized, worthOf, type Right, type Side } from "@/core/school/sums";
import type { Candle } from "@/core/stocks/read";
import { useFeed } from "@/lib/feed";
import { rupees } from "@/lib/money";
import { Curve, Grown, Knob, Knobs, lakh, Outs, pct, Pick } from "./parts";

const yrs = (n: number) => `${n} year${n === 1 ? "" : "s"}`;
const whole = (n: number) => Math.round(n).toLocaleString("en-IN");

/* ── what you are buying ─────────────────────────────────────────────── */

const QUEUE = [[1000, 180], [1000.5, 240], [1001.2, 420], [1002, 600], [1003.5, 380], [1006, 900], [1009.5, 1500]].map(([price, qty]) => ({ price, qty }));
function Book() {
  const [qty, set] = useState(100), f = fill(QUEUE, qty), over = (f.average / QUEUE[0].price - 1) * 100;
  return (
    <>
      <ol className="ms-book">
        {QUEUE.map((l, i) => (
          <li key={l.price} className={f.eaten[i] ? "on" : ""}>
            <span>{rupees(l.price, 2)}</span><i aria-hidden><b style={{ width: `${(l.qty / 1500) * 100}%` }}><u style={{ width: `${(f.eaten[i] / l.qty) * 100}%` }} /></b></i><span>{whole(l.qty)} for sale</span>
          </li>
        ))}
      </ol>
      <Knobs><Knob label="Shares you want, at any price" value={qty} set={set} min={10} max={4000} step={10} say={whole} /></Knobs>
      <Outs of={[{ k: "You pay, on average", v: rupees(f.average, 2) }, { k: "Last share cost", v: rupees(f.worst, 2) }, { k: "Over the price you saw", v: `${over.toFixed(2)}%` }]}
        note={over < 0.001 ? "Your order fits inside the first price. You get what you saw." : `Your own order moved the price. That cost ${rupees((f.average - QUEUE[0].price) * f.got)}, and no broker calls it a charge.`} />
    </>
  );
}

const STEPS = [500, 1000, 2000, 3000, 5000, 7500, 10_000, 20_000, 50_000, 100_000, 200_000, 500_000];
function Costs() {
  const [i, set] = useState(4), [n, setN] = useState(50), [day, setDay] = useState<"delivery" | "intraday">("delivery");
  const v = STEPS[i], b = charges("buy", v, day === "intraday"), s = charges("sell", v, day === "intraday"), both = b.total + s.total;
  const rows: [string, number, number][] = [["Securities tax", b.stt, s.stt], ["Stamp duty", b.stamp, s.stamp], ["Exchange and SEBI", b.exchange + b.sebi, s.exchange + s.sebi], ["GST on those", b.gst, s.gst], ["Demat, flat per sale", b.demat, s.demat]];
  return (
    <>
      <Pick label="Kind of trade" value={day} set={setDay} of={[["delivery", "Kept overnight"], ["intraday", "Same day"]]} />
      <Knobs>
        <Knob label="Size of the trade" value={i} set={set} min={0} max={STEPS.length - 1} say={(x) => rupees(STEPS[x])} />
        <Knob label="Times a year" value={n} set={setN} min={1} max={250} say={String} />
      </Knobs>
      <table className="ms-tab"><thead><tr><th /><th>Buying</th><th>Selling</th></tr></thead><tbody>{rows.map(([k, x, y]) => <tr key={k}><th>{k}</th><td>{rupees(x, 2)}</td><td>{rupees(y, 2)}</td></tr>)}</tbody></table>
      <Outs of={[{ k: "There and back", v: rupees(both, 2) }, { k: "The price has to rise", v: pct(both / v, 2) }, { k: `${n} times a year`, v: rupees(both * n) }]}
        note={s.demat / v > 0.002 ? `The flat ${rupees(RATES.demat, 2)} is ${pct(s.demat / v, 2)} of this sale on its own. Small trades pay the most.` : `${n} round trips take ${pct((both * n) / v, 0)} of ${rupees(v)} before you've been right about anything.`} />
    </>
  );
}

/* ── charts ──────────────────────────────────────────────────────────── */

function Candle_() {
  const [p, setP] = useState({ o: 98, h: 108, l: 92, c: 105 });
  // The high is the high: moving a price past it takes it along.
  const put = (k: keyof typeof p) => (n: number) => setP((was) => {
    const x = { ...was, [k]: n };
    if (k === "h") { x.o = Math.min(x.o, n); x.c = Math.min(x.c, n); x.l = Math.min(x.l, n); } else if (k === "l") { x.o = Math.max(x.o, n); x.c = Math.max(x.c, n); x.h = Math.max(x.h, n); } else { x.h = Math.max(x.h, n); x.l = Math.min(x.l, n); }
    return x;
  });
  const y = (v: number) => 180 - ((v - 80) / 40) * 170, up = p.c >= p.o, t = y(Math.max(p.o, p.c)), b = y(Math.min(p.o, p.c));
  return (
    <>
      <svg className={`ms-candle ${up ? "up" : "dn"}`} viewBox="0 0 320 190" role="img" aria-label={candleSays(p)}>
        <line x1="160" x2="160" y1={y(p.h)} y2={t} /><line x1="160" x2="160" y1={b} y2={y(p.l)} />
        <rect x="132" y={t} width="56" height={Math.max(2, b - t)} />
        {([["High", p.h, 0], ["Low", p.l, 0], ["Open", p.o, 1], ["Close", p.c, 1]] as const).map(([k, v, side]) => <g key={k}><line className="lead" x1={side ? 194 : 126} x2={side ? 226 : 94} y1={y(v)} y2={y(v)} /><text x={side ? 232 : 88} y={y(v) + 4} textAnchor={side ? "start" : "end"}>{k} {v}</text></g>)}
      </svg>
      <Knobs>{(["o", "h", "l", "c"] as const).map((k) => <Knob key={k} label={{ o: "Open", h: "High", l: "Low", c: "Close" }[k]} value={p[k]} set={put(k)} min={80} max={120} say={(n) => rupees(n)} />)}</Knobs>
      <Outs of={[{ k: "Open to close", v: `${up ? "+" : "−"}${Math.abs((p.c / p.o - 1) * 100).toFixed(1)}%`, tone: up ? "up" : "dn" }, { k: "Low to high", v: `${((p.h / p.l - 1) * 100).toFixed(1)}%` }]} note={candleSays(p)} />
    </>
  );
}

function Averages() {
  const f = useFeed<{ candles: Candle[] }>("/api/company?symbol=%5ENSEI"), [n, set] = useState(50);
  const shown = useMemo(() => f.data?.candles.slice(-420) ?? [], [f.data]);
  if (!shown.length) return <p className="waiting">{f.failed ? "The Nifty's history didn't arrive. The lesson stands without it." : <><Waiting label="Fetching the Nifty" /></>}</p>;
  const all = f.data!.candles, mean = (i: number) => (i < n - 1 ? null : all.slice(i - n + 1, i + 1).reduce((a, c) => a + c.c, 0) / n);
  let cross = 0, side = 0;
  for (let i = all.length - shown.length; i < all.length; i++) { const m = mean(i); if (m === null) continue; const s = Math.sign(all[i].c - m); if (side && s && s !== side) cross++; if (s) side = s; }
  return (
    <>
      <Candles candles={shown} whole={all} means={[n]} height={250} label={`The Nifty 50 with its ${n}-day average`} />
      <Knobs><Knob label="Days averaged" value={n} set={set} min={5} max={200} step={5} say={(x) => `${x} days`} /></Knobs>
      <Outs of={[{ k: "Crossed it", v: `${cross} times` }, { k: "Each crossing is", v: "a trade, if you follow it" }]} note={n < 30 ? "Turns quickly, and turns at nothing. Every false turn costs a round trip." : n > 120 ? "Calm, and late. By the time it turns, much of the move is over." : "Somewhere between twitchy and late. There is no length that is neither."} />
    </>
  );
}

/* ── worth ───────────────────────────────────────────────────────────── */

function Pe() {
  const [now, setNow] = useState(60), [g, setG] = useState(25), [y, setY] = useState(5), [then, setThen] = useState(25);
  const r = peThen(now, 1, g / 100, y, then);
  return (
    <>
      <Curve from={0} to={y} f={(t) => now * (1 + r.yearly) ** t * 10} at={y} x={(t) => (t ? yrs(t) : "today")} y={(v) => rupees(v)} label={`₹${now * 10} becomes ${rupees(r.price * 10)} in ${y} years`} />
      <Knobs>
        <Knob label="P/E you pay" value={now} set={setNow} min={5} max={120} say={(n) => `${n} times`} />
        <Knob label="Profit grows a year" value={g} set={setG} min={-10} max={50} say={(n) => `${n}%`} />
        <Knob label="P/E when you leave" value={then} set={setThen} min={5} max={120} say={(n) => `${n} times`} />
        <Knob label="You hold for" value={y} set={setY} min={1} max={15} say={yrs} />
      </Knobs>
      <Outs of={[{ k: "Your return a year", v: pct(r.yearly), tone: r.yearly >= 0 ? "up" : "dn" }, { k: "Profit became", v: `${r.eps.toFixed(1)} times` }, { k: "The price became", v: `${(r.price / now).toFixed(2)} times` }]}
        note={r.yearly < g / 100 - 0.01 ? `The company grew ${g}% a year and you didn't. The difference is what you overpaid.` : r.yearly > g / 100 + 0.01 ? "You made more than the business did, because somebody later paid more for the same rupee of profit." : "With the P/E unchanged, you earn what the business grows."} />
    </>
  );
}

function Dcf() {
  const [g, setG] = useState(12), [y, setY] = useState(10), [f, setF] = useState(4), [d, setD] = useState(12);
  const w = worthOf(100, g / 100, y, f / 100, d / 100), base = worthOf(100, 0.12, 10, 0.04, 0.12)!, top = w ? Math.max(w.far, ...w.path) : 1;
  return (
    <>
      {w && <div className="ms-dcf" role="img" aria-label={`${pct(w.far / w.total, 0)} of the answer is what happens after year ${y}`}>{w.path.map((v, i) => <i key={i} style={{ height: `${(v / top) * 100}%` }} />)}<i className="far" style={{ height: `${(w.far / top) * 100}%` }}><span>everything after</span></i></div>}
      <Knobs>
        <Knob label="Cash grows a year" value={g} set={setG} min={0} max={30} say={(n) => `${n}%`} />
        <Knob label="For" value={y} set={setY} min={3} max={15} say={yrs} />
        <Knob label="Then, forever" value={f} set={setF} min={0} max={9} step={0.5} say={(n) => `${n}%`} />
        <Knob label="Return you ask for" value={d} set={setD} min={8} max={18} step={0.5} say={(n) => `${n}%`} />
      </Knobs>
      {w ? <Outs of={[{ k: "Worth today", v: rupees(w.total) }, { k: "Against where you started", v: `${w.total >= base.total ? "+" : "−"}${Math.abs((w.total / base.total - 1) * 100).toFixed(0)}%` }, { k: "Of it, the part after that", v: pct(w.far / w.total, 0) }]} note="From ₹100 of cash this year. Most of the answer usually sits in the years nobody can see." />
        : <Outs of={[{ k: "Worth today", v: "no answer" }]} note="Growing forever faster than the return you ask for makes it worth an infinite amount. The guess is wrong, not the business." />}
    </>
  );
}

function Bond() {
  const [m, set] = useState(9), [y, setY] = useState(10), p = bondPrice(0.08, m / 100, y);
  return (
    <>
      <Curve from={4} to={14} f={(r) => bondPrice(0.08, r / 100, y)} at={m} x={(n) => `new bonds pay ${n}%`} y={(v) => `₹${v.toFixed(1)}`} label={`An 8% bond with ${y} years left is worth ₹${p.toFixed(1)}`} />
      <Knobs><Knob label="New bonds now pay" value={m} set={set} min={4} max={14} step={0.25} say={(n) => `${n}%`} /><Knob label="Years left on yours" value={y} set={setY} min={1} max={30} say={yrs} /></Knobs>
      <Outs of={[{ k: "Your ₹100 bond sells for", v: `₹${p.toFixed(2)}`, tone: p >= 100 ? "up" : "dn" }, { k: "If you wait it out", v: "₹100 back" }]} note={m > 8 ? "Nobody pays full price for 8% when a new one pays more. The longer it runs, the more that costs you." : m < 8 ? "Yours pays more than the new ones, so somebody will pay extra for it." : "Pays what new ones pay, so it sells for what it says."} />
    </>
  );
}

/* ── risk ────────────────────────────────────────────────────────────── */

function Size() {
  const [money, setMoney] = useState(200_000), [risk, setRisk] = useState(1), [entry, setEntry] = useState(400), [gap, setGap] = useState(5);
  const exit = entry * (1 - gap / 100), s = sized(money, risk / 100, entry, exit), full = s.cost > money * 0.985;
  return (
    <>
      <div className="ms-share" role="img" aria-label={`${pct(s.cost / money, 0)} of the account goes in, ${pct(s.loses / money)} of it can go`}><i style={{ width: `${(s.cost / money) * 100}%` }}><b style={{ width: `${(s.loses / Math.max(1, s.cost)) * 100}%` }} /></i></div>
      <Knobs>
        <Knob label="Whole account" value={money} set={setMoney} min={10_000} max={2_000_000} step={10_000} say={rupees} />
        <Knob label="Lose at most" value={risk} set={setRisk} min={0.25} max={10} step={0.25} say={(n) => `${n}% of it`} />
        <Knob label="Buying at" value={entry} set={setEntry} min={20} max={5000} step={10} say={rupees} />
        <Knob label="Out if it falls" value={gap} set={setGap} min={0.5} max={30} step={0.5} say={(n) => `${n}%, to ${rupees(entry * (1 - n / 100), 1)}`} />
      </Knobs>
      <Outs of={[{ k: "Buy", v: `${whole(s.shares)} shares` }, { k: "Which costs", v: rupees(s.cost) }, { k: "And can lose", v: rupees(s.loses), tone: "dn" }]} note={full ? "The exit is so close that the sum asks for more than you have. It stops at what the account holds." : `Ten of these going wrong in a row would leave ${pct((1 - risk / 100) ** 10, 0)} of the account.`} />
    </>
  );
}

function Recovery() {
  const [l, set] = useState(20), need = climbBack(l / 100);
  return (
    <>
      <Curve from={0} to={90} f={(x) => climbBack(x / 100) * 100} at={l} x={(n) => (n ? `lose ${n}%` : "lose nothing")} y={(v) => `+${v.toFixed(0)}%`} label={`After losing ${l}% you need ${pct(need, 0)} to get back`} />
      <Knobs><Knob label="You lose" value={l} set={set} min={1} max={90} say={(n) => `${n}%`} /></Knobs>
      <Outs of={[{ k: "To get back, it has to rise", v: pct(need, 0) }, { k: "At 12% a year that takes", v: `${(Math.log(1 + need) / Math.log(1.12)).toFixed(1)} years` }]} note={l >= 50 ? "The hole gets deeper faster than it looks. Not falling in is easier than climbing out." : "Small losses are nearly even. That stops being true quickly."} />
    </>
  );
}

function Spread() {
  const [n, setN] = useState(5), [link, setLink] = useState(0.3), s = basketSwing(0.32, n, link), floor = 0.32 * Math.sqrt(link);
  return (
    <>
      <Curve from={1} to={40} f={(x) => basketSwing(0.32, Math.max(1, x), link) * 100} at={n} x={(x) => `${x} compan${x === 1 ? "y" : "ies"}`} y={(v) => `± ${v.toFixed(0)}%`} label={`${n} companies swing ${pct(s, 0)} a year`} />
      <Knobs><Knob label="Companies you hold" value={n} set={setN} min={1} max={40} say={String} /><Knob label="How much they move together" value={link} set={setLink} min={0} max={1} step={0.05} say={(x) => x.toFixed(2)} /></Knobs>
      <Outs of={[{ k: "The basket swings", v: `± ${pct(s, 0)}` }, { k: "One alone swings", v: "± 32%" }, { k: "However many you add", v: `± ${pct(floor, 0)} at best` }]} note={link > 0.6 ? "They are close to being one company with several names. Ten banks is not ten things." : n > 20 ? "Past about twenty, another name adds work and hardly any calm." : "Each one that moves for its own reasons takes some of the swing out."} />
    </>
  );
}

/* ── funds ───────────────────────────────────────────────────────────── */

function Fees() {
  const [fee, set] = useState(1), [y, setY] = useState(25), [m, setM] = useState(10_000);
  const free = monthly(m, 0.12, y), paid = monthly(m, 0.12 - fee / 100, y), gone = free.end - paid.end;
  return (
    <>
      <Lines height={190} label={`With no fee ${lakh(free.end)}, with it ${lakh(paid.end)}`} sets={[{ name: `after ${fee}%`, v: paid.path.map((p) => p.end) }, { name: "no fee", v: free.path.map((p) => p.end) }]} say={lakh} />
      <Knobs><Knob label="Taken each year" value={fee} set={set} min={0} max={2.5} step={0.05} say={(n) => `${n.toFixed(2)}%`} /><Knob label="Put in a month" value={m} set={setM} min={500} max={100_000} step={500} say={rupees} /><Knob label="For" value={y} set={setY} min={1} max={40} say={yrs} /></Knobs>
      <Outs of={[{ k: "The fee took", v: lakh(gone), tone: "dn" }, { k: "Which is", v: `${pct(gone / free.end, 0)} of what you'd have had` }, { k: "You put in", v: lakh(free.put) }]} note="At 12% a year before the fee, which is an assumption and not a promise. The fee is the one part you get to choose." />
    </>
  );
}

function Sip() {
  const [m, setM] = useState(5000), [r, setR] = useState(12), [y, setY] = useState(20), [step, setStep] = useState(0), s = monthly(m, r / 100, y, step / 100);
  return (
    <>
      <Grown path={s.path} label={`${lakh(s.put)} put in becomes ${lakh(s.end)}`} />
      <Knobs><Knob label="Each month" value={m} set={setM} min={500} max={100_000} step={500} say={rupees} /><Knob label="Growing at" value={r} set={setR} min={0} max={18} step={0.5} say={(n) => `${n}% a year`} /><Knob label="For" value={y} set={setY} min={1} max={40} say={yrs} /><Knob label="Raised each year by" value={step} set={setStep} min={0} max={20} say={(n) => `${n}%`} /></Knobs>
      <Outs of={[{ k: "You'd have", v: lakh(s.end) }, { k: "You put in", v: lakh(s.put) }, { k: "Growth did", v: lakh(s.end - s.put), tone: "up" }]} note={`Half of the final amount arrived in the last ${y - s.path.findIndex((p) => p.end >= s.end / 2)} of ${yrs(y)}. Real returns come in lumps, not at ${r}% a year.`} />
    </>
  );
}

/* ── derivatives ─────────────────────────────────────────────────────── */

function Option() {
  const [right, setRight] = useState<Right>("call"), [side, setSide] = useState<Side>("buy"), [spot, setSpot] = useState(1000), [prem, setPrem] = useState(40);
  const K = 1000, p = payoff(right, side, K, prem, spot), even = right === "call" ? K + prem : K - prem;
  return (
    <>
      <div className="ms-row"><Pick label="Call or put" value={right} set={setRight} of={[["call", "Call"], ["put", "Put"]]} /><Pick label="Bought or sold" value={side} set={setSide} of={[["buy", "You bought it"], ["sell", "You sold it"]]} /></div>
      <Curve floor from={800} to={1200} f={(s) => payoff(right, side, K, prem, s)} at={spot} x={(n) => `share at ${rupees(n)}`} y={(v) => `${v >= 0 ? "+" : "−"}₹${Math.abs(v).toFixed(0)}`} label={`${side === "buy" ? "Bought" : "Sold"} ${right}, share at ${spot}: ${p.toFixed(0)}`} />
      <Knobs><Knob label="Share ends at" value={spot} set={setSpot} min={800} max={1200} step={5} say={rupees} /><Knob label={side === "buy" ? "Premium paid" : "Premium taken"} value={prem} set={setPrem} min={5} max={120} say={rupees} /></Knobs>
      <Outs of={[{ k: "You make, a share", v: `${p >= 0 ? "+" : "−"}${rupees(Math.abs(p))}`, tone: p >= 0 ? "up" : "dn" }, { k: "Even at", v: rupees(even) }, { k: "Worst case", v: side === "buy" ? `lose ${rupees(prem)}` : right === "call" ? "no limit" : `lose ${rupees(K - prem)}` }]}
        note={side === "buy" ? `Being right about the direction isn't enough. It has to go past ${rupees(even)}, and by the last day.` : `You keep ${rupees(prem)} at best. ${right === "call" ? "There is no ceiling on what a share can rise to, so there is none on what you can owe." : "If it falls hard you must buy at the old price."}`} />
    </>
  );
}

function Decay() {
  const [d, set] = useState(30), [spot, setSpot] = useState(1000), [vol, setVol] = useState(25), v = (x: number) => optionValue("call", spot, 1000, x, vol / 100), now = v(d), next = v(Math.max(0, d - 1));
  return (
    <>
      <Curve from={0} to={60} f={(x) => v(60 - x)} at={60 - d} x={(x) => (x ? "last day" : "60 days left")} y={(n) => rupees(n, 1)} label={`${d} days left, worth ${rupees(now, 1)}`} />
      <Knobs><Knob label="Days left" value={d} set={set} min={0} max={60} say={String} /><Knob label="Share price" value={spot} set={setSpot} min={900} max={1100} step={5} say={rupees} /><Knob label="Expected swing a year" value={vol} set={setVol} min={8} max={80} say={(n) => `${n}%`} /></Knobs>
      <Outs of={[{ k: "The call is worth", v: rupees(now, 2) }, { k: "Tomorrow, price unmoved", v: rupees(next, 2) }, { k: "Today cost you", v: d ? pct(1 - next / now) : "nothing left to lose", tone: "dn" }]} note={d <= 10 && spot <= 1000 ? "The last days take the most. Buyers of these mostly watch them melt." : "For a right to buy at ₹1,000. Drag the days down and watch the slope."} />
    </>
  );
}

/* ── keeping it ──────────────────────────────────────────────────────── */

function Tax() {
  const [g, setG] = useState(200_000), [m, setM] = useState(11), t = gainsTax(g, m), wait = gainsTax(g, 13);
  return (
    <>
      <div className="ms-share" role="img" aria-label={`You keep ${pct(t.keep / g, 0)}`}><i style={{ width: "100%" }}><b style={{ width: `${(t.tax / g) * 100}%` }} /></i></div>
      <Knobs><Knob label="Profit on the sale" value={g} set={setG} min={10_000} max={2_000_000} step={10_000} say={rupees} /><Knob label="Held for" value={m} set={setM} min={1} max={36} say={(n) => `${n} month${n === 1 ? "" : "s"}`} /></Knobs>
      <Outs of={[{ k: "Tax", v: rupees(t.tax), tone: "dn" }, { k: "You keep", v: rupees(t.keep) }, { k: t.kind === "long" ? "Long-term rate" : "Short-term rate", v: `${pct(t.rate)} and cess` }]}
        note={t.kind === "short" ? (t.tax > wait.tax ? `Sold after twelve months instead, the tax would be ${rupees(wait.tax)}. That is ${rupees(t.tax - wait.tax)} for waiting ${13 - m} month${13 - m === 1 ? "" : "s"}, if the price holds.` : "") : `The first ${rupees(RATES.ltcgFree)} of long-term profit each year is free. This used ${rupees(t.free)} of it.`} />
    </>
  );
}

function Inflation() {
  const [r, setR] = useState(6.5), [slab, setSlab] = useState(30), [i, setI] = useState(6), [y, setY] = useState(10), v = realValue(100_000, r / 100, slab / 100, i / 100, y);
  const path = (f: number) => Array.from({ length: y + 1 }, (_, k) => 100_000 * f ** k);
  return (
    <>
      <Lines height={190} label={`The statement says ${lakh(v.says)}, and it buys what ${lakh(v.buys)} buys today`} sets={[{ name: "it buys", v: path(1 + v.yearly) }, { name: "it says", v: path(1 + (r / 100) * (1 - slab / 100)) }]} say={lakh} />
      <Knobs><Knob label="The deposit pays" value={r} set={setR} min={2} max={10} step={0.25} say={(n) => `${n}%`} /><Knob label="Your tax slab" value={slab} set={setSlab} min={0} max={30} step={5} say={(n) => `${n}%`} /><Knob label="Prices rise" value={i} set={setI} min={1} max={12} step={0.5} say={(n) => `${n}% a year`} /><Knob label="For" value={y} set={setY} min={1} max={30} say={yrs} /></Knobs>
      <Outs of={[{ k: "₹1 lakh now buys, by then", v: lakh(v.buys), tone: v.buys >= 100_000 ? "up" : "dn" }, { k: "The statement says", v: lakh(v.says) }, { k: "Really growing at", v: `${pct(v.yearly, 2)} a year`, tone: v.yearly >= 0 ? "up" : "dn" }]} note={v.yearly < 0 ? "Safe from falling, and shrinking anyway. The bank won't say so on the statement." : "Ahead of prices after tax. Most deposits aren't."} />
    </>
  );
}

const ALL: Record<Bench, ComponentType> = {
  book: Book, charges: Costs, candle: Candle_, averages: Averages, pe: Pe, dcf: Dcf, bond: Bond, size: Size, recovery: Recovery, spread: Spread,
  fees: Fees, sip: Sip, option: Option, decay: Decay, tax: Tax, inflation: Inflation,
};
export function BenchFor({ id }: { id: Bench }) { const B = ALL[id]; return <div className="ms-bench"><B /></div>; }

/** Every bench by itself, for when it's the sum you want and not the lesson. */
export const TOOLS: { bench: Bench; lesson: string; name: string }[] = [
  { bench: "sip", lesson: "sip", name: "Monthly investing" }, { bench: "size", lesson: "size", name: "How many to buy" }, { bench: "charges", lesson: "costs", name: "What a trade costs" }, { bench: "tax", lesson: "tax", name: "Tax on a sale" },
  { bench: "fees", lesson: "fees", name: "What a fee takes" }, { bench: "inflation", lesson: "inflation", name: "After inflation" }, { bench: "pe", lesson: "pe", name: "Paying a high P/E" }, { bench: "dcf", lesson: "dcf", name: "What it's worth" },
  { bench: "recovery", lesson: "drawdown", name: "Climbing back" }, { bench: "spread", lesson: "spread", name: "Spreading it" }, { bench: "bond", lesson: "bond", name: "Bond prices" }, { bench: "option", lesson: "option", name: "Option payoff" }, { bench: "decay", lesson: "decay", name: "Option decay" },
  { bench: "averages", lesson: "averages", name: "Moving averages" }, { bench: "book", lesson: "order", name: "The order queue" }, { bench: "candle", lesson: "candle", name: "Build a candle" },
];
