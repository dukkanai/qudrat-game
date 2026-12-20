import { catalog, variants } from "./catalog";
import { garment } from "./garments";

test("الفهرس متوازن وأسماء التصاميم عربية وفريدة", () => {
  const counts = {
    abaya: 40,
    dress: 36,
    top: 18,
    bottom: 18,
    shoes: 32,
    bag: 32,
    scarf: 28,
    jewel: 36,
  };
  for (const [slot, count] of Object.entries(counts)) {
    expect(catalog.filter((i) => i.slot === slot)).toHaveLength(count);
    expect(catalog.slice(0, 40).filter((i) => i.slot === slot)).toHaveLength(5);
  }
  expect(new Set(catalog.map((i) => i.name)).size).toBe(240);
  expect(variants).toHaveLength(13);
  for (const i of [...catalog, ...variants])
    expect(i.name).not.toMatch(/[a-z0-9]/i);
});

test("لا يتكرر الشكل الهندسي مع تثبيت اللون وكل تنويع ينتج شبكة صالحة", () => {
  const shapes = new Set<string>();
  for (const [index, item] of catalog.entries()) {
    expect(item.id).toBe(index);
    const colors = new Set<string>();
    for (const [variant, { color }] of variants.entries()) {
      const mesh = garment(item.id, variant);
      const palette = new Set<string>();
      for (const [a, b, c, paint] of mesh) {
        if (
          !a.every(Number.isFinite) ||
          !b.every(Number.isFinite) ||
          !c.every(Number.isFinite)
        )
          throw Error(item.name);
        palette.add(paint);
      }
      if (!palette.has(color)) throw Error(item.name + " " + color);
      colors.add([...palette].sort().join());
      if (!variant) {
        const vertices = new Set<string>();
        for (const [a, b, c] of mesh)
          for (const p of [a, b, c])
            vertices.add(p.map((n) => n.toFixed(2)).join());
        shapes.add([...vertices].sort().join("|"));
      }
    }
    expect(colors.size).toBe(13);
  }
  expect(shapes.size).toBe(240);
}, 30000);
