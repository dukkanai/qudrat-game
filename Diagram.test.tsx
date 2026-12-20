import React from "react";
import { render, screen } from "@testing-library/react-native";
import { bank } from "./engine";
import { Diagram, diagramText } from "./Diagram";
import { digits, narration } from "./reading";
import { colors } from "./ui";

import figures from "./curriculum/patterns/figures.json";
const diagrams = bank.filter((q) => q.diagram);
test("كل سؤال في عدّ الأشكال له رسم وبقية المهارات تحتفظ برسومها", () => {
  expect(diagrams.filter((q) => q.lesson === 6)).toHaveLength(14);
  expect(diagrams.filter((q) => q.lesson === 6)).toEqual(
    bank.filter((q) => q.lesson === 6),
  );
  expect(diagrams.filter((q) => bank.slice(0, 420).includes(q))).toHaveLength(
    24,
  );
  for (const [id, diagram] of Object.entries(figures)) {
    const q = bank.find((x) => x.id === id)!;
    expect(q.diagram).toEqual(diagram);
    const numbers = (s: string) => s.match(/[٠-٩]+/g) ?? [];
    const ordered = diagram.slice(1).map((x) => digits(Math.abs(Number(x))));
    expect(numbers(diagramText(q))).toEqual(ordered);
    expect(numbers(narration(q).question).slice(0, ordered.length)).toEqual(
      ordered,
    );
  }
  expect(diagrams.length).toBeGreaterThanOrEqual(37);
  expect(
    bank.filter((q) => !q.diagram).every((q) => diagramText(q) === ""),
  ).toBe(true);
});

test.each(diagrams)(
  "$id الرسم ينقل المعطيات دون كشف الإجابة أو تكرار النطق",
  (q) => {
    const [kind, a, b, count] = q.diagram!;
    const caption = diagramText(q);
    expect(caption).not.toBe("");
    expect(caption.normalize("NFKC")).not.toMatch(/[a-z0-9\p{Cf}]/iu);
    const numbers = caption.match(/[٠-٩]+/g) ?? [];
    expect(numbers).not.toContain(q.choices[q.answer]);
    const question = narration(q).question;
    for (const n of numbers) expect(question.match(/[٠-٩]+/g)).toContain(n);
    if (kind === "broken") {
      expect(q.diagram).toEqual(["broken", 2, 2]);
      expect(question).toContain("العليا اليمنى");
      expect(caption).toContain("العليا اليمنى");
    } else {
      expect(numbers).toContain(digits(a));
      if (b) {
        if (kind === "grid" && b <= 2) {
          expect(question).toContain(b === 2 ? "صفين" : "صف واحد");
          expect(caption).toContain(b === 2 ? "صفان" : "صف واحد");
        } else expect(numbers).toContain(digits(b));
      }
      if (count) expect(numbers).toContain(digits(Math.abs(count)));
    }
    render(<Diagram q={q} />);
    expect(screen.queryByText(caption)).toBeNull();
    expect(
      screen.getByText(caption, { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.getByText(/الرسم توضيحي/)).toBeTruthy();
    type Part = {
      type: unknown;
      props: {
        style: {
          position?: string;
          width: number;
          height: number;
          backgroundColor?: string;
        };
      };
    };
    const shapes: Part[] = screen.root.findAll(
      (node: Part) =>
        typeof node.type === "string" &&
        node.props.style?.position === "absolute",
    );
    if (kind === "grid" || kind === "broken")
      expect(shapes).toHaveLength(a + b + 2);
    if (kind === "diameters" || kind === "rays")
      expect(shapes).toHaveLength(a + 2);
    if (kind === "sectors") expect(shapes).toHaveLength(5);
    if (kind === "disks") expect(shapes).toHaveLength(a + 4);
    if (kind === "pictogram") {
      expect(shapes).toHaveLength(b + 1);
      expect(shapes[b].props.style.width).toBeCloseTo(
        shapes[0].props.style.width / 2,
      );
    }
    if (kind === "water") expect(shapes).toHaveLength(9);
    if (kind === "centers" || kind === "stock") {
      const values = q.diagram!.slice(kind === "stock" ? 2 : 1).map(Number);
      const bars = shapes.slice(2);
      expect(bars).toHaveLength(values.length);
      const ratio = bars[0].props.style.height / values[0];
      bars.forEach(({ props: { style } }, i) => {
        expect(style.height).toBeCloseTo(Math.abs(values[i]) * ratio);
        expect(style.backgroundColor).toBe(
          (kind === "stock" ? values[i] > 0 : i % 2 === 0)
            ? colors.sea
            : "white",
        );
      });
    }
    if (kind === "attendance" || kind === "stems") {
      for (const word of kind === "attendance"
        ? ["القاعة", "حضور", "غياب"]
        : ["الساق", "الأوراق"])
        expect(
          screen.getByText(word, { includeHiddenElements: true }),
        ).toBeTruthy();
    }
    if (kind === "lines") expect(shapes).toHaveLength(a + b);
    if (kind === "fan") expect(shapes).toHaveLength(a + 3);
    if (kind === "shade")
      expect(
        shapes.filter((x) => x.props.style.backgroundColor === colors.mint),
      ).toHaveLength(count);
    if (kind === "broken")
      expect(shapes[a + 1].props.style.width - 2).toBeCloseTo(
        (shapes[a + 2].props.style.width - 2) / 2,
      );
  },
);
