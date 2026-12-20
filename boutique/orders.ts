import { digits } from "../reading";
import { catalog, styles, variants, type Slot } from "./catalog";

export type Piece = { id: number; variant: number };
export type Order = {
  signature: string;
  title: string;
  slots: Slot[][];
  required: number;
  shared: Slot | null;
  budget: number;
  rules: string[];
  styles: number[];
};

const events: [string, number[]][] = [
  ["عشاء عائلي في الرياض", [0, 1, 2]],
  ["ليلة حنّاء في جدة", [0, 1, 3]],
  ["فطور العيد في الطائف", [0, 1, 4]],
  ["حفل تخرّج في الخبر", [0, 2, 3]],
  ["نزهة على كورنيش الدمام", [0, 2, 4]],
  ["زيارة رمضانية في المدينة", [0, 3, 4]],
  ["زفاف في الأحساء", [1, 2, 3]],
  ["معرض الكتاب في الرياض", [1, 2, 4]],
  ["احتفال يوم التأسيس في الدرعية", [1, 3, 4]],
  ["أمسية فنية في العلا", [2, 3, 4]],
];
const bases: Slot[][] = [["abaya"], ["dress"], ["top", "bottom"]];
const accents: Slot[][] = [[], ["scarf"], ["jewel"], ["scarf", "jewel"]];
const common = [null, "shoes", "bag"] as const;
const names = { shoes: "الحذاء", bag: "الحقيبة" };
const initial = 40;
export function stockSize(index: number, extra = 0, shelf = false) {
  return Math.min(
    catalog.length,
    initial + 2 * index + extra + (shelf ? 8 : 0),
  );
}

function choices(slot: Slot, allowed: number[], stock: number) {
  return catalog
    .slice(0, stock)
    .filter((i) => i.slot === slot && allowed.includes(i.style))
    .sort((a, b) => a.price - b.price);
}

// أسعار البداية ثابتة حتى لو فُتحت قطع إضافية أثناء الطلب.
export function orderFor(index: number, swapped = false): Order {
  // خطوة أولية نسبيا مع ٣٦٠ تمر بجميع التركيبات قبل التكرار.
  const key = ((index % 360) * 137) % 360;
  const event = key % 10;
  const [title, group] = events[event];
  const allowed = [...group, 5];
  const base = Math.floor(key / 10) % 3;
  const accent = Math.floor(key / 30) % 4;
  const shared = common[Math.floor(key / 120)];
  const slots: Slot[][] = [
    [...bases[base], "shoes", "bag", ...accents[accent]],
  ];
  if (shared)
    slots.push([
      ...bases[(base + 1 + (event % 2)) % 3],
      "shoes",
      "bag",
      ...accents[(accent + Math.floor(event / 2)) % 4],
    ]);
  // لكل خمس مناسبات قصّات مختلفة من أول رف، حتى مع إغفال اسم المناسبة والطابع.
  const cut = [0, 1, 4, 3, 2, 0, 3, 1, 4, 2][event];
  const target = swapped ? "bag" : event < 5 ? slots[0][0] : "shoes";
  const required = choices(target, allowed, initial).find(
    (i) => i.style === cut,
  )!.id;
  const rules = [
    "في الطقم الأول أضيفي " + catalog[required].name,
    "لكل قطعة اختاري طابعًا " + allowed.map((s) => styles[s]).join(" أو "),
    "وحّدي لون الحقيبة والحذاء في كل طقم",
  ];
  if (shared)
    rules.push(
      "كرّري " + names[shared] + " وحده باللون نفسه وادفعي ثمنه مرّة واحدة",
    );
  const order: Order = {
    signature: JSON.stringify([allowed, slots, shared, required]),
    title,
    styles: allowed,
    slots,
    shared,
    required,
    budget: 0,
    rules,
  };
  const floor = Math.max(
    ...solutions(order, initial).map((looks) => cost(looks)),
  );
  // تتسع الميزانية مع نمو المخزون لتبقى القصات المتأخرة قابلة للاستخدام.
  order.budget = floor + Math.min(420, Math.floor(index / 3) * 10);
  return order;
}

function cost(looks: Piece[][]) {
  return [...new Set(looks.flat().map((p) => p.id))].reduce(
    (sum, id) => sum + catalog[id].price,
    0,
  );
}

// ثلاثة شواهد بنائية. نغيّر اختيارين مستقلين في الطقم الأول ونختار
// أرخص بديل غير مكرر في الثاني، بلا تعداد جداءات الفئات.
export function solutions(order: Order, stock: number): Piece[][][] {
  const sets = order.slots.map((slots) =>
    slots.map((slot) => choices(slot, order.styles, stock)),
  );
  const free = order.slots[0].filter(
    (slot) => slot !== catalog[order.required].slot,
  );
  return [undefined, free[0], free[1]].map((change) => {
    const first = sets[0].map((items) => {
      const slot = items[0].slot;
      const id =
        slot === catalog[order.required].slot
          ? order.required
          : items[Number(slot === change)].id;
      return { id, variant: 0 };
    });
    if (!order.shared) return [first];
    const second = sets[1].map((items) => {
      const other = first.find((p) => catalog[p.id].slot === items[0].slot);
      if (items[0].slot === order.shared) return { ...other! };
      return {
        id:
          other && items[0].slot === change
            ? items[2].id
            : items.find((i) => i.id !== other?.id)!.id,
        variant: 0,
      };
    });
    return [first, second];
  });
}

export function evaluate(
  order: Order,
  looks: Piece[][],
  stock: number,
  discount = false,
) {
  const errors = new Set<string>();
  if (
    looks
      .flat()
      .some(
        (p) =>
          !Number.isInteger(p.id) ||
          !catalog[p.id] ||
          p.id >= stock ||
          !Number.isInteger(p.variant) ||
          !variants[p.variant],
      )
  ) {
    return {
      ok: false,
      errors: ["اختاري قطعًا وألوانًا متاحة من الرف"],
      total: 0,
    };
  }
  if (looks.length !== order.slots.length)
    errors.add("راجعي عدد الأطقم المطلوبة");
  if (!looks[0]?.some((p) => p.id === order.required))
    errors.add(order.rules[0]);
  order.slots.forEach((slots, n) => {
    const look = looks[n] ?? [];
    const at = (slot: Slot) => look.find((p) => catalog[p.id].slot === slot);
    if (look.length !== slots.length || !slots.every(at))
      errors.add(
        "راجعي فئات الطقم " + (n ? "الثاني" : "الأول") + " وأكمليها دون زيادة",
      );
    if (look.some((p) => !order.styles.includes(catalog[p.id].style)))
      errors.add(order.rules[1]);
    const bag = at("bag"),
      shoes = at("shoes");
    if (bag && shoes && bag.variant !== shoes.variant)
      errors.add(order.rules[2]);
    if (n && order.shared) {
      const same = at(order.shared);
      const duplicates = look.filter((p) =>
        looks[0]?.some((q) => q.id === p.id),
      );
      if (
        duplicates.length !== 1 ||
        !same ||
        !looks[0]?.some((p) => p.id === same.id && p.variant === same.variant)
      )
        errors.add(order.rules[3]);
    }
  });
  const raw = cost(looks);
  const total = raw - (discount ? Math.floor(raw / 10) : 0);
  if (total > order.budget)
    errors.add(
      "تجاوزتِ الميزانية بمقدار " + digits(total - order.budget) + " ريال",
    );
  return { ok: errors.size === 0, errors: [...errors], total };
}
