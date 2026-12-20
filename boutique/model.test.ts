import { initial } from "../engine";
import { catalog } from "./catalog";
import {
  brief,
  change,
  check,
  initialBoutique,
  restoreBoutique,
  stock,
  type Action,
  type Boutique,
} from "./model";
import { solutions } from "./orders";
import { ticketQuestion } from "./lessons";

const solo = initial();
function step(s: Boutique, a: Action) {
  const next = change(s, a, solo);
  return restoreBoutique(JSON.parse(JSON.stringify(next)));
}
function solve(s: Boutique, correct: boolean, assisted = false) {
  const q = ticketQuestion(s.lessons!.tickets[s.station]);
  const entry = step(s, "quiz");
  const displayed = assisted ? step(entry, "help") : entry;
  const after = step(displayed, { choice: (q.answer + Number(!correct)) % 4 });
  expect(change(after, { choice: q.answer }, solo)).toBe(after);
  return after;
}
function dress(s: Boutique) {
  const looks = solutions(brief(s), 40)[0];
  for (const [active, look] of looks.entries()) {
    s = step(s, { active });
    for (const p of look) {
      s = step(s, { slot: catalog[p.id].slot });
      s = step(s, { pick: p.id });
    }
  }
  return s;
}
test("استعادة كل تغيير في طلبيتين، أحادية وثنائية، بلا أي مكافأة", () => {
  let s = initialBoutique();
  for (let i = 0; i < 2; i++) {
    s = step(s, "start");
    expect(s.looks).toHaveLength(i + 1);
    expect(stock(s)).toBe(40 + i * 2);
    s = dress(s);
    expect(check(s).ok).toBe(true);
    expect(change(s, "deliver", solo)).toBe(s);
    for (let n = 0; n < 3; n++) s = step(solve(s, false), "continue");
    expect(s.badges).toHaveLength(0);
    expect(stock(s)).toBe(40 + i * 2);
    s = step(s, "deliver");
    expect(s.page).toBe("receipt");
    expect(change(s, "deliver", solo)).toBe(s);
  }
});
test.each(["discount", "swap"] as const)(
  "استئناف %s وفتح القطعة والنقشة مرة واحدة",
  (benefit) => {
    let s = step(initialBoutique(), "start");
    expect(change(s, { pick: 40 }, solo)).toBe(s);
    s = step(solve(s, true), "continue");
    expect(stock(s)).toBe(48);
    const before = brief(s);
    s = step(solve(s, true), benefit);
    expect(brief(s).required === before.required).toBe(benefit === "discount");
    expect(change(s, "discount", solo)).toBe(s);
    s = step(s, { pick: 0 });
    expect(change(s, { color: 12 }, solo)).toBe(s);
    s = step(solve(s, true), "continue");
    expect(s.badges.length).toBe(1);
    expect(stock(s)).toBe(49);
    expect(step(s, { color: 12 }).looks[0][0].variant).toBe(12);
    s = dress(s);
    s = step(s, "deliver");
    expect(s.page).toBe("receipt");
    const fresh = step(s, "start");
    expect(fresh.extra).toBe(1);
    expect(stock(fresh)).toBe(43);
    expect(fresh.badges).toEqual(s.badges);
  },
);
test("المساعدة السابقة والمخفية والنجاح السابق لا تُنتج إتقانًا مستقلًا", () => {
  let s = step(initialBoutique(), "start");
  for (let i = 0; i < 2; i++) s = step(solve(s, false), "continue");
  const q = ticketQuestion(s.lessons!.tickets[2]);
  const opened = step(s, "quiz");
  expect(
    change(
      opened,
      { choice: q.answer },
      {
        ...solo,
        history: { [q.id]: { attempts: 1, correct: 1, firstSuccess: 1 } },
      },
    ).badges,
  ).toEqual([]);
  const assisted = solve(s, true, true);
  expect(assisted.badges).toEqual([]);
  expect(assisted.pastHard).toEqual([q.id]);
  expect(stock(assisted)).toBe(41);
});
test("الخزانة تحتفظ بالقصة والنقشة والزاوية وتستبعد الحفظ التالف", () => {
  let s = step(initialBoutique(), "start");
  s = dress(s);
  s = step(s, { rotate: -45 });
  const look = s.looks[0];
  s = step(s, "save");
  expect(s.page).toBe("closet");
  s = step(step(s, "back"), "remove");
  expect(s.closet[0]).toEqual(look);
  s = step(step(s, "closet"), { reuse: 0 });
  expect(s.looks[0]).toEqual(look);
  expect(s.angle).toBe(315);
  for (const patch of [
    { angle: 725 },
    { extra: 10 },
    { station: 3 },
    { page: "receipt" },
    { benefit: "swap" },
    { looks: [[{ id: 0, variant: 12 }]] },
    { closet: [[{ id: 0, variant: 0 }]] },
  ])
    expect(() => restoreBoutique({ ...s, ...patch })).toThrow();
});
test("لا يقبل سجلًا مختلقًا لوسام قبل أول جواب أو جواب مع مساعدة", () => {
  const s = step(initialBoutique(), "start");
  const id = s.lessons!.tickets[2].id;
  expect(() =>
    restoreBoutique({ ...s, badges: [id], pastHard: [id] }),
  ).toThrow();
  let ready = s;
  for (let i = 0; i < 2; i++) ready = step(solve(ready, false), "continue");
  expect(() =>
    restoreBoutique({ ...solve(ready, true, true), badges: [id] }),
  ).toThrow();
});
