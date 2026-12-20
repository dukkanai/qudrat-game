import React from "react";
import { Platform, View, Text } from "react-native";
import { type ChartData, Charts } from "./Charts";
import { Geometry } from "./Geometry";
import { Formula, MathOption } from "./Formula";
import { type Question } from "./engine";
import { colors as c, Line } from "./ui";
import { digits as d, letters } from "./reading";

export type Panel =
  | ChartData
  | { kind: "geo"; shape: string; alt: string; graphicOptions?: boolean }
  | {
      kind: "vertical" | "units" | "tree" | "venn" | "triangles" | "scatter";
      values?: number[] | string[] | number[][];
      alt: string;
    };

function Badge({ value }: { value: string }) {
  return (
    <View style={{ padding: 6, backgroundColor: c.mint, borderRadius: 8 }}>
      <Line bold>{value}</Line>
    </View>
  );
}
const row = {
  direction: "rtl",
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
} as const;
function Picture({ panel: p }: { panel: Panel }) {
  switch (p.kind) {
    case "geo":
      return (
        <>
          {!p.graphicOptions && <Geometry shape={p.shape} />}
          <Line>{p.alt}</Line>
        </>
      );
    case "vertical":
      return (
        <View style={{ alignSelf: "center", direction: "ltr" }}>
          {(p.values as string[]).map((v, i) => (
            <View
              key={i}
              style={{
                flexDirection: "row",
                borderTopWidth: i === 2 ? 2 : 0,
                borderColor: c.ink,
                alignItems: "center",
              }}
            >
              {[i === 1 ? "+" : " ", ...v].map((x, j) => (
                <Text
                  key={j}
                  style={{
                    width: 35,
                    textAlign: "center",
                    fontSize: 24,
                    color: c.ink,
                  }}
                >
                  {/[0-9]/.test(x) ? d(Number(x)) : x}
                </Text>
              ))}
            </View>
          ))}
        </View>
      );
    case "units":
      return (
        <View style={[row, { flexWrap: "wrap" }]}>
          <Badge value="٤٧ مترًا" />
          <Line>إلى</Line>
          <Badge value="٤٧٠٠ ؟" />
        </View>
      );
    case "venn":
      return (
        <View style={{ alignItems: "center" }}>
          <View style={[row, { width: 180, justifyContent: "space-around" }]}>
            <Line>الخط</Line>
            <Line>الخزف</Line>
          </View>
          <View
            style={{
              width: 186,
              height: 115,
              direction: "ltr",
              alignItems: "center",
              justifyContent: "space-evenly",
              flexDirection: "row",
            }}
          >
            {[0, 70].map((x) => (
              <View
                key={x}
                style={{
                  position: "absolute",
                  start: x,
                  width: 115,
                  height: 115,
                  borderWidth: 2,
                  borderRadius: 58,
                  borderColor: c.ink,
                }}
              />
            ))}
            {(p.values as number[])
              .slice()
              .reverse()
              .map((v) => (
                <Line key={v} bold>
                  {d(v)}
                </Line>
              ))}
          </View>
        </View>
      );
    case "tree": {
      const [top, r, l] = p.values as number[];
      return (
        <View style={{ alignItems: "center", gap: 4 }}>
          <Badge value={d(top)} />
          <Text style={{ fontSize: 24, color: c.sea }}>↙　↘</Text>
          <View style={row}>
            <Line>{"أضف " + d(r)}</Line>
            <Line>{"أضف " + d(l)}</Line>
          </View>
          <View style={row}>
            <Badge value="؟" />
            <Line>زائد</Line>
            <Badge value="؟" />
          </View>
          <Text style={{ fontSize: 24, color: c.sea }}>↘　↙</Text>
          <Line>المجموع</Line>
          <Badge value="؟" />
        </View>
      );
    }
    case "triangles":
      return (
        <View style={[row, { flexWrap: "wrap" }]}>
          {(p.values as number[][]).map(([top, r, l, mid]) => (
            <View key={top} style={{ alignItems: "center", width: 110 }}>
              <Line bold>{d(top)}</Line>
              <View
                style={{
                  height: 52,
                  width: 60,
                  alignItems: "center",
                  justifyContent: "flex-end",
                  borderBottomWidth: 2,
                  borderColor: c.ink,
                }}
              >
                {[-1, 1].map((side) => (
                  <View
                    key={side}
                    style={{
                      position: "absolute",
                      width: 2,
                      height: 60,
                      top: -4,
                      backgroundColor: c.ink,
                      transform: [
                        { translateX: side * 15 },
                        { rotate: side * -30 + "deg" },
                      ],
                    }}
                  />
                ))}
                <Line bold>{mid ? d(mid) : "؟"}</Line>
              </View>
              <View
                style={[row, { width: 90, justifyContent: "space-between" }]}
              >
                <Line>{d(r)}</Line>
                <Line>{d(l)}</Line>
              </View>
            </View>
          ))}
        </View>
      );
    case "scatter":
      return (
        <View style={{ alignItems: "center", gap: 5 }}>
          <Line>الوزن بالكيلوجرام</Line>
          <View
            style={{
              direction: "ltr",
              width: 180,
              height: 186,
              marginBottom: 26,
              borderStartWidth: 2,
              borderBottomWidth: 2,
              borderColor: c.ink,
            }}
          >
            {[2, 4, 6, 8, 9].map((y) => (
              <View
                key={y}
                style={{
                  position: "absolute",
                  bottom: y * 18,
                  width: 178,
                  borderBottomWidth: 1,
                  borderColor: "#9caeb8",
                }}
              />
            ))}
            {(p.values as number[][]).map(([x, y]) => (
              <React.Fragment key={x}>
                <View
                  style={{
                    position: "absolute",
                    start: x * 30 - 5,
                    bottom: y * 18 - 5,
                    width: 10,
                    height: 10,
                    borderRadius: 5,
                    backgroundColor: c.sea,
                  }}
                />
                <Text
                  style={{
                    position: "absolute",
                    start: 30 * x - 5,
                    bottom: -24,
                    color: c.ink,
                  }}
                >
                  {d(x)}
                </Text>
                <Text
                  style={{
                    position: "absolute",
                    start: -18,
                    bottom: 18 * y - 9,
                    color: c.ink,
                  }}
                >
                  {d(y)}
                </Text>
              </React.Fragment>
            ))}
          </View>
          <Line>المسافة بالكيلومتر</Line>
          <Line>{p.alt}</Line>
        </View>
      );
    default:
      return <Charts data={p as ChartData} />;
  }
}

// The header reads the complete stem and the pairs in order. Never announce the
// drawing again, and never let a diagram participate in answer activation.
export function Presentation({ q }: { q: Question }) {
  const f = q.format;
  if (!f || (!f.panel && !f.terms)) return null;
  const pair = f.code.endsWith("c"),
    sequence = f.code[0] === "s" && !pair;
  // A wide formula can be keyboard-focusable. Keep just its scroll region
  // available on web, while the question heading speaks the actual terms.
  const webTerms = Platform.OS === "web" && !!f.terms && !sequence;
  const visual = (node: React.ReactNode) =>
    webTerms ? <View aria-hidden>{node}</View> : node;
  return (
    <View
      aria-hidden={!webTerms}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ padding: 8, gap: 8, borderRadius: 16, backgroundColor: "white" }}
    >
      {f.panel && visual(<Picture panel={f.panel} />)}
      {f.terms?.some(
        (term) =>
          Array.isArray(term) &&
          term[0] === "<" &&
          term
            .slice(1)
            .some(
              (side) => Array.isArray(side) && ["−", "group"].includes(side[0]),
            ),
      ) &&
        visual(
          <Line size={16} color={c.muted}>
            اقرأ العمليات داخل الأقواس من اليمين.
          </Line>,
        )}
      {f.terms && (
        <View style={sequence ? [row, { flexWrap: "wrap" }] : { gap: 6 }}>
          {f.terms.map((v, i) => (
            <View
              key={i}
              style={{ borderRadius: 10, padding: 5, backgroundColor: c.paper }}
            >
              {pair &&
                visual(
                  <Line bold color={c.sea}>
                    {i === 0 ? "الكمية الأولى" : "الكمية الثانية"}
                  </Line>,
                )}
              {typeof v === "string" ? (
                visual(<Line>{v}</Line>)
              ) : sequence ? (
                <MathOption expr={v} />
              ) : (
                <Formula expr={v} inHeading={webTerms} />
              )}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
export function OptionContent(q: Question, i: number) {
  const panel = q.format?.panel,
    expr = q.format?.options?.[i];
  if (panel?.kind === "geo" && panel.graphicOptions)
    return (
      <View style={{ alignItems: "center", gap: 3 }}>
        <Line bold>{letters[i]}</Line>
        <Geometry shape={panel.shape} option={i} />
      </View>
    );
  if (expr !== undefined)
    return (
      <View style={[row, { gap: 12 }]}>
        <Line bold color={c.sea}>
          {letters[i]}
        </Line>
        <MathOption expr={expr} />
      </View>
    );
}
