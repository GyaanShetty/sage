"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Anchor, CloudRain, Crosshair, Locate, Minus, Moon, Navigation, Plane, Plus, Route, Satellite, Search, Swords, Sun, TrafficCone, Waves, Wind, X, type LucideIcon,
} from "lucide-react";
import { AtlasMap, type AtlasControls, type Ground, type Quake, type Storm } from "./atlas-map";
import { isNight } from "./night";
import { asArray } from "@/lib/as-array";
import { useLive } from "@/lib/live";
import { TZ } from "@/lib/config";
import "./atlas.css";

/**
 * The world, with everything known about it laid over the top.
 *
 * One map edge to edge and the readouts floating on it, because the subject is
 * the planet and nothing beside it is worth taking width from it.
 */

interface Launch { id: string; name: string; provider: string; at: string; pad: string }
interface World { quakes: Quake[]; storms: Storm[]; launches: Launch[]; down: string[] }

const HOME = { lat: 12.9716, lon: 77.5946, label: "Bengaluru", zone: TZ };
const CITIES = [
  { zone: "America/New_York", lat: 40.7128, lon: -74.006, label: "New York" },
  { zone: "Europe/London", lat: 51.5072, lon: -0.1276, label: "London" },
  HOME,
  { zone: "Asia/Singapore", lat: 1.3521, lon: 103.8198, label: "Singapore" },
  { zone: "Asia/Tokyo", lat: 35.6762, lon: 139.6503, label: "Tokyo" },
];

const LAYERS: Record<string, { name: string; icon: LucideIcon }> = {
  seismic: { name: "Earthquakes", icon: Waves },
  storms: { name: "Cyclones", icon: Wind },
  flights: { name: "Aircraft", icon: Plane },
  sats: { name: "Satellites", icon: Satellite },
  night: { name: "Night line", icon: Moon },
  rain: { name: "Rain radar", icon: CloudRain },
  air: { name: "Air routes", icon: Route },
  trade: { name: "Trade lanes", icon: Anchor },
  conflict: { name: "Conflicts", icon: Swords },
  traffic: { name: "Traffic", icon: TrafficCone },
};
const GROUNDS: { key: Ground; name: string }[] = [
  { key: "streets", name: "Map" }, { key: "lights", name: "City lights" }, { key: "today", name: "From orbit" },
];

const clock = (zone: string, d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);

/** "3h", "2d": how long until, without the subtraction. */
function until(iso: string, now: number): string {
  const h = (new Date(iso).getTime() - now) / 3_600_000;
  if (!Number.isFinite(h)) return "?";
  if (h <= 0) return "went";
  return h < 1 ? `${Math.round(h * 60)}m` : h < 48 ? `${Math.round(h)}h` : `${Math.round(h / 24)}d`;
}

const deg = (v: number, plus: string, minus: string) => `${Math.abs(v).toFixed(2)}° ${v >= 0 ? plus : minus}`;

export function AtlasPage() {
  const [world, setWorld] = useState<World | null>(null);
  const [lost, setLost] = useState(false);
  const [now, setNow] = useState<Date | null>(null);

  useLive(async () => {
    const j = await fetch("/api/gods-eye", { signal: AbortSignal.timeout(25_000) }).then((r) => r.json()).catch(() => null);
    setLost(!j?.ok);
    if (j?.ok) setWorld({ quakes: asArray(j.data.quakes), storms: asArray(j.data.storms), launches: asArray(j.data.launches), down: asArray(j.data.down) });
  }, { everyMs: 120_000 });

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);

  const quakes = useMemo(() => world?.quakes ?? [], [world]);
  const storms = useMemo(() => world?.storms ?? [], [world]);

  return (
    <div className="wm">
      <AtlasMap
        lat={HOME.lat} lon={HOME.lon} center={[22, 40]} zoom={3}
        start={["seismic", "storms", "flights", "sats", "night"]}
        quakes={quakes} storms={storms}
        hud={(c) => <Hud c={c} world={world} lost={lost} now={now} />}
      />
    </div>
  );
}

function Hud({ c, world, lost, now }: { c: AtlasControls; world: World | null; lost: boolean; now: Date | null }) {
  const quakes = world?.quakes ?? [], storms = world?.storms ?? [], launches = (world?.launches ?? []).filter((l) => new Date(l.at).getTime() > (now?.getTime() ?? 0) - 30 * 60_000);
  const worst = [...quakes].sort((a, b) => b.mag - a.mag);
  const at = now?.getTime() ?? 0;
  const counts: Record<string, number | null> = { seismic: world ? quakes.length : null, storms: world ? storms.length : null, flights: c.planes, sats: c.sats };

  return (
    <>
      <div className="wm-sight" aria-hidden><i /><i /><i /><i /></div>

      <div className="wm-col wm-left">
        <section className="wm-p">
          <h1 className="wm-big">{world ? quakes.length : <i className="spin-b" />}<span>earthquakes today</span></h1>
          {world && worst[0] && <p className="wm-say">Strongest {worst[0].mag.toFixed(1)}, {worst[0].place}</p>}
          {lost && <p className="wm-say wm-bad">The world feed is not answering. {world ? "Showing the last reading." : "Trying again in two minutes."}</p>}
          {!!world?.down.length && <p className="wm-say">Not answering: {world.down.join(", ")}</p>}
          {quakes.length > 0 && at > 0 && <Day quakes={quakes} now={at} onPick={(q) => c.fly(q.lat, q.lon)} />}
        </section>

        {worst.length > 0 && (
          <section className="wm-p wm-list">
            <h2>Strongest</h2>
            {worst.slice(0, 7).map((q) => (
              <button key={q.id} onClick={() => c.fly(q.lat, q.lon)}>
                <b className={q.mag >= 5 ? "hot" : ""}>{q.mag.toFixed(1)}</b>
                <span>{q.place}<i>{Math.round(q.depth)} km deep, {clock(TZ, new Date(q.at))}{q.tsunami ? ", tsunami watch" : ""}</i></span>
              </button>
            ))}
          </section>
        )}

        {storms.length > 0 && (
          <section className="wm-p wm-list">
            <h2>Cyclones</h2>
            {storms.map((s) => (
              <button key={s.id} onClick={() => c.fly(s.lat, s.lon, 5)}>
                <b>{s.intensityKt ?? "?"}</b>
                <span>{s.name}<i>{s.classification}{s.movement ? `, ${s.movement}` : ""}</i></span>
              </button>
            ))}
          </section>
        )}
      </div>

      <div className="wm-find">
        <div className="wm-p wm-q">
          <Search aria-hidden />
          <input
            value={c.query} onChange={(e) => c.setQuery(e.target.value)} placeholder="Find a place" aria-label="Find a place"
            onKeyDown={(e) => { if (e.key === "Escape") c.setQuery(""); if (e.key === "Enter" && c.hits[0]) c.pick(c.hits[0]); }}
          />
          {c.seeking && <i className="spin-b" />}
          {c.query && <button onClick={() => c.setQuery("")} aria-label="Clear"><X aria-hidden /></button>}
          {c.centreOnMe && <button onClick={c.centreOnMe} aria-label="Go to where I am" title="Go to where I am"><Locate aria-hidden /></button>}
        </div>
        {c.query.trim().length >= 3 && !c.seeking && (
          <div className="wm-p wm-list">
            {c.hits.length ? c.hits.map((h, i) => (
              <button key={i} onClick={() => c.pick(h)}><span>{h.name}</span></button>
            )) : <p className="wm-say">Nothing by that name.</p>}
          </div>
        )}
        {c.pending && (
          <form className="wm-p wm-new" onSubmit={(e) => { e.preventDefault(); c.savePending(); }}>
            <input autoFocus className="fld" value={c.placeName} onChange={(e) => c.setPlaceName(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") c.dropPending(); }} placeholder="Name this spot" aria-label="Name this spot" />
            <button className="act go" disabled={!c.placeName.trim()}>Save</button>
            <button type="button" className="act" onClick={c.dropPending}>Cancel</button>
          </form>
        )}
        {c.route && (
          <div className="wm-p wm-route">
            <Navigation aria-hidden />
            <span><b>{Math.round(c.route.seconds / 60)} min</b> to {c.route.name}, {(c.route.meters / 1000).toFixed(1)} km</span>
            {c.pinned && <button onClick={() => c.setPinned(null)} aria-label="Clear the route"><X aria-hidden /></button>}
          </div>
        )}
        {c.failed && <div className="wm-p wm-say wm-bad">The map did not load. Reload the page to try again.</div>}
      </div>

      <div className="wm-col wm-right">
        <section className="wm-p">
          <div className="wm-ground" role="group" aria-label="Ground">
            {GROUNDS.map((g) => (
              <button key={g.key} data-g={g.key} aria-pressed={c.ground === g.key} onClick={() => c.setGround(g.key)}><i />{g.name}</button>
            ))}
          </div>
          <div className="wm-layers">
            {Object.entries(LAYERS).map(([key, l]) => {
              const on = c.layers.find((x) => x.key === key);
              if (!on) return null;
              return (
                <button key={key} aria-pressed={on.on} onClick={() => c.toggle(key)}>
                  <l.icon aria-hidden /><span>{l.name}</span>
                  <em>{on.on && counts[key] != null ? counts[key]!.toLocaleString("en-IN") : on.on ? "on" : "off"}</em>
                </button>
              );
            })}
          </div>
        </section>

        <section className="wm-p wm-list">
          <h2>Your places</h2>
          {c.places.length ? c.places.slice(0, 8).map((p) => (
            <button key={p.id} aria-pressed={c.pinned?.id === p.id} onClick={() => { c.fly(p.lat, p.lon, 15); c.setPinned(c.pinned?.id === p.id ? null : p); }}>
              <span>{p.name}<i>{p.lat.toFixed(3)}, {p.lon.toFixed(3)}</i></span>
            </button>
          )) : <p className="wm-say">Right-click anywhere on the map to keep a spot.</p>}
        </section>

        {launches.length > 0 && at > 0 && (
          <section className="wm-p wm-list">
            <h2>Next off the pad</h2>
            {launches.slice(0, 4).map((l) => (
              <div key={l.id}><b>{until(l.at, at)}</b><span>{l.name}{/\w/.test(l.provider) && <i>{l.provider}</i>}</span></div>
            ))}
          </section>
        )}
      </div>

      <div className="wm-foot">
        <div className="wm-p wm-clocks">
          {CITIES.map((p) => {
            const dark = now ? isNight(p.lat, p.lon, now) : false;
            return (
              <button key={p.label} data-dark={dark || undefined} onClick={() => c.fly(p.lat, p.lon, 10)} title={`Go to ${p.label}`}>
                {dark ? <Moon aria-hidden /> : <Sun aria-hidden />}<b>{now ? clock(p.zone, now) : "--:--"}</b><span>{p.label}</span>
              </button>
            );
          })}
        </div>
        <div className="wm-p wm-where">
          <Crosshair aria-hidden />
          <span>{c.view ? `${deg(c.view.lat, "N", "S")}  ${deg(c.view.lon, "E", "W")}` : ""}</span>
          <button onClick={() => c.zoom(-1)} aria-label="Zoom out"><Minus aria-hidden /></button>
          <button onClick={() => c.zoom(1)} aria-label="Zoom in"><Plus aria-hidden /></button>
        </div>
      </div>
      <p className="wm-credit">
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
        {c.ground !== "streets" && <> · Imagery: NASA GIBS</>} · USGS · NOAA · OpenSky · CelesTrak
      </p>
    </>
  );
}

/** The last day of shaking: when across, how hard up. */
function Day({ quakes, now, onPick }: { quakes: Quake[]; now: number; onPick: (q: Quake) => void }) {
  const W = 260, H = 54, day = 86_400_000;
  return (
    <figure className="wm-day">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Earthquakes over the last day, by hour and size">
        {quakes.map((q) => {
          const x = W - ((now - q.at) / day) * W, h = Math.max(4, ((q.mag - 2) / 6) * H);
          if (x < 0 || x > W) return null;
          return <rect key={q.id} x={x - 1.25} width="2.5" y={H - h} height={h} className={q.mag >= 5 ? "hot" : ""} onClick={() => onPick(q)}><title>{`${q.mag.toFixed(1)}, ${q.place}`}</title></rect>;
        })}
      </svg>
      <figcaption><span>a day ago</span><span>now</span></figcaption>
    </figure>
  );
}
