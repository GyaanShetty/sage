import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

/**
 * Vercel puts routes with the same time limit into one function, and the free
 * plan refuses a deploy with more than twelve. A limit nothing else uses costs
 * a whole function, and the build only says so after it has finished.
 */
test("every route's time limit is one the others already use", () => {
  const known = new Set([15, 20, 30, 45, 60, 120, 300]);
  for (const f of readdirSync("app", { recursive: true, encoding: "utf8" }).filter((x) => /(route|page|layout)\.tsx?$/.test(x))) {
    const limit = readFileSync(`app/${f}`, "utf8").match(/export const maxDuration ?= ?(\d+)/)?.[1];
    if (limit) assert.ok(known.has(Number(limit)), `app/${f} asks for ${limit}s: use one of ${[...known].join(", ")}`);
  }
});
