import { bank, type State } from "../engine";
import { catalog, variants, type Slot } from "./catalog";
import {
  answerTicket,
  drawLessons,
  independent,
  success,
  validLessons,
} from "./lessons";
import { evaluate, orderFor, stockSize, type Piece } from "./orders";
import type { Lessons } from "./contracts";

export const labels: Record<Slot, string> = {
  abaya: "عباية",
  dress: "فستان",
  top: "بلوزة",
  bottom: "قطعة سفلية",
  shoes: "حذاء",
  bag: "حقيبة",
  scarf: "شال",
  jewel: "إكسسوار",
};
export const levels = ["سهل", "متوسط", "صعب"];
export type Boutique = {
  schema: 1;
  index: number;
  extra: number;
  badges: string[];
  pastHard: string[];
  page: "welcome" | "design" | "closet" | "station" | "receipt";
  station: number;
  lessons: Lessons | null;
  benefit: "discount" | "swap" | null;
  active: number;
  angle: number;
  slot: Slot;
  looks: Piece[][];
  closet: Piece[][];
};
export type Action =
  | "start"
  | "quiz"
  | "help"
  | "continue"
  | "swap"
  | "discount"
  | "save"
  | "closet"
  | "back"
  | "deliver"
  | "remove"
  | { rotate: number }
  | { active: number }
  | { slot: Slot }
  | { pick: number }
  | { color: number }
  | { choice: number }
  | { reuse: number }
  | { forget: number };

export function initialBoutique(): Boutique {
  return {
    schema: 1,
    index: 0,
    extra: 0,
    badges: [],
    pastHard: [],
    page: "welcome",
    station: 0,
    lessons: null,
    benefit: null,
    active: 0,
    angle: 0,
    slot: "abaya",
    looks: [],
    closet: [],
  };
}
export function brief(s: Boutique) {
  return orderFor(s.index, s.benefit === "swap");
}
export function earned(s: Boutique, n: number) {
  const ticket = s.lessons?.tickets[n];
  return !!ticket && success(ticket);
}
export function stock(s: Boutique) {
  return stockSize(s.index, s.extra + Number(earned(s, 2)), earned(s, 0));
}
export function allowance(s: Boutique) {
  return earned(s, 2) ? variants.length : 12;
}
export function check(s: Boutique) {
  return evaluate(brief(s), s.looks, stock(s), s.benefit === "discount");
}
function possible(n: number, max: number) {
  return Number.isSafeInteger(n) && n >= 0 && n < max;
}
export function selected(s: Boutique) {
  return s.looks[s.active]?.find((p) => catalog[p.id].slot === s.slot);
}
export function canReuse(s: Boutique, look: Piece[]) {
  const slots = brief(s).slots[s.active];
  return look.every(
    (p) =>
      slots.includes(catalog[p.id].slot) &&
      p.id < stock(s) &&
      p.variant < allowance(s),
  );
}
export function sameLook(a: Piece[], b: Piece[]) {
  return (
    a.length === b.length &&
    a.every((p) => b.some((q) => q.id === p.id && q.variant === p.variant))
  );
}

function start(s: Boutique, solo: State): Boutique {
  const index = s.index + Number(s.page === "receipt");
  const extra = s.extra + Number(earned(s, 2));
  const lessons = drawLessons(
    s.lessons?.recent ?? [],
    solo.game && !solo.game.done ? solo.game.ids : [],
  );
  const order = orderFor(index);
  return {
    ...initialBoutique(),
    index,
    extra,
    lessons,
    page: "design",
    badges: s.badges,
    pastHard: s.pastHard,
    closet: s.closet,
    looks: order.slots.map(() => []),
    slot: order.slots[0][0],
  };
}
function atStation(s: Boutique, a: Action, solo: State): Boutique {
  const lessons = s.lessons!,
    t = lessons.tickets[s.station];
  if (t.choice === null) {
    const next =
      a === "help" && !t.assisted
        ? { ...t, assisted: true }
        : typeof a === "object" && "choice" in a
          ? answerTicket(t, a.choice)
          : t;
    if (next === t) return s;
    const first =
      s.station === 2 && next.choice !== null && !s.pastHard.includes(t.id);
    const medal = first && independent(next) && !solo.history[t.id];
    return {
      ...s,
      lessons: {
        ...lessons,
        tickets: lessons.tickets.map((x) => (x === t ? next : x)),
      },
      badges: medal ? [...s.badges, t.id] : s.badges,
      pastHard: first ? [...s.pastHard, t.id] : s.pastHard,
    };
  }
  if (s.station === 1 && success(t)) {
    if (a !== "discount" && a !== "swap") return s;
    return { ...s, page: "design", station: 2, benefit: a };
  }
  return a === "continue"
    ? { ...s, page: "design", station: s.station + 1 }
    : s;
}

export function change(s: Boutique, a: Action, solo: State): Boutique {
  if (
    s.page === "receipt" &&
    typeof a === "object" &&
    "rotate" in a &&
    Math.abs(a.rotate) === 45
  )
    return { ...s, angle: (s.angle + a.rotate + 360) % 360 };
  if (s.page === "welcome" || s.page === "receipt")
    return a === "start" ? start(s, solo) : s;
  if (s.page === "station") return atStation(s, a, solo);
  const o = brief(s);
  const replace = (look: Piece[]): Boutique => ({
    ...s,
    page: "design",
    looks: s.looks.map((x, i) => (i === s.active ? look : x)),
  });
  if (s.page === "closet") {
    if (a === "back") return { ...s, page: "design" };
    if (typeof a === "object") {
      if (
        "reuse" in a &&
        possible(a.reuse, s.closet.length) &&
        canReuse(s, s.closet[a.reuse])
      )
        return replace(s.closet[a.reuse]);
      if ("forget" in a && possible(a.forget, s.closet.length))
        return { ...s, closet: s.closet.filter((_, i) => i !== a.forget) };
    }
    return s;
  }
  const current = s.looks[s.active];
  if (a === "closet") return { ...s, page: "closet" };
  if (a === "quiz" && s.station < 3) return { ...s, page: "station" };
  if (a === "deliver" && s.station === 3 && check(s).ok)
    return { ...s, page: "receipt" };
  if (
    a === "save" &&
    current.length === o.slots[s.active].length &&
    s.closet.length < 60 &&
    !s.closet.some((x) => sameLook(x, current))
  )
    return { ...s, closet: [current, ...s.closet], page: "closet" };
  const rest = current.filter((p) => catalog[p.id].slot !== s.slot);
  const item = selected(s);
  if (a === "remove" && item) return replace(rest);
  if (typeof a !== "object") return s;
  if ("rotate" in a && Math.abs(a.rotate) === 45)
    return { ...s, angle: (s.angle + a.rotate + 360) % 360 };
  if ("active" in a && possible(a.active, o.slots.length))
    return { ...s, active: a.active, slot: o.slots[a.active][0] };
  if ("slot" in a && o.slots[s.active].includes(a.slot))
    return { ...s, slot: a.slot };
  if (
    "pick" in a &&
    possible(a.pick, stock(s)) &&
    catalog[a.pick].slot === s.slot
  ) {
    const match = current.find((p) =>
      ["bag", "shoes"].includes(catalog[p.id].slot),
    );
    return replace([
      ...rest,
      { id: a.pick, variant: item?.variant ?? match?.variant ?? 0 },
    ]);
  }
  if ("color" in a && item && possible(a.color, allowance(s)))
    return replace([...rest, { ...item, variant: a.color }]);
  return s;
}

const hard = new Set(bank.filter((q) => q.level === 3).map((q) => q.id));
function assert(value: unknown): asserts value {
  if (!value) throw new Error("تعذّر التحقق من محفوظات البوتيك");
}
function validLook(look: Piece[], slots: Slot[], count: number, limit: number) {
  assert(Array.isArray(look) && look.length <= slots.length);
  const used = new Set();
  for (const p of look) {
    assert(p && possible(p.id, count) && possible(p.variant, limit));
    const slot = catalog[p.id].slot;
    assert(slots.includes(slot) && !used.has(slot));
    used.add(slot);
  }
}
export function restoreBoutique(raw: unknown): Boutique {
  const s = raw as Boutique;
  assert(
    s &&
      s.schema === 1 &&
      possible(s.index, Number.MAX_SAFE_INTEGER) &&
      possible(s.extra, s.index + 1),
  );
  assert(["design", "closet", "station", "receipt"].includes(s.page));
  assert(validLessons(s.lessons) && possible(s.station, 4));
  assert(possible(s.angle, 360) && s.angle % 45 === 0);
  for (const arr of [s.badges, s.pastHard])
    assert(
      Array.isArray(arr) &&
        arr.length <= hard.size &&
        new Set(arr).size === arr.length &&
        arr.every((id) => hard.has(id)),
    );
  assert(s.badges.every((id) => s.pastHard.includes(id)));
  const last = s.lessons.tickets[2],
    history = s.lessons.recent;
  assert(
    history.length === Math.min(60, (s.index + 1) * 3) &&
      new Set(history).size === history.length,
  );
  assert(s.pastHard.length <= s.index + Number(last.choice !== null));
  assert(s.badges.length <= s.extra + Number(success(last)));
  for (let i = 2; i < history.length - 3; i += 3)
    assert(s.pastHard.includes(history[i]));
  // The draw cannot repeat a hard question during the initial history window.
  if (s.index <= 20 && !independent(last)) assert(!s.badges.includes(last.id));
  assert(s.page !== "station" || s.station < 3);
  s.lessons.tickets.forEach((t, i) => {
    if (i < s.station) assert(t.choice !== null);
    if (i > s.station || (i === s.station && s.page !== "station"))
      assert(t.choice === null && !t.assisted);
  });
  if (s.station >= 2 && earned(s, 1))
    assert(s.benefit === "discount" || s.benefit === "swap");
  else assert(s.benefit === null);
  if (s.lessons.tickets[2].choice !== null)
    assert(s.pastHard.includes(s.lessons.tickets[2].id));
  const o = brief(s);
  assert(
    possible(s.active, o.slots.length) && o.slots[s.active].includes(s.slot),
  );
  assert(Array.isArray(s.looks) && s.looks.length === o.slots.length);
  s.looks.forEach((look, i) =>
    validLook(look, o.slots[i], stock(s), allowance(s)),
  );
  assert(Array.isArray(s.closet) && s.closet.length <= 60);
  for (const look of s.closet) {
    validLook(
      look,
      Object.keys(labels) as Slot[],
      catalog.length,
      variants.length,
    );
    const slots = look.map((p) => catalog[p.id].slot);
    assert(
      slots.includes("shoes") &&
        slots.includes("bag") &&
        Number(slots.includes("abaya")) +
          Number(slots.includes("dress")) +
          Number(slots.includes("top")) ===
          1 &&
        slots.includes("top") === slots.includes("bottom"),
    );
  }
  if (s.page === "receipt") assert(s.station === 3 && check(s).ok);
  return s;
}
