import React from "react";
import { View, Text, useWindowDimensions } from "react-native";
import { digits } from "./reading";
import { colors } from "./ui";

// Coordinates are physical screen positions. The caller also prints the
// complete, scalable Arabic caption and includes it in the spoken prompt.
export function LevelGeometry({ shape }: { shape: string }) {
  const { width } = useWindowDimensions();
  const scale = Math.min(1, Math.max(0.5, (width - 108) / 224));
  const parts: React.ReactNode[] = [];
  const { ink, sea } = colors;
  const shade = "#79BFC5";
  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    bg = "transparent",
    border = 2,
    r = 0,
    rotate = 0,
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
          borderRadius: r,
          borderWidth: border,
          borderColor: ink,
          backgroundColor: bg,
          transform: [{ rotate: rotate + "rad" }],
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
    const n = Math.hypot(u - x, v - y);
    box(
      (x + u - n) / 2,
      (y + v - t) / 2,
      n,
      t,
      color,
      0,
      0,
      Math.atan2(v - y, u - x),
    );
  }
  function label(x: number, y: number, s: string | number) {
    parts.push(
      <Text
        key={parts.length}
        allowFontScaling={false}
        style={{
          position: "absolute",
          start: x - 26,
          top: y - 11,
          width: 52,
          lineHeight: 22,
          fontSize: 15,
          fontWeight: "700",
          textAlign: "center",
          color: ink,
          includeFontPadding: false,
        }}
      >
        {typeof s === "number" ? digits(s) : s}
      </Text>,
    );
  }
  function point(x: number, y: number) {
    box(x - 4, y - 4, 8, 8, sea, 1, 4);
  }
  function triangle(a: number, b: number, x: number, y: number, base = 134) {
    line(a, base, b, base);
    line(a, base, x, y);
    line(b, base, x, y);
  }
  function axes(ticks = true) {
    line(12, 86, 210, 86);
    line(112, 164, 112, 12);
    line(204, 81, 210, 86);
    line(204, 91, 210, 86);
    line(107, 18, 112, 12);
    line(117, 18, 112, 12);
    label(202, 67, "س");
    label(132, 14, "ص");
    if (!ticks) return;
    for (let i = -5; i <= 5; i++) {
      if (i === 0) continue;
      const x = 112 + 16 * i,
        y = 86 - 16 * i;
      line(x, 82, x, 90);
      if (Math.abs(i) < 5) line(108, y, 116, y);
    }
    label(128, 101, 1);
  }
  switch (shape) {
    case "lvgc2": {
      line(20, 132, 204, 132);
      line(
        112,
        132,
        112 + 105 * Math.cos((82 * Math.PI) / 180),
        132 - 105 * Math.sin((82 * Math.PI) / 180),
      );
      label(154, 108, "أ");
      label(79, 106, "ب");
      label(162, 82, "٨٢°");
      break;
    }
    case "lvgi1":
      box(28, 24, 168, 144);
      label(112, 12, 7);
      label(112, 92, 42);
      label(14, 94, "؟");
      break;
    case "lvgi3":
      box(21, 34, 182, 104);
      line(125, 34, 125, 138);
      label(73, 86, 64);
      label(164, 150, "؟");
      break;
    case "lvgj1":
      triangle(28, 196, 134, 30);
      label(22, 147, "أ");
      label(202, 147, "ب");
      label(134, 16, "ج");
      label(112, 148, "٨٫٧");
      break;
    case "lvgj3": {
      const h = 14 * Math.sqrt(100 - 6.5 ** 2);
      triangle(21, 203, 112, 134 - h);
      line(112, 134 - h, 112, 134, sea);
      box(112, 124, 10, 10);
      label(112, 149, 13);
      label(49, 70, 10);
      label(175, 70, 10);
      label(98, 92, "؟");
      break;
    }
    case "lvgo2":
    case "lvgo3": {
      const outer = shape === "lvgo3",
        a = outer ? 22 : 58,
        b = outer ? 160 : 166;
      const left = Math.tan(((outer ? 49 : 73) * Math.PI) / 180),
        right = Math.tan(((outer ? 68 : 56) * Math.PI) / 180);
      const x = a + ((b - a) * right) / (left + right),
        y = 134 - (x - a) * left;
      triangle(a, b, x, y);
      label(a, 148, "أ");
      label(b, 148, "ب");
      label(x, y - 13, "ج");
      label(a + 29, 118, outer ? "٤٩°" : "٧٣°");
      if (outer) {
        line(b, 134, 207, 134);
        label(207, 148, "د");
        label(178, 108, "١١٢°");
      } else label(b - 33, 118, "٥٦°");
      break;
    }
    case "lvgq1":
      box(50, 22, 124, 124);
      label(112, 158, "س");
      break;
    case "lvgq3":
      box(22, 51, 180, 72);
      line(94, 51, 94, 123);
      label(58, 87, "أ");
      label(148, 87, "ب");
      label(112, 36, "س");
      label(11, 87, 3);
      break;
    case "lvgu1":
      line(46, 18, 46, 142);
      line(46, 142, 191, 142);
      box(46, 128, 14, 14);
      line(46, 142, 173, 42, sea);
      label(111, 123, "س");
      break;
    case "lvgu3":
      box(22, 32, 180, 110);
      label(112, 17, "الطول");
      label(110, 90, "العرض");
      line(110, 47, 110, 72, sea);
      line(110, 106, 110, 130, sea);
      break;
    case "lvgy1":
      line(60, 140, 60, 26);
      line(60, 140, 182, 140);
      line(60, 122, 78, 122, sea);
      line(78, 122, 78, 140, sea);
      label(60, 14, "أ");
      label(42, 148, "ب");
      label(198, 140, "ج");
      label(42, 80, 6);
      break;
    case "lvgy2":
      triangle(20, 204, 112, 134 - 92 * Math.tan((41 * Math.PI) / 180));
      label(70, 119, "٤١°");
      label(112, 40, "؟");
      line(66, 86, 75, 97);
      line(149, 97, 158, 86);
      break;
    case "lvgy3":
      triangle(22, 202, 112, 20);
      line(52, 96, 172, 96, sea);
      label(67, 50, 4);
      label(24, 111, 2);
      for (const y of [96, 134]) {
        line(107, y - 6, 115, y);
        line(107, y + 6, 115, y);
      }
      break;
    case "lvgz1": {
      const x = (6 ** 2 + 9 ** 2 - 7 ** 2) / 18;
      triangle(22, 202, 22 + 20 * x, 134 - 20 * Math.sqrt(36 - x * x));
      label(112, 149, 9);
      label(45, 76, 6);
      label(168, 76, 7);
      break;
    }
    case "lvgz2":
      box(24, 42, 176, 88);
      label(112, 26, 8);
      label(112, 87, "العرض");
      break;
    case "lvhc1":
      for (let j = 0; j < 2; j++) {
        label(200, 58 + j * 58, j === 0 ? "أ" : "ب");
        for (let i = 0; i < 5; i++)
          box(22 + 32 * i, 42 + 58 * j, 32, 32, i >= 2 + j ? shade : "white");
      }
      break;
    case "lvhc3":
      box(122, 46, 88, 66, shade);
      box(166, 46, 44, 44, "white");
      label(166, 32, "أ");
      parts.push(
        <View
          key={parts.length}
          style={{
            position: "absolute",
            start: 14,
            top: 46,
            width: 0,
            height: 0,
            borderBottomWidth: 88,
            borderEndWidth: 88,
            borderBottomColor: shade,
            borderEndColor: "transparent",
          }}
        />,
      );
      box(14, 46, 88, 88);
      line(14, 46, 102, 134);
      label(58, 32, "ب");
      break;
    case "lvhi1":
      box(19, 38, 186, 96);
      box(19, 38, 114, 96, shade);
      label(76, 86, 19);
      label(169, 86, "؟");
      label(112, 22, 31);
      break;
    case "lvhi3":
      box(42, 22, 140, 140, shade);
      box(62, 42, 100, 100, "white");
      label(112, 10, 14);
      break;
    case "lvhj1":
      box(20, 40, 184, 92);
      box(20, 40, 105, 92, shade);
      label(72, 86, "٢٢٫٧");
      break;
    case "lvhj3":
      box(16, 38, 192, 96, shade);
      label(112, 24, 12);
      label(8, 86, 6);
      for (const x of [64, 160]) {
        box(x - 32, 54, 64, 64, "white", 2, 32);
        line(x - 32, 86, x + 32, 86);
        label(x, 72, 4);
      }
      break;
    case "lvxc2":
      axes();
      point(48, 54);
      label(48, 39, "أ");
      point(160, 150);
      label(176, 150, "ب");
      break;
    case "lvxc3":
      line(13, 86, 209, 86);
      line(203, 81, 209, 86);
      line(203, 91, 209, 86);
      line(80, 86, 144, 86, sea, 4);
      for (const i of [1, 4, 5, 8, 11]) {
        const x = 16 + i * 16;
        if (i === 4 || i === 8) box(x - 5, 81, 10, 10, "white", 2, 5);
        else if (i === 5) line(x, 81, x, 91);
        else point(x, 86);
        label(x, 104, i);
      }
      label(32, 66, "أ");
      label(192, 66, "ب");
      break;
    case "lvxo2":
      axes();
      point(160, 118);
      label(175, 118, "ن");
      break;
    case "lvxo3":
      axes();
      line(32, 70, 160, 38, sea);
      point(32, 70);
      point(160, 38);
      label(32, 55, "أ");
      label(175, 38, "ب");
      break;
    case "lvxv3":
      axes(false);
      triangle(64, 192, 112, 22, 118);
      point(64, 118);
      point(192, 118);
      point(112, 22);
      point(88, 70);
      label(72, 63, "م");
      label(50, 127, "أ");
      label(204, 129, "ب");
      label(92, 19, "ج");
      break;
    default:
      return null;
  }
  return (
    <View
      style={{
        alignSelf: "center",
        justifyContent: "center",
        alignItems: "center",
        width: 224 * scale,
        height: 172 * scale,
      }}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        style={{
          direction: "ltr",
          width: 224,
          height: 172,
          backgroundColor: "white",
          transform: [{ scale }],
        }}
      >
        {parts}
      </View>
    </View>
  );
}
