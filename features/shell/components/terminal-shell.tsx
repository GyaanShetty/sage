"use client";

import dynamic from "next/dynamic";

/** The other look's bars and backdrop, fetched by whoever is wearing it. */
export const AmbientCanvas = dynamic(() => import("@/components/ambient-canvas").then((m) => m.AmbientCanvas), { ssr: false });
export const BootSequence = dynamic(() => import("@/components/boot-sequence").then((m) => m.BootSequence), { ssr: false });
export const MotionLayer = dynamic(() => import("@/components/motion-layer").then((m) => m.MotionLayer), { ssr: false });
export const NavRail = dynamic(() => import("./nav-rail").then((m) => m.NavRail), { ssr: false });
export const InstrumentBar = dynamic(() => import("./instrument-bar").then((m) => m.InstrumentBar), { ssr: false });
