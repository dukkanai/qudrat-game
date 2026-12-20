import React from "react";
import { render, fireEvent } from "@testing-library/react-native";
import { Round } from "./Round";
import { narration } from "./reading";
const b = require("./bank.json").slice(600);
test.each(b)("$id", (q) => {
  const state = {
    game: {
      index: 0,
      correct: 0,
      lesson: q.lesson,
      ids: [q.id],
      score: 0,
      done: false,
    },
  };
  const answer = jest.fn(),
    r = render(<Round state={state} answer={answer} />);
  const n = narration(q);
  expect(r.getByRole("header", { name: n.question })).toBeTruthy();
  const buttons = r.getAllByRole("button");
  expect(buttons.length).toBe(5);
  n.options.forEach((v, i) => {
    expect(buttons[i].props.accessibilityLabel).toBe(v);
    fireEvent(buttons[i], "focus");
  });
  expect(answer).not.toHaveBeenCalled();
  fireEvent.press(buttons[1]);
  expect(answer).toHaveBeenCalledWith(1, q.id);
  function ensureArabic(x) {
    if (typeof x === "string") expect(x).not.toMatch(/[0-9A-Za-z]/);
    else if (Array.isArray(x)) x.forEach(ensureArabic);
    else if (x && x.children) ensureArabic(x.children);
  }
  ensureArabic(r.toJSON());
});
import { say } from "./arithmetic";
test.each(b)("محتوى $id", (q) => {
  const f = q.format;
  if (f.options) expect(f.options.map(say)).toEqual(q.choices);
  if (f.panel) expect(f.alt).toContain(f.panel.alt);
  if (f.code.endsWith("c")) {
    expect(q.choices).toEqual([
      "الكمية الأولى أكبر",
      "الكمية الثانية أكبر",
      "الكميتان متساويتان",
      "المعطيات غير كافية",
    ]);
    const [a, z] = f.terms.map((x) => (typeof x === "string" ? x : say(x)));
    expect(f.alt).toContain(
      "الكمية الأولى، " + a + ". الكمية الثانية، " + z + ".",
    );
  }
});
import { start, initial, startMistakes, submit, current } from "./engine";
test("مراجعة استعادة الكل من القطاع بعد خطأ في المسألة النصية", () => {
  const s = start(initial(), 18, "18-05"),
    q = current(s);
  const review = startMistakes(submit(s, (q.answer + 1) % 4, q.id));
  expect(review.game.ids).toHaveLength(15);
  expect(review.game.ids[5]).toBe(q.id);
  expect(review.game.ids[10]).toBe("18-19");
  expect(21 / 0.35).not.toBe(32 / 0.4);
});
test("حساب المقارنات وشواهد عدم الكفاية", () => {
  const cmp = (a, b) => (a > b ? 0 : b > a ? 1 : 2);
  const varies = (a, b, c) => {
    expect(cmp(a, c)).not.toBe(cmp(b, c));
    return 3;
  };
  expect(
    Object.fromEntries(
      b.filter((q) => q.format.code.endsWith("c")).map((q) => [q.id, q.answer]),
    ),
  ).toEqual({
    "03-16": cmp(325, 318),
    "19-18": cmp(250 * 0.8 * 0.9, 250 - 65),
    "20-19": cmp(84 / 12, 105 / 15),
    "25-16": varies(19, 100, 81),
    "34-27": cmp(12 + 15 * 5, 41 + 15 * 3),
    "14-20": cmp(7 * 9, 5 * 12),
    "15-19": cmp(70, 8.5 ** 2),
    "16-19": cmp(3 ** 3, 27),
    "07-30": varies(5 ** 2 - 3 ** 2, 3 ** 2 - 5 ** 2, 0),
    "22-29": cmp(17 + 25, 24 + 18),
    "25-17": cmp(9 * 4, 6 * 7),
    "30-14": varies(60, 85, 76),
    "14-23": cmp(3 / 6, 4 / 8),
    "10-18": cmp(1 + 5, 4 - 1),
    "34-40": cmp(12, 11),
    "34-41": cmp(4 + 4 * 6, 42 - 3 * 4),
    "22-39": cmp(19, 28),
    "22-40": cmp(8 * 4 + 11 * 2, (14 * 4 + 7 * 2) * 0.75),
    "23-22": cmp(180 - 82, 82),
    "14-24": cmp(3 / 5, 2 / 5),
    "28-19": cmp(8 * 6 - 4 ** 2, 8 ** 2 / 2),
    "32-23": cmp(Math.abs(-4), Math.abs(-4)),
    "32-24": Math.max(4, 5 + 1) >= (1 + 11) / 2 ? 0 : 3,
  });
});

import { LevelGeometry } from "./LevelGeometry";
import { readFileSync } from "node:fs";
test("تغطية الصيغ المرصودة لا تخلطها بصيغ اللعبة الإضافية", () => {
  const ref = Object.keys(require("./formats/reference.json"));
  const rows = readFileSync("formats/base.csv", "utf8")
    .trim()
    .split("\n")
    .slice(1);
  const codes = new Map(
    rows.map((line) => {
      const fields = line.split(",");
      return [fields[0], fields[4]];
    }),
  );
  const all = require("./bank.json");
  function counts(n) {
    const found = new Map(ref.map((c) => [c, new Set()]));
    for (const q of all.slice(0, n))
      found.get(q.format?.code ?? codes.get(q.id))?.add(q.level);
    return [1, 2, 3].map(
      (d) => Array.from(found.values()).filter((v) => v.size === d).length,
    );
  }
  expect(ref).toHaveLength(62);
  expect(counts(688)).toEqual([37, 12, 13]);
  expect(counts(all.length)).toEqual([0, 0, 62]);
  for (const q of all.slice(688)) {
    const { code, panel, terms } = q.format;
    expect(ref).toContain(code);
    if ("ghx".includes(code[0])) {
      expect(panel.kind).toBe("geo");
      expect(
        render(<LevelGeometry shape={panel.shape} />).toJSON(),
      ).not.toBeNull();
    }
    if ("ms".includes(code[0])) expect(terms.length).toBeGreaterThan(0);
    if (code[0] === "p")
      expect(panel.values.reduce((a, v) => a + v, 0)).toBe(100);
    if (code[0] === "t")
      expect(panel.rows.every((r) => r.length === panel.rows[0].length)).toBe(
        true,
      );
    if (code[0] === "l")
      for (const series of panel.kind === "curve"
        ? [panel.values]
        : panel.values)
        expect(series).toHaveLength(panel.labels.length);
  }
});
test("تدقيق الشروط المتداخلة والفروق المتتالية", () => {
  const pick = (code) =>
    require("./bank.json")
      .slice(688)
      .find((q) => q.format.code + q.level === code);
  const garden = pick("gu3"),
    lead = pick("lo3");
  const arabic = (n) =>
    Number(n.replace(/[٠-٩]/g, (x) => "٠١٢٣٤٥٦٧٨٩".indexOf(x)));
  const impossible = garden.choices
    .map(arabic)
    .filter((w) => w * (15 - w) - 8 < 42);
  expect(impossible).toEqual([arabic(garden.choices[garden.answer])]);
  const [first, second] = lead.format.panel.values;
  const diff = first.map((x, i) => x - second[i]);
  const changes = diff.slice(1).map((x, i) => x - diff[i]);
  expect(changes).toEqual([4, -5, 5, -1]);
  expect(lead.choices[lead.answer]).toBe("الوقت الرابع");
  expect(pick("mo3").format.alt).toContain("مربع بين قوسين");
  expect(pick("xv3").format.alt).toContain("بلا تدريج");
});

test("مع تكبير الخط على شاشة ضيقة تلتف الصيغة كنص عربي ويظل الزر نفسه متاحًا", () => {
  const dimensions = jest
    .spyOn(require("react-native"), "useWindowDimensions", "get")
    .mockReturnValue(() => ({
      width: 320,
      height: 640,
      fontScale: 2,
      scale: 2,
    }));
  try {
    const q = b.find((item) => item.id === "34-45");
    const answer = jest.fn();
    const r = render(
      <Round state={start(initial(), q.lesson, q.id)} answer={answer} />,
    );
    const names = narration(q).options;
    for (const [i, text] of q.choices.entries()) {
      expect(
        r.getByText(["أ", "ب", "ج", "د"][i] + "، " + text, {
          includeHiddenElements: true,
        }),
      ).toBeTruthy();
      fireEvent(r.getByRole("button", { name: names[i] }), "focus");
    }
    expect(answer).not.toHaveBeenCalled();
    fireEvent.press(r.getByRole("button", { name: names[2] }));
    expect(answer).toHaveBeenCalledWith(2, q.id);
  } finally {
    dimensions.mockRestore();
  }
});
