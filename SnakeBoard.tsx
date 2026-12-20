import React, { memo, useState } from "react";
import { View, Text, useWindowDimensions, type ViewStyle } from "react-native";
import { links, finish, side } from "./snakeEngine";
import { point, linkPoint, type Point } from "./snakePath";
import { digits } from "./reading";
import { colors } from "./ui";

const span = side + 0.32,
  pitch = 0.84,
  height = pitch * side + 0.62;
const taper = (row: number) => 0.88 + (0.12 * row) / side;
function project({ x, y }: Point): Point {
  return { x: span / 2 + (x - side / 2) * taper(y), y: 0.21 + pitch * y };
}
function box(
  u: number,
  { x, y }: Point,
  w: number,
  h: number,
  backgroundColor: string,
  r = 0.04,
): ViewStyle {
  return {
    position: "absolute",
    start: (x - w / 2) * u,
    top: (y - h / 2) * u,
    width: w * u,
    height: h * u,
    backgroundColor,
    borderRadius: r * u,
  };
}
const numbers = Array.from({ length: finish }, (_, i) => i + 1);
const routes = links
  .map(
    ({ from, to }) =>
      (to > from ? "سلّم" : "ثعبان") +
      " من " +
      digits(from) +
      " إلى " +
      digits(to),
  )
  .join("، ");

function bridge(u: number, from: number, to: number) {
  const parts: React.ReactNode[] = [];
  const path = (t: number) => project(linkPoint(from, to, t));
  function draw(style: ViewStyle) {
    parts.push(<View key={parts.length} style={style} />);
  }
  function beam(a: Point, b: Point, width: number, color: string) {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    draw({
      ...box(
        u,
        { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        Math.hypot(dx, dy) + width,
        width,
        color,
        width / 2,
      ),
      transform: [{ rotate: Math.atan2(dy, dx) + "rad" }],
    });
  }
  if (to > from) {
    for (const shift of [-0.084, 0.084]) {
      const a = path(0),
        b = path(1);
      a.x += shift;
      b.x += shift;
      beam(a, b, 0.08, "#73390D");
      beam(a, b, 0.046, colors.gold);
    }
    for (let i = 0; i < 7; i++) {
      const { x, y } = path((i + 0.5) / 7);
      draw({
        ...box(u, { x, y }, 0.24, 0.085, "#F7AA37"),
        borderColor: "#73390D",
        borderWidth: 0.018 * u,
      });
    }
  } else {
    for (const [width, color] of [
      [0.18, "#841930"],
      [0.11, "#FF6371"],
    ] as const) {
      for (let i = 0; i < 16; i++)
        beam(
          path(i / 16),
          path((i + 1) / 16),
          width * (1 - 0.65 * (i / 16) ** 3),
          color,
        );
    }
    for (let i = 1; i < 6; i++)
      draw(box(u, path(i / 6), 0.065, 0.065, colors.gold));
    const { x, y } = path(0);
    draw({
      ...box(u, { x, y }, 0.37, 0.32, "#ED3B56", 0.16),
      borderColor: "#841930",
      borderWidth: 0.03 * u,
    });
    for (const eye of [-0.084, 0.084]) {
      draw(box(u, { x: x + eye, y: y - 0.035 }, 0.117, 0.135, "white", 0.065));
      draw(box(u, { x: x + eye, y: y - 0.056 }, 0.073, 0.08, colors.ink));
    }
  }
  return <React.Fragment key={from}>{parts}</React.Fragment>;
}

const Surface = memo(function Surface({ u }: { u: number }) {
  const center = { x: span / 2, y: height / 2 };
  return (
    <>
      <View
        style={box(
          u,
          { ...center, y: center.y + 0.09 },
          span,
          height - 0.2,
          colors.ink,
          0.24,
        )}
      />
      <View
        style={box(
          u,
          { ...center, y: center.y + 0.02 },
          span,
          height - 0.25,
          "#236771",
          0.23,
        )}
      />
      <View
        style={box(
          u,
          { ...center, y: center.y - 0.095 },
          span,
          height - 0.23,
          colors.ink,
          0.22,
        )}
      />
      {[0.19, span - 0.19].map((x) => (
        <View
          key={x}
          style={box(u, { x, y: 0.34 }, 0.137, 0.137, colors.gold, 0.075)}
        />
      ))}
      {numbers.map((n) => {
        const p = point(n),
          c = project(p),
          w = taper(p.y);
        const fill =
          n === finish || n === 1
            ? colors.gold
            : (Math.floor(p.x) + Math.floor(p.y)) % 2
              ? "#A4E8D6"
              : "#F5FFF9";
        return (
          <View
            key={n}
            style={{
              ...box(u, c, w - 0.035, pitch - 0.04, fill, 0.1),
              borderBottomWidth: u * 0.058,
              borderBottomColor:
                n === finish || n === 1 ? "#CB872D" : "#6DB5B4",
            }}
          />
        );
      })}
      {links.map(({ from, to }) => bridge(u, from, to))}
      {numbers.map((n) => {
        const p = point(n),
          c = project(p);
        return (
          <Text
            key={"n" + n}
            allowFontScaling={false}
            style={{
              ...box(
                u,
                {
                  x:
                    c.x +
                    (links.some((l) => l.from === n && l.from > l.to)
                      ? -0.277
                      : 0.277) *
                      taper(p.y),
                  y: c.y + 0.18,
                },
                0.37,
                0.32,
                "transparent",
              ),
              textAlign: "center",
              fontSize: 0.25 * u,
              lineHeight: 0.32 * u,
              fontWeight: "800",
              includeFontPadding: false,
              color: colors.ink,
            }}
          >
            {digits(n)}
          </Text>
        );
      })}
    </>
  );
});

// Two sloped faces and a diamond cap on a raised plinth.
function Crystal({ u, at, glow }: { u: number; at: Point; glow: number }) {
  const { x, y } = project(at);
  const facet: ViewStyle = {
    position: "absolute",
    start: x * u,
    top: (y - 0.48) * u,
    width: 0.215 * u,
    height: 0.47 * u,
    borderBottomWidth: 0.47 * u,
    borderColor: "transparent",
  };
  return (
    <>
      {glow > 0 && (
        <View
          style={{
            ...box(u, { x, y: y - 0.09 }, 0.74, 0.65, "#FFE977", 0.34),
            opacity: 0.58 * glow,
          }}
        />
      )}
      <View
        style={box(u, { x, y: y + 0.025 }, 0.49, 0.195, colors.ink, 0.12)}
      />
      <View style={box(u, { x, y }, 0.47, 0.163, "#FFF9CD", 0.11)} />
      <View
        style={{
          ...facet,
          start: (x - 0.215) * u,
          borderStartWidth: 0.215 * u,
          borderBottomColor: "#4064F6",
        }}
      />
      <View
        style={{
          ...facet,
          borderEndWidth: 0.215 * u,
          borderBottomColor: "#221478",
        }}
      />
      <View
        style={{
          ...box(u, { x, y: y - 0.22 }, 0.108, 0.108, "white", 0.018),
          transform: [{ rotate: "45deg" }],
        }}
      />
    </>
  );
}
export function SnakeBoard({
  position,
  cursor,
  glow = 0,
}: {
  position: number;
  cursor?: Point;
  glow?: number;
}) {
  const { width, fontScale } = useWindowDimensions();
  const [measured, setMeasured] = useState(0);
  const u = (measured || Math.min(width - 36, 584)) / span;
  const description =
    "موضع القطعة " +
    digits(position) +
    " من " +
    digits(finish) +
    "، البداية أسفل اليمين، ويتبدّل الاتجاه في كل صف. " +
    routes;
  const expanded = fontScale > 1.15;
  return (
    <>
      <View
        accessible={!expanded}
        accessibilityRole="image"
        accessibilityLabel={description}
        onLayout={(event) => setMeasured(event.nativeEvent.layout.width)}
        style={{ width: "100%", aspectRatio: span / height, direction: "ltr" }}
      >
        <View
          style={{ width: "100%", height: "100%" }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Surface u={u} />
          <Crystal glow={glow} at={cursor ?? point(position)} u={u} />
        </View>
      </View>
      {expanded && (
        <Text
          style={{ fontSize: 16, color: colors.ink, writingDirection: "rtl" }}
        >
          {description}
        </Text>
      )}
    </>
  );
}
