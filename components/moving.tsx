"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { useEase } from "@/lib/use-ease";

/** Around the few pages that animate from code, so they stay still for whoever asked for that. */
export const Moving = ({ children }: { children: ReactNode }) => { const calm = useEase().calm; return <MotionConfig reducedMotion={calm ? "always" : "user"}>{children}</MotionConfig>; };
