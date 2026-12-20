import { LevelGeometry } from "./LevelGeometry";
import React from "react";
import { View, Text, useWindowDimensions } from "react-native";
import { digits } from "./reading";
import { colors } from "./ui";

// Local drawing coordinates always increase rightwards. All measurements and
// conditions are repeated in the adjacent Arabic caption (or option label).
export function Geometry({
  shape,
  option,
}: {
  shape: string;
  option?: number;
}) {
  const { width: screen } = useWindowDimensions();
  if (shape.startsWith("lv")) return <LevelGeometry shape={shape} />;
  const choice = shape === "triangles";
  const width = choice ? 126 : 220,
    height = choice ? 132 : 152;
  const scale = Math.min(
    1,
    Math.max(0.55, (screen - (choice ? 180 : 100)) / width),
  );
  const parts: React.ReactNode[] = [];
  const { ink, sea, mint, paper } = colors;
  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    bg = "transparent",
    border = 0,
    round = false,
    rotation = 0,
  ) {
    parts.push(
      <View
        key={parts.length}
        style={{
          position: "absolute",
          start: x,
          top: y,
          width: w,
          height: h,
          backgroundColor: bg,
          borderWidth: border,
          borderColor: ink,
          borderRadius: round ? w / 2 : 0,
          transform: [{ rotate: rotation + "rad" }],
        }}
      />,
    );
  }
  function line(
    x: number,
    y: number,
    u: number,
    v: number,
    color = ink,
    t = 2,
  ) {
    const length = Math.hypot(u - x, v - y);
    box(
      (x + u - length) / 2,
      (y + v - t) / 2,
      length,
      t,
      color,
      0,
      false,
      Math.atan2(v - y, u - x),
    );
  }
  function label(x: number, y: number, value: string | number) {
    parts.push(
      <Text
        key={parts.length}
        allowFontScaling={false}
        style={{
          position: "absolute",
          start: x - 22,
          top: y - 12,
          width: 44,
          lineHeight: 24,
          fontSize: 16,
          fontWeight: "700",
          textAlign: "center",
          color: ink,
          includeFontPadding: false,
        }}
      >
        {typeof value === "number" ? digits(value) : value}
      </Text>,
    );
  }
  function point(x: number, y: number) {
    box(x - 4, y - 4, 8, 8, sea, 0, true);
  }
  function corner(x: number, y: number) {
    line(x, y - 8, x + 8, y - 8);
    line(x + 8, y - 8, x + 8, y);
  }
  function right(x: number, y: number) {
    line(x - 8, y - 5, x, y);
    line(x - 8, y + 5, x, y);
  }
  function up(x: number, y: number) {
    line(x - 5, y + 8, x, y);
    line(x + 5, y + 8, x, y);
  }
  function grid(
    x: number,
    y: number,
    rows: number,
    cols: number,
    step: number,
    filled: (i: number, j: number) => boolean,
  ) {
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const left = x + j * step,
          top = y + i * step;
        const shade = filled(i, j);
        box(left, top, step, step, shade ? mint : "white", 1);
        if (shade)
          line(left + 3, top + step - 3, left + step - 3, top + 3, sea);
      }
  }
  switch (shape) {
    case "panels":
      box(125, 56, 81, 36, paper, 2);
      label(165, 74, "أ");
      label(165, 42, 9);
      label(114, 74, 4);
      box(31, 43, 54, 63, paper, 2);
      label(58, 74, "ب");
      label(58, 30, 6);
      label(19, 74, 7);
      break;
    case "transversal":
      line(92, 5, 92, 139);
      line(20, 66, 200, 21);
      line(20, 122, 200, 103);
      label(120, 25, "٧٦°");
      label(116, 93, "س");
      break;
    case "cube":
      box(57, 49, 82, 82, paper, 2);
      line(57, 49, 97, 14);
      line(139, 49, 179, 14);
      line(139, 131, 179, 96);
      line(97, 14, 179, 14);
      line(179, 14, 179, 96);
      break;
    case "route":
      line(73, 116, 145, 116);
      right(145, 116);
      line(145, 116, 145, 17);
      up(145, 17);
      point(73, 116);
      label(109, 131, 8);
      label(164, 64, 11);
      break;
    case "angles":
      line(36, 111, 186, 111);
      line(36, 111, 96, 15);
      line(96, 15, 186, 111);
      label(36, 127, "أ");
      label(186, 127, "ب");
      label(78, 16, "ج");
      label(73, 96, "٥٨°");
      label(143, 96, "٤٧°");
      break;
    case "bound":
    case "algebra":
      box(41, 36, 147, 80, paper, 2);
      label(114, 21, "س");
      label(23, 76, shape === "bound" ? "ص" : 11);
      break;
    case "hinge":
      line(44, 40, 90, 105, ink, 5);
      line(90, 105, 192, 24, ink, 5);
      box(83, 98, 14, 14, mint, 2, true);
      label(53, 84, 8);
      label(154, 76, 13);
      break;
    case "prism":
      line(36, 128, 36, 56);
      line(36, 56, 132, 128);
      line(36, 128, 132, 128);
      corner(36, 128);
      line(100, 14, 196, 86);
      line(36, 56, 100, 14);
      line(132, 128, 196, 86);
      // Dashed hidden edges meeting the far right-angle vertex.
      for (let i = 0; i < 8; i++) {
        line(100, 14 + 9 * i, 100, 19 + 9 * i, sea, 1);
        line(100 + 12 * i, 86, 107 + 12 * i, 86, sea, 1);
        line(36 + 8 * i, 128 - 5.25 * i, 41 + 8 * i, 125 - 5.25 * i, sea, 1);
      }
      label(21, 92, 6);
      label(84, 140, 8);
      label(179, 114, 9);
      break;
    case "triangles": {
      if (option === undefined) return null;
      const [a, b, c] = [
        [5, 5, 6],
        [6, 6, 6],
        [4, 5, 6],
        [6, 8, 10],
      ][option];
      // The altitude lands a distance (a²+c²−b²)/(2c) from the left.
      const offset = (a * a + c * c - b * b) / (2 * c);
      const x = 23 + (80 * offset) / c,
        y = 81 - (80 * Math.sqrt(a * a - offset * offset)) / c;
      line(23, 81, 103, 81);
      line(23, 81, x, y);
      line(103, 81, x, y);
      // Allow extra clearance for enlarged text in web previews.
      label((23 + x) / 2 - 26, (81 + y) / 2 - 14, a);
      label((103 + x) / 2 + 26, (81 + y) / 2 - 14, b);
      label(63, 99, c);
      break;
    }
    case "grids":
      grid(129, 55, 2, 3, 26, (i) => i === 0);
      grid(9, 59, 2, 4, 22, (_, j) => j % 2 === 0);
      label(168, 36, "أ");
      label(53, 36, "ب");
      break;
    case "cells":
      grid(38, 18, 3, 4, 36, (i, j) => i === 0 || (i === 1 && j === 3));
      break;
    case "disk":
      box(50, 12, 120, 120, sea, 0, true);
      box(50, 72, 120, 60, "white");
      box(50, 12, 120, 120, "transparent", 2, true);
      line(50, 72, 170, 72);
      point(110, 72);
      label(139, 88, 6);
      break;
    case "notch":
      box(45, 28, 130, 90, mint, 2);
      box(125, 28, 50, 60, "white", 2);
      label(85, 14, 8);
      label(188, 103, 3);
      label(110, 131, 13);
      label(31, 73, 9);
      break;
    case "numberLine":
      line(5, 72, 215, 72);
      right(215, 72);
      for (let x = 15; x <= 195; x += 20) line(x, 66, x, 78);
      point(15, 72);
      point(135, 72);
      point(195, 72);
      label(15, 50, "أ");
      label(135, 50, "ب");
      label(195, 50, "ج");
      line(4, 94, 11, 94);
      label(17, 94, 5);
      label(115, 94, 0);
      label(135, 94, 1);
      label(195, 94, 4);
      break;
    case "quadrant":
    case "distance":
      for (let i = -3; i <= 3; i++) {
        const x = 110 + i * 18,
          y = 72 + i * 18;
        line(x, 18, x, 126, "#C3CEDD", 1);
        line(38, y, 182, y, "#C3CEDD", 1);
        line(x, 68, x, 76);
        line(106, y, 114, y);
      }
      line(38, 72, 190, 72);
      right(190, 72);
      line(110, 126, 110, 6);
      up(110, 6);
      label(204, 72, "س");
      label(92, 13, "ص");
      label(98, 86, 0);
      if (shape === "quadrant") {
        point(56, 36);
        label(40, 34, "ن");
      } else {
        line(74, 90, 146, 36, sea);
        point(74, 90);
        point(146, 36);
        label(62, 101, "أ");
        label(159, 29, "ب");
      }
      break;
    default:
      return null;
  }
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        alignSelf: "center",
        width: width * scale,
        height: height * scale,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          width,
          height,
          direction: "ltr",
          backgroundColor: "white",
          borderRadius: 10,
          transform: [{ scale }],
        }}
      >
        {parts}
      </View>
    </View>
  );
}
