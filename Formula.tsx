import React from "react";
import { View, Text, ScrollView } from "react-native";
import { digits } from "./reading";
import type { Question } from "./engine";
import { colors } from "./ui";

type Op = "+" | "−" | "×" | "÷" | "=" | "<";
type Unary = "root" | "square" | "negative" | "group" | "percent";
export type Expr = number | "س" | [Unary, Expr] | [Op, Expr, Expr];
const words = {
  "+": "زائد",
  "−": "ناقص",
  "×": "ضرب",
  "÷": "على",
  "=": "يساوي",
  "<": "أصغر من",
};
export function say(e: Expr): string {
  if (typeof e === "number") return digits(e);
  if (e === "س") return "سين";
  const [op, x, y] = e;
  const a = say(x);
  switch (op) {
    case "root":
      return "الجذر التربيعي للمقدار " + a + " نهاية الجذر";
    case "square":
      return "مربع " + a;
    case "negative":
      return "سالب " + a;
    case "group":
      return "بين قوسين " + a + " نهاية القوسين";
    case "percent":
      return a + " في المئة";
    case "÷":
      return "كسر بسطه " + a + " ومقامه " + say(y) + " نهاية الكسر";
    default:
      return a + " " + words[op] + " " + say(y);
  }
}
export function solution(q: Question): Expr | undefined {
  if (q.id === "18-01") {
    const [a, b] = q.visual!.rows.map((row) => Number(row[1]));
    return ["=", ["÷", a, ["+", a, b]], ["percent", (100 * a) / (a + b)]];
  }
  if (q.id === "20-04") {
    const [minutes, bread] = q.visual!.rows[0];
    const count = Number(
      String(minutes).replace(/[٠-٩]/g, (x) => String("٠١٢٣٤٥٦٧٨٩".indexOf(x))),
    );
    return [
      "=",
      ["×", ["÷", Number(bread), count], 9],
      (Number(bread) / count) * 9,
    ];
  }
}
function glyph(t: string, size = 21) {
  return (
    <Text
      style={{
        fontSize: size,
        color: colors.ink,
        textAlign: "center",
        writingDirection: "ltr",
      }}
    >
      {t}
    </Text>
  );
}
// Keep unary signs, digits and comparisons isolated. Flow the actual
// arithmetic from the right without reversing the expression tree.
function row(...children: React.ReactNode[]) {
  return layout("ltr", ...children);
}
function layout(direction: "ltr" | "rtl", ...children: React.ReactNode[]) {
  return (
    <View
      style={{
        direction,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
      }}
    >
      {children.map((item, i) => (
        <React.Fragment key={i}>{item}</React.Fragment>
      ))}
    </View>
  );
}
function draw(e: Expr): React.ReactNode {
  if (typeof e === "number") return glyph(digits(e));
  if (e === "س") return glyph(e);
  const [op, x, y] = e;
  const a = draw(x);
  switch (op) {
    case "root":
      return row(glyph("√"), <View style={{ borderTopWidth: 2 }}>{a}</View>);
    case "square":
      return row(
        a,
        <View style={{ alignSelf: "flex-start", marginTop: -6 }}>
          {glyph("٢", 15)}
        </View>,
      );
    case "negative":
      return row(glyph("−"), a);
    case "group":
      return row(glyph("("), a, glyph(")"));
    case "percent":
      return row(a, glyph("٪"));
    case "÷":
      return (
        <View style={{ alignItems: "center", paddingHorizontal: 4 }}>
          {a}
          <View
            style={{
              height: 2,
              alignSelf: "stretch",
              backgroundColor: colors.ink,
            }}
          />
          {draw(y)}
        </View>
      );
    default:
      return layout(op === "<" ? "ltr" : "rtl", a, glyph(op), draw(y));
  }
}
export function Formula({ expr }: { expr: Expr }) {
  return (
    <ScrollView
      horizontal
      contentContainerStyle={{
        padding: 12,
        flexGrow: 1,
        justifyContent: "center",
      }}
    >
      <View
        accessible
        accessibilityLanguage="ar-SA"
        accessibilityLabel={say(expr)}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {draw(expr)}
        </View>
      </View>
    </ScrollView>
  );
}
