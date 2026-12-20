import { catalog, variants, styles } from "./catalog";
import { garment } from "./garments";
import { render } from "./render";
import { evaluate, orderFor, stockSize, type Order } from "./orders";

test("تفرد القطع وسلامة الأبعاد والألوان والأسماء", () => {
  expect(catalog.length).toBeGreaterThanOrEqual(240);
  expect(new Set(catalog.map((i) => i.name)).size).toBe(catalog.length);
  expect(new Set(variants.slice(0, 12).map((v) => v.color)).size).toBe(12);
  for (const name of [
    ...styles,
    ...variants.map((v) => v.name),
    ...catalog.map((i) => i.name),
  ]) {
    expect(name).toMatch(/[ء-ي]/);
    expect(name.normalize("NFKC")).not.toMatch(/[A-Za-z0-9\p{Cf}]/u);
  }
  catalog.forEach(({ id, price, style }, index) => {
    expect(id).toBe(index);
    expect(price).toBeGreaterThan(0);
    expect(styles[style]).toBeDefined();
    const mesh = garment(id, 0);
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (const [a, b, c, color] of mesh) {
      if (!/^#[a-f0-9]{6}$/i.test(color)) throw new Error(String(id));
      for (const p of [a, b, c])
        for (let d = 0; d < 3; d++) {
          lo[d] = Math.min(lo[d], p[d]);
          hi[d] = Math.max(hi[d], p[d]);
        }
    }
    expect(hi.every((v, d) => Number.isFinite(v - lo[d]) && v > lo[d])).toBe(
      true,
    );
  });
});

test("تختلف المساقط الأربعة للطقم مع الحقيبة وتظهر كل فئة منفردة", () => {
  const front = render([], 0, 126, 150);
  const ids = [0, 1, 2, 3, 4, 5, 6, 7];
  for (const id of ids)
    expect(render([{ id, variant: 0 }], 0, 126, 150) === front).toBe(false);
  const pieces = [0, 4, 5].map((id) => ({ id, variant: 0 }));
  expect(
    new Set([0, 90, 180, 270].map((a) => render(pieces, a, 126, 150))).size,
  ).toBe(4);
});

// اختيار مستقل بالبحث في الفئات، بدون استدعاء مولّد الحلول أو الاستعانة بمكافأة.
function witnesses(order: Order, stock: number, pin?: number) {
  const found = new Set<string>();
  const rows = order.slots.flatMap((slots, n) =>
    slots.map((slot) => ({ slot, n })),
  );
  const candidates = rows.map(({ slot, n }) =>
    catalog
      .slice(0, stock)
      .filter(
        (i) =>
          i.slot === slot &&
          order.styles.includes(i.style) &&
          (n !== 0 ||
            catalog[order.required].slot !== slot ||
            i.id === order.required) &&
          (pin === undefined || catalog[pin].slot !== slot || i.id === pin),
      ),
  );
  const chosen: number[] = [];
  function visit(k: number, total: number) {
    if (k === rows.length) {
      const ids = [...new Set(chosen)].sort((a, b) => a - b);
      const key = ids.join();
      if (found.has(key)) return;
      const looks = order.slots.map((_, n) =>
        chosen
          .filter((_, j) => rows[j].n === n)
          .map((id) => ({ id, variant: 0 })),
      );
      const result = evaluate(order, looks, stock);
      if (!result.ok || result.total !== total)
        throw new Error(JSON.stringify({ order, looks, result, total }));
      found.add(key);
      return;
    }
    const { slot, n } = rows[k];
    const shared = n === 1 && slot === order.shared;
    for (const { id, price } of candidates[k]) {
      if (shared !== chosen.includes(id)) continue;
      const next = total + (shared ? 0 : price);
      if (next > order.budget) continue;
      chosen.push(id);
      visit(k + 1, next);
      chosen.pop();
      if (found.size >= (pin === undefined ? 3 : 12)) return;
    }
  }
  visit(0, 0);
  return found;
}

test("ثلاثة حلول مستقلة لكل طلب واثنا عشر طقما لكل قطعة في أول دورة دون تبديل", () => {
  const seen = new Set<string>();
  const outfits = catalog.map(() => new Set<string>());
  for (let stage = 0; stage < 360; stage++) {
    const order = orderFor(stage),
      stock = stockSize(stage);
    seen.add(
      JSON.stringify([order.slots, order.styles, order.shared, order.required]),
    );
    expect(witnesses(order, stock).size).toBe(3);
    if (order.shared) continue;
    for (const { id, slot, style } of catalog.slice(0, stock)) {
      if (
        outfits[id].size >= 12 ||
        !order.slots[0].includes(slot) ||
        !order.styles.includes(style)
      )
        continue;
      for (const key of witnesses(order, stock, id)) outfits[id].add(key);
    }
  }
  expect(seen.size).toBeGreaterThanOrEqual(300);
  expect(outfits.flatMap((set, id) => (set.size < 12 ? [id] : []))).toEqual([]);
});

test("يتبع العقد عمق الثوب ويتسع للشال مع بقاء نقطة التعليق ثابتة", () => {
  const id = catalog.find((p) => p.slot === "jewel")!.id;
  function depth(outer: boolean) {
    const points = garment(id, 3, outer).flatMap(([a, b, c]) => [a, b, c]);
    return [
      Math.min(...points.map((p) => p[2])),
      Math.max(...points.map((p) => p[2])),
    ];
  }
  const dress = depth(false),
    scarf = depth(true);
  expect(dress[0]).toBe(scarf[0]);
  expect(dress[1]).toBeGreaterThan(14);
  expect(dress[1]).toBeLessThan(19);
  expect(scarf[1]).toBeGreaterThan(21);
});
