import React from "react";
import { Platform, View, Text, ScrollView } from "react-native";
import { digits } from "./reading";
import type { Question } from "./engine";
import { colors, Line } from "./ui";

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
    case "root":
      return row(glyph("√"), <View style={{ borderTopWidth: 2 }}>{a}</View>);
    case "power":
    case "square": {
      // Reserve the superscript's height inside the term so a denominator
      // or a radicand cannot paint its exponent across the bar above it.
      const exponent = op === "power" ? y : 2;
      return (
        <View
          style={{
            direction: "ltr",
            flexDirection: "row",
            alignItems: "flex-start",
            gap: 4,
          }}
        >
          <View style={{ paddingTop: 10 }}>{grouped(x)}</View>
          {typeof exponent === "number"
            ? glyph(digits(exponent), 15)
            : draw(exponent)}
        </View>
      );
    }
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
              marginVertical: 4,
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
export function Formula({
  expr,
  inHeading = false,
}: {
  expr: Expr;
  inHeading?: boolean;
}) {
  const [windowWidth, setWindowWidth] = React.useState(0);
  const [contentWidth, setContentWidth] = React.useState(0);
  const overflow = windowWidth > 0 && contentWidth > windowWidth + 1;
  // "group" keeps the same web element when zoom or rotation changes its
  // overflow. Replacing the element would detach the layout observer.
  const scrollProps =
    Platform.OS === "web" && overflow
      ? {
          role: "group" as const,
          tabIndex: 0 as const,
          accessibilityLabel: "صيغة قابلة للتمرير أفقيًا",
        }
      : {};
  return (
    <>
      <ScrollView
        {...scrollProps}
        horizontal
        onLayout={({ nativeEvent }) => setWindowWidth(nativeEvent.layout.width)}
        onContentSizeChange={setContentWidth}
        contentContainerStyle={{
          padding: 12,
          flexGrow: 1,
          justifyContent: "center",
        }}
      >
        <View
          aria-hidden={inHeading}
          accessible={!inHeading}
          accessibilityLanguage="ar-SA"
          accessibilityLabel={inHeading ? undefined : say(expr)}
        >
          <View
            aria-hidden
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {draw(expr)}
          </View>
        </View>
      </ScrollView>
      {overflow && (
        <Line size={15} color={colors.muted}>
          مرّر أفقيًا لرؤية الصيغة كاملة.
        </Line>
      )}
    </>
  );
}
