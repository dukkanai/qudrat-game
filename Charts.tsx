import React from "react";
import { Text, View, useWindowDimensions } from "react-native";
import { digits } from "./reading";
import { colors } from "./ui";

type Category = { labels: string[] };
export type ChartData = { alt: string; pair?: string[] } & (
  | { kind: "table" | "marks"; rows: string[][] }
  | (Category & {
      kind: "bars" | "triple" | "lines";
      values: number[][];
      step?: boolean;
    })
  | (Category & {
      kind: "horizontal" | "qualitative" | "hist" | "curve" | "ring" | "pie";
      values: number[];
    })
);

function Label({ s, strong = false }: { s: string; strong?: boolean }) {
  return (
    <Text
      style={{
        color: colors.ink,
        fontWeight: strong ? "700" : "500",
        textAlign: "center",
        fontSize: 16,
        writingDirection: "rtl",
      }}
    >
      {s}
    </Text>
  );
}
function Grid({ rows }: { rows: string[][] }) {
  const { width, fontScale } = useWindowDimensions();
  const compact = (width - 100) / fontScale < rows[0].length * 51;
  if (compact) {
    return (
      <View style={{ gap: 6 }}>
        {rows.slice(1).map((cells, i) => (
          <View
            key={i}
            style={{
              padding: 5,
              backgroundColor: colors.paper,
              borderRadius: 6,
            }}
          >
            {cells.map((s, j) => (
              <Label key={j} strong={j === 0} s={rows[0][j] + "، " + s} />
            ))}
          </View>
        ))}
      </View>
    );
  }
  return (
    <View
      style={{
        borderRadius: 8,
        overflow: "hidden",
        backgroundColor: "#A8B6C7",
        gap: 1,
        padding: 1,
      }}
    >
      {rows.map((cells, i) => (
        <View
          key={i}
          style={{ flexDirection: "row", direction: "rtl", gap: 1 }}
        >
          {cells.map((s, j) => (
            <View
              key={j}
              style={{
                flex: 1,
                paddingVertical: 6,
                justifyContent: "center",
                backgroundColor:
                  i === 0 ? colors.mint : j === 0 ? colors.paper : "white",
              }}
            >
              <Label s={s} strong={i === 0 || j === 0} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const fills = [colors.sea, "white", colors.gold];
function barStyle(i: number) {
  return {
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: fills[i],
    borderTopLeftRadius: i === 2 ? 9 : 0,
    borderTopRightRadius: i === 2 ? 9 : 0,
  };
}
function columns(
  labels: string[],
  groups: number[][],
  hist: boolean,
  qualitative: boolean,
  wide: boolean,
  fontScale: number,
) {
  const max = Math.max(...groups.flat());
  return (
    <View
      style={{
        flexDirection: "row",
        direction: "rtl",
        gap: hist ? 0 : 8,
        flexWrap: wide && !hist ? "wrap" : "nowrap",
      }}
    >
      {groups.map((group, i) => (
        <View
          key={i}
          style={{ flexGrow: 1, flexBasis: wide && !hist ? "100%" : 0 }}
        >
          <View
            style={{
              flexDirection: "row",
              direction: "rtl",
              alignItems: "flex-end",
              minHeight: 100 + (qualitative ? 0 : Math.ceil(26 * fontScale)),
              justifyContent: "center",
              gap: hist ? 0 : 3,
              borderBottomWidth: 2,
              borderBottomColor: colors.ink,
            }}
          >
            {group.map((value, j) => (
              <View key={j} style={{ flex: 1, alignItems: "center" }}>
                {!qualitative && <Label s={digits(value)} strong />}
                <View
                  style={{
                    width: hist ? "100%" : "90%",
                    maxWidth: hist ? undefined : 44,
                    height: (value * 98) / max,
                    ...barStyle(j),
                  }}
                />
              </View>
            ))}
          </View>
          <Label strong s={labels[i]} />
        </View>
      ))}
    </View>
  );
}
function horizontal(labels: string[], values: number[]) {
  const max = Math.max(...values);
  return (
    <View style={{ gap: 8 }}>
      {labels.map((s, i) => (
        <View key={i} style={{ direction: "rtl", gap: 4 }}>
          <Label s={s + "، " + digits(values[i])} strong />
          <View style={{ backgroundColor: colors.paper, borderRadius: 3 }}>
            <View
              style={{
                width: `${(values[i] * 100) / max}%`,
                height: 16,
                backgroundColor: colors.sea,
                borderRadius: 3,
              }}
            />
          </View>
        </View>
      ))}
    </View>
  );
}
function plot(w: number, labels: string[], series: number[][], step = false) {
  const h = 116,
    pad = 10;
  const max = Math.max(...series.flat());
  const coords = series.map((values) =>
    values.map((v, i) => ({
      x: w - pad - (i * (w - 2 * pad)) / (values.length - 1),
      y: h - (v * (h - pad)) / max,
    })),
  );
  // Interpolate the first trace through recorded values without overshoot.
  const paths = coords.map((points, index) =>
    step
      ? points.flatMap((p, j) =>
          j && points[j - 1].y !== p.y
            ? [{ x: p.x, y: points[j - 1].y }, p]
            : [p],
        )
      : index
        ? points
        : points.flatMap((p, j) => {
            if (!j) return [p];
            const a = points[j - 1];
            return Array.from({ length: 8 }, (_, k) => {
              const t = (k + 1) / 8;
              return {
                x: a.x + (p.x - a.x) * t,
                y: a.y + (p.y - a.y) * t * t * (3 - 2 * t),
              };
            });
          }),
  );
  const rows = [
    ["الوقت", ...labels],
    ...series.map((values, i) => [
      series.length === 1 ? "لتر" : i === 0 ? "الأول" : "الثاني",
      ...values.map(digits),
    ]),
  ];
  return (
    <>
      <Label
        s={
          series.length === 1
            ? "الوقت بالساعات من اليمين، والحجم باللتر إلى أعلى"
            : "الوقت من اليمين والقيم إلى أعلى. الدائرة للسلسلة الأولى والمربع للثانية."
        }
      />
      <View
        style={{
          alignSelf: "center",
          width: w,
          height: h + 8,
          direction: "ltr",
          borderRightWidth: 1,
          borderBottomWidth: 1,
          borderColor: colors.ink,
        }}
      >
        {coords[0].map(({ x }, i) => (
          <View
            key={i}
            style={{
              position: "absolute",
              start: x,
              top: 0,
              height: h,
              width: 1,
              backgroundColor: "#B7C7DA",
            }}
          />
        ))}
        {paths.map((points, i) =>
          points.slice(1).map((p, j) => {
            const from = points[j],
              dx = from.x - p.x,
              dy = from.y - p.y,
              length = Math.hypot(dx, dy);
            return (
              <View
                key={i + "-" + j}
                style={{
                  position: "absolute",
                  start: (from.x + p.x - length) / 2,
                  top: (from.y + p.y) / 2 - 1,
                  width: length,
                  height: 3,
                  transform: [{ rotate: Math.atan2(dy, dx) + "rad" }],
                  backgroundColor: i === 0 ? colors.sea : colors.wrong,
                }}
              />
            );
          }),
        )}
        {coords.map((points, i) =>
          points.map(({ x, y }, j) => {
            const size = i === 0 ? 14 : 8;
            return (
              <View
                key={i + "." + j}
                style={{
                  position: "absolute",
                  start: x - size / 2,
                  top: y - size / 2,
                  width: size,
                  height: size,
                  borderRadius: i === 0 ? 7 : 0,
                  borderWidth: 2,
                  borderColor: i === 0 ? colors.sea : colors.wrong,
                  backgroundColor: i === 0 ? "white" : colors.wrong,
                }}
              />
            );
          }),
        )}
      </View>
      <Grid rows={rows} />
    </>
  );
}

// Intersect two half-discs for each clockwise arc. Split sectors over a half-turn.
function sectors(w: number, labels: string[], values: number[], ring: boolean) {
  const r = w / 2,
    ink = [colors.sea, colors.gold, "#557BC3", colors.mint, "#B45245"];
  let start = 0;
  const arcs: React.ReactNode[] = [];
  const tags = values.map((value, i) => {
    const sweep = value * 3.6,
      mid = ((start + sweep / 2) * Math.PI) / 180;
    for (let done = 0; done < sweep; done += 180) {
      const angle = Math.min(180, sweep - done);
      arcs.push(
        <View
          key={i + "-" + done}
          style={{
            position: "absolute",
            width: w,
            height: w,
            transform: [{ rotate: start + done + "deg" }],
          }}
        >
          <View style={{ width: r, height: w, start: r, overflow: "hidden" }}>
            <View
              style={{
                width: w,
                height: w,
                start: -r,
                transform: [{ rotate: angle - 180 + "deg" }],
              }}
            >
              <View
                style={{
                  width: r,
                  height: w,
                  start: r,
                  backgroundColor: ink[i],
                }}
              />
            </View>
          </View>
        </View>,
      );
    }
    start += sweep;
    const distance = r * (ring ? 0.72 : 0.69);
    return (
      <View
        key={i}
        style={{
          position: "absolute",
          start: r + distance * Math.sin(mid) - 11,
          top: r - distance * Math.cos(mid) - 11,
          width: 22,
          height: 22,
          borderRadius: 11,
          backgroundColor: "white",
          borderWidth: 1,
          borderColor: colors.ink,
          justifyContent: "center",
        }}
      >
        <Text
          allowFontScaling={false}
          style={{
            fontWeight: "bold",
            fontSize: 15,
            color: colors.ink,
            textAlign: "center",
          }}
        >
          {digits(i + 1)}
        </Text>
      </View>
    );
  });
  return (
    <>
      <View
        style={{
          direction: "ltr",
          alignSelf: "center",
          width: w,
          height: w,
          borderRadius: r,
          overflow: "hidden",
        }}
      >
        {arcs}
        {ring && (
          <View
            style={{
              position: "absolute",
              start: r / 2,
              top: r / 2,
              width: r,
              height: r,
              borderRadius: r / 2,
              backgroundColor: "white",
            }}
          />
        )}
        {tags}
      </View>
      <View
        style={{
          direction: "rtl",
          flexDirection: "row",
          gap: 8,
          justifyContent: "center",
          flexWrap: "wrap",
        }}
      >
        {labels.map((s, i) => (
          <Label
            key={i}
            s={digits(i + 1) + " · " + s + " " + digits(values[i]) + "٪"}
          />
        ))}
      </View>
    </>
  );
}

export function Charts({ data }: { data: ChartData }) {
  const { width, fontScale } = useWindowDimensions();
  const w = Math.min(276, Math.max(108, width - 132));
  let content: React.ReactNode;
  switch (data.kind) {
    case "table":
    case "marks":
      content = (
        <>
          {data.kind === "marks" && (
            <Label s="علامة الصح تعني تحقق الشرط، والشرطة تعني غيابه." />
          )}
          <Grid rows={data.rows} />
        </>
      );
      break;
    case "bars":
    case "triple":
      content = (
        <>
          <Label
            s={
              data.kind === "bars"
                ? "من اليمين، المصمت لليوم الأول والمجوّف للثاني."
                : "من اليمين، المصمت للفريق الأول والمجوّف للثاني والمستدير للثالث."
            }
          />
          {columns(
            data.labels,
            data.values,
            false,
            false,
            w / fontScale < 95 * data.labels.length,
            fontScale,
          )}
        </>
      );
      break;
    case "hist":
    case "qualitative":
      content = (
        <>
          <Label
            s={
              data.kind === "hist"
                ? "الوزن بالكيلوجرامات وعدد الطرود"
                : "أطوال الأعمدة على مقياس مشترك"
            }
          />
          {columns(
            data.labels,
            data.values.map((v) => [v]),
            data.kind === "hist",
            data.kind === "qualitative",
            false,
            fontScale,
          )}
        </>
      );
      break;
    case "horizontal":
      content = horizontal(data.labels, data.values);
      break;
    case "lines":
      content = plot(w, data.labels, data.values, data.step);
      break;
    case "curve":
      content = plot(w, data.labels, [data.values]);
      break;
    case "ring":
    case "pie":
      content = sectors(
        Math.min(w, 160),
        data.labels,
        data.values,
        data.kind === "ring",
      );
      break;
  }
  return (
    <View style={{ direction: "rtl", gap: 8, paddingVertical: 8 }}>
      {content}
    </View>
  );
}
