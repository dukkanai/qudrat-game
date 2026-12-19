import React from "react";
import { View } from "react-native";
import { colors as c, Line } from "./ui";
import { digits as d, scoreMessage } from "./reading";
import { bestFor, block, stops, type State } from "./engine";

const stages = ["الإحماء", "التحدّي", "الحسم", "بوابة ١٠٠"];
// Include legacy best scores between rungs without rounding the saved record.
export function station(score: number) {
  return (
    stages[[1, 2, 3].findIndex((tier) => score < stops[tier * block])] ??
    stages[3]
  );
}
export function target(best: number) {
  const next = stops.find((n) => n > best);
  if (!next) return "بلغت بوابة ١٠٠. هل تفتحها من جديد؟";
  if (!best) return "سجّل أول رقم لك على سُلّم المئة";
  return "اكسر رقمك ببلوغ " + d(next) + (next <= 10 ? " نقاط" : " نقطة");
}

function Rungs({ score, best }: { score: number; best: number }) {
  return (
    <View
      style={{ flexDirection: "row", gap: 8, direction: "rtl" }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {[0, 1, 2].map((group) => (
        <View
          key={group}
          style={{
            flex: 1,
            flexDirection: "row",
            gap: 3,
            alignItems: "flex-end",
          }}
        >
          {stops
            .slice(group * block + 1, (group + 1) * block + 1)
            .map((n, i) => {
              const reached = score >= n;
              const record =
                best >= n && best < (stops[group * block + i + 2] ?? 101);
              return (
                <View
                  key={n}
                  style={{
                    flex: 1,
                    height: 12 + i * 2,
                    borderRadius: 4,
                    borderWidth: 1,
                    borderColor: reached ? c.sea : "#708598",
                    backgroundColor: reached ? c.sea : "#E4EDF5",
                    borderBottomWidth: record ? 5 : 1,
                    borderBottomColor: record ? "#975400" : undefined,
                  }}
                />
              );
            })}
        </View>
      ))}
    </View>
  );
}

export function Ladder({
  state,
  home = false,
}: {
  state: State;
  home?: boolean;
}) {
  const g = state.game;
  const score = home ? state.best : g!.score;
  const previous = home
    ? state.best
    : (g!.recordAtStart ?? bestFor(state, g!.mode));
  const ahead = score > previous;
  return (
    <View
      style={{
        backgroundColor: "#FFFFFF",
        borderRadius: 18,
        padding: 12,
        gap: 6,
        borderColor: "#CFDFEA",
        borderWidth: 1,
      }}
    >
      <Line
        size={17}
        bold
        color={c.sea}
        spoken={
          !home && score > 0 ? "إجابة صحيحة. " + scoreMessage(score) : undefined
        }
      >
        {home ? "سُلّم المئة" : scoreMessage(score)}
      </Line>
      <Rungs score={score} best={previous} />
      {home && (
        <Line size={16}>
          ابدأ بالإحماء. عند ٢٠ يبدأ التحدّي، وعند ٥٠ يبدأ الحسم. افتح بوابة ١٠٠.
        </Line>
      )}
      {!home && (
        <Line color={c.sea} bold size={16}>
          {station(score)}
        </Line>
      )}
      <Line size={15} color={c.muted}>
        {home
          ? "أفضل جولة عادية   " + d(score) + " من ١٠٠   ·   " + station(score)
          : ahead
            ? previous
              ? "تجاوزت رقمك السابق " + d(previous)
              : "تتقدّم على السُلّم"
            : (g!.mode === "mistakes"
                ? "أفضل تحدّي لأخطائي   "
                : "أفضل جولة عادية   ") +
              d(previous) +
              " من ١٠٠   ·   " +
              station(previous)}
      </Line>
      {home && <Line bold>{target(score)}</Line>}
    </View>
  );
}
