import React from "react";
import { ScrollView, View } from "react-native";
import {
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react-native";
import { Expr, Formula, say, solution } from "./Formula";
import { bank } from "./engine";
import { digits } from "./reading";

const examples: [Expr, string][] = [
  [["−", 2, 5], "٢ ناقص ٥"],
  [["<", "س", ["negative", 3]], "سين أصغر من سالب ٣"],
  [["÷", ["+", "س", 1], 3], "كسر بسطه سين زائد ١ ومقامه ٣ نهاية الكسر"],
  [
    ["square", ["group", ["negative", 3]]],
    "مربع بين قوسين سالب ٣ نهاية القوسين",
  ],
  [["negative", ["square", 3]], "سالب مربع ٣"],
  [
    ["root", ["+", ["square", 3], 7]],
    "الجذر التربيعي للمقدار مربع ٣ زائد ٧ نهاية الجذر",
  ],
  [["percent", 15], "١٥ في المئة"],
];
test.each(examples)("تطابق البنية والنطق %j", (expr, spoken) => {
  render(<Formula expr={expr} />);
  expect(say(expr)).toBe(spoken);
  expect(screen.getByLabelText(spoken)).toBeTruthy();
});
test("ارتباط الرسم والجدول بالحل", () => {
  const figures = bank.filter((q) => q.visual);
  expect(figures.map((q) => say(solution(q)!))).toEqual([
    "كسر بسطه ٢٠ ومقامه ٢٠ زائد ٣٠ نهاية الكسر يساوي ٤٠ في المئة",
    "كسر بسطه ١٤ ومقامه ٢ نهاية الكسر ضرب ٩ يساوي ٦٣",
  ]);
});
test("تظهر إشارة تمرير الصيغة عند تجاوز عرضها المساحة المتاحة فقط", () => {
  render(<Formula expr={["−", 12, 5]} />);
  const scroll = screen.UNSAFE_getByType(ScrollView);
  const resize = (width: number) =>
    fireEvent(scroll, "layout", { nativeEvent: { layout: { width } } });
  resize(258);
  fireEvent(scroll, "contentSizeChange", 335, 65);
  expect(screen.getByText(/مرّر أفقيًا/)).toBeTruthy();
  expect(screen.getByLabelText("١٢ ناقص ٥")).toBeTruthy();
  resize(355);
  expect(screen.queryByText(/مرّر أفقيًا/)).toBeNull();
});
test("الإجابات المحسوبة حسب الدروس ومطابقة مفتاح كل سؤال", () => {
  const answers = [
    [
      (20 * 100) / (20 + 30),
      80 / 4,
      100 - 65,
      900 / 30,
      21 / 0.35,
      4500 / 300,
      18000 / 120,
      400 * 0.7 * 0.75,
      27 / 0.25 / 0.6,
      11000 / 500,
    ],
    [
      150 * 0.8,
      (20 * 100) / 80,
      91 - 70,
      6000 / 240,
      230 / 1.15,
      6000 / 300,
      2000 / 80,
      6000 / 400,
      550 / 0.88 / 1.25,
      3000 / 150,
    ],
    [
      (18 / 3) * 7,
      60 / 6,
      5 * 8,
      (14 / 2) * 9,
      (3 * 16) / 8,
      (24 / 2) * 3,
      (600 / 4 / 5) * 6 * 3,
      (5 / 6 / (1 / 6 + 1 / 3)) * 60,
      (6 * 5 * 8) / 10 / 4,
      (450 * 0.8 * 5) / 9,
    ],
  ];
  expect(new Set(bank.map((q) => q.prompt)).size).toBe(bank.length);
  for (let level = 1; level <= 3; level++)
    expect(bank.slice(0, 600).filter((q) => q.level === level)).toHaveLength(
      200,
    );
  answers.forEach((list, k) =>
    list.forEach((n, j) => {
      const q = bank[k * 10 + j];
      expect(q.id).toBe(18 + k + "-" + String(j + 1).padStart(2, "0"));
      expect(q.lesson).toBe(18 + k);
      expect(q.version).toBe(1);
      for (const values of [q.choices, q.explanations]) {
        expect(values).toHaveLength(4);
        expect(new Set(values).size).toBe(4);
      }
      const percent = q.choices[0].endsWith("٪");
      expect(q.choices.every((x) => x.endsWith("٪") === percent)).toBe(true);
      expect(n).toBeCloseTo(Math.round(n), 9);
      expect(q.choices[q.answer]).toBe(
        digits(Math.round(n)) + (percent ? "٪" : ""),
      );
    }),
  );
});

test("تبدأ عملية الطرح من اليمين دون تبديل المعاملين أو نطقهما", () => {
  render(<Formula expr={["−", 12, 5]} />);
  const row = screen
    .UNSAFE_getAllByType(View)
    .find((node) => node.props.style?.flexDirection === "row")!;
  expect(row.props.style.direction).toBe("rtl");
  expect(
    within(row)
      .getAllByText(/.+/, { includeHiddenElements: true })
      .map((t) => t.props.children),
  ).toEqual(["١٢", "−", "٥"]);
  expect(screen.getByLabelText("١٢ ناقص ٥")).toBeTruthy();
});
