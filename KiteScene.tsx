import React, { memo, useEffect, useRef, useState } from "react";
import { Text, View, type ViewStyle } from "react-native";
import { kiteFrame, kiteY } from "./kitePhysics";
import { target } from "./kiteEngine";
import { digits } from "./reading";

type Props = {
  from: number;
  height: number;
  action: "release" | "tighten";
  wind: "up" | "down";
  moving: boolean;
  reduced: boolean;
  onDone: () => void;
};
type Point = { x: number; y: number };

const ink = "#163955";
const coral = "#DF403D";
const gold = "#FFBC35";

function box(
  start: number,
  top: number,
  width: number,
  height: number,
  backgroundColor = "transparent",
  borderRadius = 0,
): ViewStyle {
  return {
    position: "absolute",
    start,
    top,
    width,
    height,
    backgroundColor,
    borderRadius,
  };
}

function stroke(
  a: Point,
  b: Point,
  color: string,
  thickness: number,
): ViewStyle {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  // Overlap by one point so rounded coordinates cannot open gaps on a bend.
  const width = Math.hypot(dx, dy) + 1;
  return {
    ...box(
      (a.x + b.x - width) / 2,
      (a.y + b.y - thickness) / 2,
      width,
      thickness,
      color,
      thickness,
    ),
    transform: [{ rotate: Math.atan2(dy, dx) + "rad" }],
  };
}

function Cloud({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <View style={[box(x, y, 64, 28), { transform: [{ scale }] }]}>
      <View style={box(9, 7, 23, 21, "white", 12)} />
      <View style={box(24, 0, 29, 28, "white", 15)} />
      <View style={box(0, 15, 64, 13, "white", 7)} />
    </View>
  );
}

const Landscape = memo(function Landscape() {
  const y = kiteY(target);
  return (
    <>
      <View style={box(26, 12, 52, 52, "#FFF9D1", 26)} />
      <View style={box(32, 18, 40, 40, "#FFCF62", 20)} />
      <Cloud x={2} y={38} scale={0.84} />
      <Cloud x={193} y={8} scale={0.64} />
      <Cloud x={227} y={98} scale={1.2} />
      <View style={box(-500, 177, 1320, 100, "#A6D8BA")} />
      <View
        style={[
          box(-88, 149, 260, 150, "#A6D8BA", 76),
          { transform: [{ rotate: "12deg" }] },
        ]}
      />
      <View
        style={[
          box(184, 145, 250, 156, "#79C4A5", 80),
          { transform: [{ rotate: "-13deg" }] },
        ]}
      />
      <View style={box(-500, 197, 1320, 90, "#348673")} />
      <View
        style={[
          box(-104, 185, 334, 128, "#348673", 64),
          { transform: [{ rotate: "5deg" }] },
        ]}
      />
      <View style={box(263, y - 17, 3, 179 - y + 17, ink, 2)} />
      <View style={box(261, y - 20, 7, 7, gold, 4)} />
      <View
        style={[box(265, y - 12, 41, 24, ink, 4), { justifyContent: "center" }]}
      >
        <Text
          allowFontScaling={false}
          style={{
            color: "white",
            fontWeight: "900",
            fontSize: 16,
            textAlign: "center",
          }}
        >
          {digits(target)}
        </Text>
      </View>
      {Array.from({ length: 15 }, (_, i) => (
        <View key={i} style={box(86 + i * 12, y - 1, 6, 2, "#5491AA", 1)} />
      ))}
      <View style={box(35, 178, 6, 18, ink, 3)} />
      <View style={box(28, 168, 20, 20, ink, 10)} />
      <View style={box(31, 171, 14, 14, gold, 7)} />
      <View style={box(35, 175, 6, 6, ink, 3)} />
    </>
  );
});

const Sail = memo(function Sail() {
  return (
    <View
      style={[box(6, 6, 30, 30, ink, 2), { transform: [{ rotate: "45deg" }] }]}
    >
      <View style={box(1, 1, 14, 14, coral)} />
      <View style={box(15, 1, 14, 14, gold)} />
      <View style={box(1, 15, 14, 14, "#FFDE79")} />
      <View style={box(15, 15, 14, 14, "#B52347")} />
      <View style={stroke({ x: 1, y: 1 }, { x: 29, y: 29 }, ink, 1)} />
      <View style={stroke({ x: 1, y: 29 }, { x: 29, y: 1 }, ink, 1)} />
      <View style={box(12, 12, 6, 6, "white", 3)} />
    </View>
  );
});

function Flight({
  from,
  height,
  action,
  wind,
  moving,
  reduced,
  onDone,
}: Props) {
  const [progress, setProgress] = useState(0);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    if (!moving) return;
    if (reduced) {
      done.current();
      return;
    }
    let start: number | undefined;
    let frame: number;
    function tick(now: number) {
      start ??= now;
      const t = Math.min(1, (now - start) / 800);
      setProgress(t);
      if (t < 1) frame = requestAnimationFrame(tick);
      else done.current();
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [moving, reduced]);
  const t = moving && !reduced ? progress : 1;
  const { kite, angle, line } = kiteFrame(from, height, action, wind, t);
  const rad = (angle * Math.PI) / 180;
  const tip = {
    x: kite.x - 20 * Math.sin(rad),
    y: kite.y + 20 * Math.cos(rad),
  };
  const tail = Array.from({ length: 10 }, (_, i) => ({
    x: tip.x + i * 3.5,
    y:
      tip.y +
      Math.min(i * 1.7, 5) * Math.sin(i * 0.73 - t * 2 * Math.PI) +
      i * 0.55,
  }));
  tail[0] = tip;
  // Once the kite has dipped, horizontal airflow sustains its recovery.
  const recovery =
    action === "tighten" ? Math.min(1, Math.max(0, (t - 0.12) / 0.28)) : 0;
  const heading = wind === "up" ? -38 : 38 * (1 - recovery);
  const altitude = (kiteY(0) - kite.y) / 135;
  const breeze = "#19708A";
  return (
    <>
      <View
        style={[
          box(kite.x - 8 + altitude * 28, 205, 24, 4, ink, 3),
          { opacity: 0.29 - altitude * 0.17 },
        ]}
      />
      {moving && (
        <View
          style={[
            box(18 + 34 * t, 89, 51, 24),
            { opacity: Math.min(1, t * 10, (1 - t) * 10) },
            { transform: [{ rotate: heading + "deg" }] },
          ]}
        >
          <View style={box(4, 4, 26, 2, breeze, 1)} />
          <View style={box(0, 11, 48, 2, breeze, 1)} />
          <View style={box(13, 18, 17, 2, breeze, 1)} />
          <View style={stroke({ x: 39, y: 4 }, { x: 48, y: 12 }, breeze, 2)} />
          <View style={stroke({ x: 39, y: 20 }, { x: 48, y: 12 }, breeze, 2)} />
        </View>
      )}
      {line.slice(1).map((p, i) => (
        <View key={i} style={stroke(line[i], p, ink, 1.6)} />
      ))}
      {tail.slice(1).map((p, i) => (
        <View key={i} style={stroke(tail[i], p, coral, 2.4)} />
      ))}
      {[3, 7].map((i) => (
        <View
          key={i}
          style={[
            box(tail[i].x - 4, tail[i].y - 4, 8, 8, gold, 1),
            {
              transform: [{ rotate: "45deg" }],
              borderColor: coral,
              borderWidth: 1,
            },
          ]}
        />
      ))}
      <View
        style={[
          box(kite.x - 21, kite.y - 21, 42, 42),
          { transform: [{ rotate: angle + "deg" }] },
        ]}
      >
        <Sail />
      </View>
    </>
  );
}

export function KiteScene(props: Props) {
  const [width, setWidth] = useState(320);
  const scale = Math.min(1.12, width / 320);
  // Logical start in a local LTR space keeps the reel on the physical left in RTL.
  return (
    <View
      accessible={false}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{
        direction: "ltr",
        width: "100%",
        maxWidth: 358,
        alignSelf: "center",
        height: 220 * scale,
        overflow: "hidden",
        backgroundColor: "#C9ECFC",
        borderRadius: 20,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View style={{ width: 320, height: 220, transform: [{ scale }] }}>
        <Landscape />
        <Flight
          key={
            props.moving
              ? [props.from, props.height, props.wind, props.action].join("-")
              : "rest"
          }
          {...props}
        />
      </View>
    </View>
  );
}
