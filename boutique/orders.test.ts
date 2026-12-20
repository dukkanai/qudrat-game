import { catalog, variants } from "./catalog";
import { evaluate, orderFor, solutions, stockSize } from "./orders";

test("التدرج والرف المؤقت", () => {
  expect(stockSize(0)).toBe(40);
  expect(new Set(catalog.slice(0, 40).map((i) => i.slot)).size).toBe(8);
  expect(stockSize(1, 1, true)).toBe(51);
  expect(stockSize(1, 1)).toBe(43);
  expect(stockSize(100, 5, true)).toBe(240);
});
test("دورة كاملة متنوعة بثلاثة حلول على الرف الأول قبل المكافآت وبعد التبديل", () => {
  const keys = new Set<string>();
  for (let n = 0; n < 360; n++) {
    const original = orderFor(n);
    keys.add(
      JSON.stringify([original.slots, original.shared, original.required]),
    );
    for (const swapped of [false, true]) {
      const order = orderFor(n, swapped);
      if (swapped) {
        expect(order.required).not.toBe(original.required);
        expect(order.slots).toEqual(original.slots);
        expect(order.shared).toBe(original.shared);
      }
      expect(order.title + order.rules.join("")).not.toMatch(/[a-z0-9]/i);
      const sample = solutions(order, 40);
      expect(
        new Set(
          sample.map((looks) =>
            looks
              .flat()
              .map((p) => p.id)
              .sort()
              .join(),
          ),
        ).size,
      ).toBe(3);
      for (const looks of sample) {
        expect(evaluate(order, looks, 40).errors).toEqual([]);
      }
    }
  }
  expect(keys.size).toBe(360);
  expect(orderFor(360).signature).toBe(orderFor(0).signature);
});
test("لكل قطعة اثنا عشر طقما مقبولا على الأقل باختلاف هوية القطع وحدها", () => {
  const sets = catalog.map(() => new Set<string>());
  for (let n = 360; n < 720; n++) {
    for (const swapped of [false, true]) {
      const order = orderFor(n, swapped);
      if (order.shared) continue;
      const look = solutions(order, 240)[0][0];
      for (const item of catalog) {
        if (
          sets[item.id].size >= 12 ||
          !order.styles.includes(item.style) ||
          !order.slots[0].includes(item.slot)
        )
          continue;
        const next = look.map((p) =>
          catalog[p.id].slot === item.slot ? { id: item.id, variant: 0 } : p,
        );
        for (const piece of next) {
          if (piece.id === item.id || piece.id === order.required) continue;
          for (const candidate of catalog) {
            if (
              candidate.slot !== catalog[piece.id].slot ||
              !order.styles.includes(candidate.style)
            )
              continue;
            piece.id = candidate.id;
            if (evaluate(order, [next], 240).ok)
              sets[item.id].add(
                next
                  .map((p) => p.id)
                  .sort()
                  .join(),
              );
            if (sets[item.id].size >= 12) break;
          }
          break;
        }
      }
    }
  }
  expect(sets.flatMap((s, id) => (s.size < 12 ? [id] : []))).toEqual([]);
});
test("أثر اللون والطابع والميزانية والخصم والقطعة والرف", () => {
  const order = orderFor(0);
  const looks = solutions(order, 40)[0];
  const [main, shoe, bag] = looks[0];
  const check = () => evaluate(order, looks, 40);
  shoe.variant = variants.length - 1;
  expect(check().errors).toContain(order.rules[2]);
  bag.variant = shoe.variant;
  expect(check().ok).toBe(true);
  main.id += 8;
  expect(check().errors).toContain(order.rules[0]);
  main.id -= 8;
  shoe.id += 24;
  expect(check().errors).toContain(order.rules[1]);
  shoe.id -= 8;
  expect(check().ok).toBe(false);
  expect(evaluate(order, looks, 40, true).ok).toBe(true);
  shoe.id = 40;
  expect(check().ok).toBe(false);
});
test("حساب المشتركة مرة ورفض التكرار الزائد واختلاف النقشة", () => {
  const order = orderFor(1);
  const looks = solutions(order, 40)[0];
  const [a, b] = looks;
  const first = a.find((p) => catalog[p.id].slot === order.shared)!;
  const idx = b.findIndex((p) => p.id === first.id);
  const sum = looks.flat().reduce((s, p) => s + catalog[p.id].price, 0);
  expect(evaluate(order, looks, 40).total).toBe(sum - catalog[first.id].price);
  b[idx] = { ...first, variant: 1 };
  expect(evaluate(order, looks, 40).errors).toContain(order.rules[3]);
  b[idx] = first;
  const other = order.shared === "bag" ? "shoes" : "bag";
  b[b.findIndex((p) => catalog[p.id].slot === other)] = a.find(
    (p) => catalog[p.id].slot === other,
  )!;
  expect(evaluate(order, looks, 40).errors).toContain(order.rules[3]);
});
