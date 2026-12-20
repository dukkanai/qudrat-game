import React from "react";
import { View, Text, ScrollView } from "react-native";
import { digits } from "./reading";
import type { Question } from "./engine";
import { colors } from "./ui";

import { say, type Expr } from "./arithmetic";
export { say, type Expr };
export function solution(q: Question): Expr | undefined {
  if (q.calculation) {
    const value = Number(
      q.choices[q.answer]
        .replace("٪", "")
        .replace("٫", ".")
        .replace(/[٠-٩]/g, (x) => String("٠١٢٣٤٥٦٧٨٩".indexOf(x))),
    );
    // Display the final numeric calculation. The worked text supplies units.
    return ["=", q.calculation, value];
  }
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
  if (e === "س" || e === "؟") return glyph(e);
  const [op, x, y] = e;
  const a = draw(x);
  const grouped = (term: Expr) =>
    Array.isArray(term) &&
    ["+", "−", "×", "negative", "power"].includes(term[0])
      ? draw(["group", term])
      : draw(term);
  switch (op) {
    case "pair":
      return row(glyph("("), a, glyph("،"), draw(y), glyph(")"));
    case "mixed":
      return row(a, draw(y));
    case "abs":
      return row(glyph("∣"), a, glyph("∣"));
    case "cubeRoot":
      return row(glyph("∛"), <View style={{ borderTopWidth: 2 }}>{a}</View>);
    case "power":
      return row(
        grouped(x),
        <View style={{ alignSelf: "flex-start", marginTop: -10 }}>
          {typeof y === "number" ? glyph(digits(y), 15) : draw(y)}
        </View>,
      );
    case "root":
      return row(glyph("√"), <View style={{ borderTopWidth: 2 }}>{a}</View>);
    case "square":
      return row(
        grouped(x),
        <View style={{ alignSelf: "flex-start", marginTop: -6 }}>
          {glyph("٢", 15)}
        </View>,
      );
    case "negative":
      return row(glyph("−"), grouped(x));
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
      return layout(
        op === "<" ? "ltr" : "rtl",
        op === "=" ? a : grouped(x),
        glyph(op),
        grouped(y),
      );
  }
}
export function MathOption({ expr }: { expr: Expr }) {
  return (
    <View style={{ paddingVertical: 12, alignItems: "center" }}>
      {draw(expr)}
    </View>
  );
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
