import React from "react";
import { View, useWindowDimensions } from "react-native";
import type { Question } from "./engine";
import { digits as d } from "./reading";
import { colors, Line } from "./ui";

// Captions regroup only the givens already spoken in the adjacent question.
// A grid can have two rows expressed in words or digits in the prompt.
export function diagramText(q: Question): string {
  if (!q.diagram) return "";
  const [kind, a, b, count] = q.diagram;
  const rows = b === 1 ? "صف واحد" : b === 2 ? "صفان" : d(b) + " صفوف";
  switch (kind) {
    case "diameters":
      return d(a) + " مستقيمات تمر بالمركز";
    case "rays":
      return d(a) + " أشعة داخل زاوية قائمة من رأسها";
    case "pictogram":
      return (
        "الرمز الكامل يمثّل " +
        d(a) +
        " كتابًا. الرسم يضم " +
        d(b) +
        " رموز كاملة ونصف رمز."
      );
    case "stems":
      return (
        "الساق للعشرات والورقة للآحاد. ساق " +
        d(a) +
        " بأوراق " +
        q.diagram.slice(2, 5).map(Number).map(d).join("، ") +
        "، وساق " +
        d(q.diagram[5]) +
        " بورقتين " +
        d(q.diagram[6]) +
        " و" +
        d(q.diagram[7])
      );
    case "sectors":
      return (
        "قطاعان متجاوران بقياس " +
        d(a) +
        " ثم " +
        d(b) +
        " درجة، وإجمالي الدائرة " +
        d(count) +
        " زائرًا."
      );
    case "centers":
      return (
        "لكل مركز عمود أيمن مصمت للمطلوب ثم أيسر مجوّف للمنجز. من اليمين " +
        [1, 3, 5]
          .map(
            (i) =>
              d(q.diagram![i] as number) +
              " و" +
              d(q.diagram![i + 1] as number),
          )
          .join("، ثم ")
      );
    case "water":
      return (
        "المنسوب بالسنتيمتر من اليوم الأول يمينًا إلى الرابع يسارًا، " +
        q.diagram.slice(1).map(Number).map(d).join(" ثم ")
      );
    case "stock":
      return (
        "الرصيد " +
        d(a) +
        " وحدة، والتغير اليومي من اليمين " +
        q.diagram
          .slice(2)
          .map(Number)
          .map((x) => (x > 0 ? "زيادة " : "نقص ") + d(Math.abs(x)))
          .join("، ")
      );
    case "attendance":
      return (
        "الحضور ثم الغياب. الأولى " +
        d(a) +
        " و" +
        d(b) +
        "، والثانية " +
        d(count) +
        " و" +
        d(q.diagram[4])
      );
    case "corner":
      return (
        "مساحة اللوح " +
        d(a) +
        " سم مربع، ساقا الركن المقطوع " +
        d(b) +
        " و" +
        d(count) +
        " سم"
      );
    case "disks":
      return (
        "صف من " +
        d(a) +
        " أقراص متطابقة متماسة بطول المستطيل البالغ " +
        d(b) +
        " سم."
      );
    case "arch":
      return (
        "عرض الواجهة وقطر نصف القرص " +
        d(a) +
        " مترًا، وارتفاع المستطيل " +
        d(b) +
        " مترًا"
      );
    case "parallel":
      return (
        "طول كل قاعدة " + d(a) + " سم، والبعد بين المتوازيين " + d(b) + " سم"
      );
    case "grid":
      return d(a) + " أعمدة، " + rows;
    case "lines":
      return d(a) + " مستقيمات رأسية، " + d(b) + " أفقية";
    case "fan":
      return d(a) + " قطع داخلية من الرأس إلى القاعدة";
    case "broken":
      return "صفان وعمودان، حُذف الضلع العلوي للخلية العليا اليمنى";
    case "right":
      return "ضلعا الزاوية القائمة، " + d(a) + " و" + d(b) + " سم";
    case "square":
      return "ضلع المربع " + d(a) + " سم";
    case "rect":
      return (
        "بعدا المستطيل، " +
        d(a) +
        " و" +
        d(b) +
        (q.prompt.includes("أمتار") ? " أمتار" : " سم")
      );
    case "shade":
      return d(a) + " أعمدة، " + rows + "، عدد الخلايا المظلّلة " + d(count);
    case "circle":
      return "نصف القطر " + d(a) + " سم";
    case "box":
      return "الأبعاد بالسنتيمتر، " + d(a) + " و" + d(b) + " و" + d(count);
    case "point":
      return "الأفقي س " + d(a) + "، الرأسي ص " + d(b);
    default:
      return "";
  }
}

// Keep physical coordinates separate from Arabic text flow. Logical start on
// an explicitly LTR canvas avoids native left/right swapping in RTL locales.
function drawing(data: NonNullable<Question["diagram"]>, width: number) {
  const [kind, a, b, count] = data;
  const parts: React.ReactNode[] = [];
  let w = width,
    h = width * 0.62;
  function line(x: number, y: number, u: number, v: number, accent = false) {
    const length = Math.hypot(u - x, v - y);
    parts.push(
      <View
        key={parts.length}
        style={{
          position: "absolute",
          start: (x + u - length) / 2 - 1,
          top: (y + v) / 2 - 1,
          width: length + 2,
          height: 2,
          backgroundColor: accent ? colors.sea : colors.ink,
          transform: [{ rotate: Math.atan2(v - y, u - x) + "rad" }],
        }}
      />,
    );
  }
  function dot(x: number, y: number) {
    parts.push(
      <View
        key={parts.length}
        style={{
          position: "absolute",
          start: x - 4,
          top: y - 4,
          width: 8,
          height: 8,
          borderRadius: 4,
          backgroundColor: colors.sea,
        }}
      />,
    );
  }
  function frame(x: number, y: number, u: number, v: number) {
    line(x, y, u, y);
    line(u, y, u, v);
    line(u, v, x, v);
    line(x, v, x, y);
  }
  const values = data.slice(1).map(Number);
  function circle(x: number, y: number, r: number) {
    parts.push(
      <View
        key={parts.length}
        style={{
          position: "absolute",
          start: x - r,
          top: y - r,
          width: 2 * r,
          height: 2 * r,
          borderRadius: r,
          borderWidth: 2,
          borderColor: colors.ink,
        }}
      />,
    );
  }
  function bar(
    x: number,
    y: number,
    span: number,
    height: number,
    solid: boolean,
  ) {
    parts.push(
      <View
        key={parts.length}
        style={{
          position: "absolute",
          start: x,
          top: y,
          width: span,
          height,
          borderWidth: 2,
          borderColor: colors.sea,
          backgroundColor: solid ? colors.sea : "white",
        }}
      />,
    );
  }
  if (kind === "stems" || kind === "attendance") {
    const rows =
      kind === "stems"
        ? [
            ["الساق", "الأوراق"],
            [d(a), values.slice(1, 4).map(d).join("، ")],
            [d(values[4]), values.slice(5).map(d).join("، ")],
          ]
        : [
            ["القاعة", "حضور", "غياب"],
            ["الأولى", d(a), d(b)],
            ["الثانية", d(count), d(values[3])],
          ];
    return (
      <View
        style={{ direction: "rtl", borderWidth: 1, borderColor: colors.ink }}
      >
        {rows.map((row, i) => (
          <View
            key={i}
            style={{
              flexDirection: "row",
              backgroundColor: i === 0 ? colors.mint : "white",
            }}
          >
            {row.map((cell, j) => (
              <View
                key={j}
                style={{
                  flex: kind === "stems" && j === 1 ? 2 : 1,
                  padding: 3,
                  borderWidth: 0.5,
                  borderColor: colors.ink,
                }}
              >
                <Line size={16} bold={!i}>
                  {cell}
                </Line>
              </View>
            ))}
          </View>
        ))}
      </View>
    );
  } else if (kind === "diameters" || kind === "sectors") {
    w = h = Math.min(width, 136);
    const r = w / 2;
    circle(r, r, r);
    if (kind === "diameters") {
      for (let i = 0; i < a; i++) {
        const dx = r * Math.cos((i * Math.PI) / a),
          dy = r * Math.sin((i * Math.PI) / a);
        line(r - dx, r - dy, r + dx, r + dy);
      }
    } else {
      for (const deg of [0, a, a + b])
        line(
          r,
          r,
          r + r * Math.sin((deg * Math.PI) / 180),
          r - r * Math.cos((deg * Math.PI) / 180),
          true,
        );
    }
    dot(r, r);
  } else if (kind === "rays") {
    w = h = Math.min(width, 132);
    for (let i = 0; i <= a + 1; i++) {
      const angle = (Math.PI * i) / (2 * (a + 1));
      line(0, h, w * Math.cos(angle), h - h * Math.sin(angle), i > 0 && i <= a);
    }
  } else if (kind === "pictogram") {
    const unit = w / (b + 1);
    h = unit * 1.25;
    for (let i = 0; i <= b; i++)
      bar(w - (i + 1) * unit, 0, unit * (i === b ? 0.4 : 0.8), h, true);
  } else if (kind === "centers" || kind === "water" || kind === "stock") {
    const series = kind === "stock" ? values.slice(1) : values;
    const space = w / series.length;
    const zero = kind === "stock" ? h / 2 : h;
    const scale = zero / Math.max(...series.map(Math.abs));
    line(0, zero, w, zero);
    line(w, 0, w, h);
    series.forEach((value, i) => {
      const x = w - (i + 0.5) * space,
        y = zero - value * scale;
      if (kind === "water") {
        if (i) line(x + space, zero - series[i - 1] * scale, x, y, true);
        dot(x, y);
      } else {
        const shift = kind === "centers" ? (i % 2 ? 1 : -1) * space * 0.09 : 0;
        bar(
          x - space * 0.31 + shift,
          Math.min(y, zero),
          space * 0.62,
          Math.abs(value) * scale,
          kind === "centers" ? i % 2 === 0 : value > 0,
        );
      }
    });
  } else if (kind === "corner") {
    const side = Math.sqrt(a),
      scale = Math.min(width, 128) / side;
    w = h = side * scale;
    frame(0, 0, w, h);
    line(w - b * scale, 0, w, count * scale, true);
    for (let i = 1; i <= 4; i++)
      line(w - (i * b * scale) / 5, 0, w, (count * i * scale) / 5, true);
  } else if (kind === "disks") {
    h = w / a;
    frame(0, 0, w, h);
    for (let i = 0; i < a; i++) circle((i + 0.5) * h, h / 2, h / 2);
  } else if (kind === "arch") {
    w = Math.min(width, 146);
    h = w / 2 + (b * w) / a;
    frame(0, w / 2, w, h);
    parts.push(
      <View
        key="arch"
        style={{
          position: "absolute",
          top: 0,
          start: 0,
          width: w,
          height: w / 2,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            width: w,
            height: w,
            borderRadius: w / 2,
            borderWidth: 2,
            borderColor: colors.sea,
          }}
        />
      </View>,
    );
  } else if (kind === "parallel") {
    const base = 0.41 * w;
    h = (base * b) / a;
    line(0, 0, w, 0);
    line(0, h, w, h);
    for (const x of [0.03 * w, 0.56 * w]) {
      line(x, h, x + base / 2, 0, true);
      line(x + base / 2, 0, x + base, h, true);
      line(x + base / 2, h - 4, x + base / 2, h + 4);
    }
  } else if (kind === "grid" || kind === "broken" || kind === "shade") {
    const cell = Math.min(width / a, 112 / b);
    w = a * cell;
    h = b * cell;
    for (let i = 0; i <= a; i++) line(i * cell, 0, i * cell, h);
    for (let j = 0; j <= b; j++)
      line(0, j * cell, j === 0 && kind === "broken" ? w - cell : w, j * cell);
    if (kind === "shade")
      for (let i = 0; i < count; i++) {
        const x = (a - 1 - (i % a)) * cell,
          y = Math.floor(i / a) * cell;
        parts.push(
          <View
            key={parts.length}
            style={{
              position: "absolute",
              start: x + 2,
              top: y + 2,
              width: cell - 4,
              height: cell - 4,
              backgroundColor: colors.mint,
            }}
          />,
        );
        line(x + 4, y + cell - 4, x + cell - 4, y + 4, true);
      }
  } else if (kind === "lines") {
    for (let i = 1; i <= a; i++)
      line((w * i) / (a + 1), 0, (w * i) / (a + 1), h);
    for (let j = 1; j <= b; j++)
      line(0, (h * j) / (b + 1), w, (h * j) / (b + 1));
  } else if (kind === "fan") {
    line(0, h, w, h);
    for (let i = 0; i <= a + 1; i++)
      line(w / 2, 0, (w * i) / (a + 1), h, i > 0 && i <= a);
  } else if (kind === "circle") {
    w = h = Math.min(106, width);
    parts.push(
      <View
        key="disk"
        style={{
          width: w,
          height: h,
          borderRadius: w / 2,
          borderWidth: 2,
          borderColor: colors.ink,
        }}
      />,
    );
    dot(w / 2, h / 2);
    line(w / 2, h / 2, w - 1, h / 2, true);
  } else if (kind === "point") {
    const cell = width / (a + 2);
    h = (b + 2) * cell;
    line(0, h, w, h);
    line(0, h, 0, 0);
    for (let i = 1; i <= a + 1; i++) line(cell * i, h - 3, cell * i, h + 3);
    for (let i = 1; i <= b + 1; i++) line(-3, h - cell * i, 3, h - cell * i);
    dot(cell * a, h - cell * b);
  } else if (kind === "box") {
    const scale = width / (a + b * 0.45),
      dx = b * 0.45 * scale;
    h = count * scale + dx;
    frame(0, dx, w - dx, h);
    line(0, dx, dx, 0);
    line(dx, 0, w, 0);
    line(w, 0, w - dx, dx);
    line(w, 0, w, h - dx);
    line(w, h - dx, w - dx, h);
  } else {
    const height = kind === "square" ? a : b;
    const scale = Math.min(width / a, 112 / height);
    w = a * scale;
    h = height * scale;
    if (kind === "right") {
      line(0, 0, 0, h);
      line(0, h, w, h);
      line(w, h, 0, 0);
      line(0, h - 10, 10, h - 10, true);
      line(10, h - 10, 10, h, true);
    } else frame(0, 0, w, h);
  }
  return (
    <View
      style={{
        direction: "ltr",
        width: w,
        height: h,
        alignSelf: "center",
        marginVertical: 6,
      }}
    >
      {parts}
    </View>
  );
}

export function Diagram({ q }: { q: Question }) {
  const { width } = useWindowDimensions();
  const caption = diagramText(q);
  if (!q.diagram || !caption) return null;
  return (
    <View
      pointerEvents="none"
      style={{
        backgroundColor: "white",
        padding: 10,
        borderRadius: 16,
        gap: 4,
      }}
    >
      <View
        aria-hidden
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ gap: 6 }}
      >
        {drawing(q.diagram, Math.min(176, Math.max(100, width - 112)))}
        <Line size={16} color={colors.ink}>
          {caption}
        </Line>
      </View>
      <Line size={15} color={colors.muted}>
        الرسم توضيحي. استخدم المعطيات دون القياس عليه.
      </Line>
    </View>
  );
}
