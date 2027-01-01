import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ZXING } from "@/features/fitness/codes";
import { amounts, codeOf, odd, ownLabel, packOf, portion, sizeOf, tidyPack } from "@/core/fitness/pack";

test("a barcode's last digit has to agree with the rest", () => {
  assert.equal(codeOf("8901058000290"), "8901058000290"); assert.equal(codeOf("8901058000291"), null); assert.equal(codeOf("890 1058-000290"), "8901058000290");
  assert.equal(codeOf("036000291452"), "0036000291452", "a twelve-digit one is a thirteen with a nought"); assert.equal(codeOf("96385074"), "96385074");
  for (const bad of ["", "123", "0000000000000", "89010580002900", "abcdefghijklm"]) assert.equal(codeOf(bad), null, bad);
});
test("a shop's own number is never looked up", () => {
  assert.ok(ownLabel("2000000000008")); assert.ok(ownLabel("0212345678900")); assert.ok(!ownLabel("8901719101038")); assert.ok(!ownLabel("20000000"));
});
test("the size on the front", () => {
  assert.deepEqual(sizeOf("400 g e"), { n: 400, unit: "g" }); assert.deepEqual(sizeOf("6 x 50g"), { n: 300, unit: "g" }); assert.deepEqual(sizeOf("1,5 L"), { n: 1500, unit: "ml" }); assert.deepEqual(sizeOf("70"), { n: 70, unit: "g" }); assert.equal(sizeOf("family pack"), null);
});
const parle = { product_name: "Parle - G", brands: "Parle", quantity: "", serving_quantity: 56.4, serving_quantity_unit: "g", nutriments: { "energy-kcal_100g": 460.99, proteins_100g: 7.09, carbohydrates_100g: 78.01, fat_100g: 12.41, fiber_100g: 1.77 } };
test("figures come per 100 and turn into what you ate", () => {
  const p = packOf(parle, "8901719101038")!; assert.deepEqual(p.per, { kcal: 461, protein: 7.1, carbs: 78, fat: 12.4, fibre: 1.8 }); assert.equal(odd(p.per!), false);
  assert.deepEqual(portion(p, 56.4), { name: "Parle - G", amount: "56.4 g", kcal: 260, protein: 4, carbs: 44, fat: 7, fibre: 1 });
  assert.deepEqual(amounts(p).map((a) => a.label), ["One serving", "100 g"]); assert.equal(portion(p, 0), null); assert.equal(portion(p, 9000), null);
});
test("figures for it cooked are only used when there are no others, and say so", () => {
  const p = packOf({ product_name: "maggi", brands: "Nestlé", quantity: "70", nutriments: { "energy-kcal_prepared_100g": 384, proteins_prepared_100g: 8.2, carbohydrates_prepared_100g: 59.6, fat_prepared_100g: 12.5 } }, "8901058000290")!;
  assert.equal(p.made, true); assert.equal(p.per!.kcal, 384); assert.equal(p.whole, 70); assert.deepEqual(p.blank, ["fibre"]); assert.equal(portion(p, 70)!.name, "Nestlé Maggi");
  assert.equal(packOf({ ...parle, nutriments: { ...parle.nutriments, "energy-kcal_prepared_100g": 90 } }, "1")!.made, undefined);
});
test("a known packet with no figures is not the same as an empty one", () => {
  const p = packOf({ product_name: "britannia", brands: "Britannia" }, "8901063092730")!; assert.equal(p.per, null); assert.equal(portion(p, 50), null); assert.equal(p.brand, "");
  assert.equal(packOf({ product_name: "x", nutriments: { "energy-kcal_100g": 4600 } }, "1")!.per, null, "a slipped decimal isn't passed on");
  assert.equal(packOf({ product_name: "x", nutriments: { energy_100g: 1884 } }, "1")!.per!.kcal, 450, "kilojoules");
  assert.equal(packOf({}, "1"), null); assert.equal(packOf(null, "1"), null);
});
test("figures that can't all be right are called out", () => {
  assert.ok(odd({ kcal: 46, protein: 7, carbs: 78, fat: 12, fibre: 2 })); assert.ok(odd({ kcal: 400, protein: 40, carbs: 60, fat: 20, fibre: 0 })); assert.ok(!odd({ kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 })); assert.ok(!odd({ kcal: 42, protein: 0, carbs: 10.6, fat: 0, fibre: 0 }));
});
test("a saved packet is held to what it can be", () => {
  const p = packOf(parle, "8901719101038")!; assert.deepEqual(tidyPack({ ...p, last: 30 }), { ...p, last: 30 }); assert.equal(amounts({ ...p, last: 30 })[0].n, 30);
  assert.equal(tidyPack({ ...p, code: "123" }), null); assert.equal(tidyPack({ ...p, name: " " }), null); assert.equal(tidyPack({ ...p, per: { kcal: "lots" } })!.per, null); assert.equal(tidyPack({ ...p, per: { kcal: 100, protein: 900 } })!.per!.protein, 0);
});
test("the barcode reader fetched is the one installed", () => {
  assert.equal(JSON.parse(readFileSync("package.json", "utf8")).dependencies["zxing-wasm"], ZXING);
});
