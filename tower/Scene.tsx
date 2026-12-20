import React, { memo, useLayoutEffect, useMemo, useRef } from "react";
import {
  Animated,
  AppState,
  Easing,
  Image,
  Platform,
  StyleSheet,
  View,
} from "react-native";
import { REACH } from "./game";
import { analyze, BLOCK_WIDTH, type Balance, type Block } from "./physics";
import {
  camera,
  depth,
  fallPose,
  plinth,
  raster,
  rise,
  skyline,
  type Camera,
} from "./projection";

type Props = {
  width: number;
  height: number;
  blocks: readonly Block[];
  ghost?: Block;
  balance?: Balance;
  compact?: boolean;
  reducedMotion?: boolean;
  onSettled?: () => void;
};

const Sky = memo(function Sky({
  width,
  height,
}: Pick<Props, "width" | "height">) {
  const uri = useMemo(() => skyline(width, height), [width, height]);
  return (
    <Image
      accessible={false}
      fadeDuration={0}
      source={{ uri }}
      style={{ width, height }}
    />
  );
});

const Piece = memo(function Piece({
  cam,
  row,
  x,
  mass,
  above,
  ghost,
}: Block & {
  cam: Camera;
  row: number;
  above?: number;
  ghost?: boolean;
}) {
  const { uri, style } = useMemo(
    () => raster(cam, row, x, mass, above, ghost),
    [cam, row, x, mass, above, ghost],
  );
  return (
    <Image
      accessible={false}
      fadeDuration={0}
      source={{ uri }}
      resizeMode="stretch"
      style={{ position: "absolute", ...style }}
    />
  );
});

function Plinth({ cam, above }: { cam: Camera; above?: number }) {
  const p = cam.project(0, -plinth);
  const radius = cam.project(82, -plinth).x - p.x;
  return (
    <>
      {[1, 0.83].map((scale) => (
        <View
          key={scale}
          style={{
            position: "absolute",
            start: p.x + radius * (0.12 - scale),
            top: p.y + radius * (0.09 - scale),
            width: radius * 2 * scale,
            height: radius * 2 * scale,
            transform: [{ scaleY: 0.25 }],
            borderRadius: radius,
            backgroundColor: "#06182a66",
          }}
        />
      ))}
      <Piece cam={cam} row={-1} x={0} mass={0} above={above} />
    </>
  );
}

// Mark the actual limiting contact, even if it is several rows below the preview.
function Warning({ balance, cam }: { balance: Balance; cam: Camera }) {
  const p = cam.project(balance.pivotX, balance.joint * rise, depth / 2);
  const falling = balance.status === "falling";
  return (
    <View
      testID="tower-pivot"
      style={{
        position: "absolute",
        start: p.x - 11,
        top: p.y - 11,
        width: 22,
        height: 22,
        backgroundColor: falling ? "#fc714d" : "#ffd46e",
        borderRadius: falling ? 11 : 5,
        borderColor: "#1d223d",
        borderWidth: 2,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          width: 3,
          height: 8,
          borderRadius: 2,
          backgroundColor: "#1d223d",
        }}
      />
      <View
        style={{
          width: 3,
          height: 3,
          marginTop: 2,
          borderRadius: 2,
          backgroundColor: "#1d223d",
        }}
      />
    </View>
  );
}

// No per-frame encoding. The native driver moves only the group above the
// critical contact, with the pivot translated to the rotation origin.
function useLanding(
  active: boolean,
  falling: boolean,
  reduced: boolean,
  onSettled?: () => void,
) {
  const progress = useRef(new Animated.Value(1)).current;
  const done = useRef(onSettled);
  useLayoutEffect(() => {
    done.current = onSettled;
  }, [onSettled]);
  useLayoutEffect(() => {
    progress.setValue(active && !reduced ? 0 : 1);
    if (!active) return;
    let pending = true;
    const duration = reduced ? (falling ? 400 : 180) : falling ? 1200 : 450;
    const animation = reduced
      ? null
      : Animated.timing(progress, {
          toValue: 1,
          duration,
          easing: Easing.linear,
          useNativeDriver: Platform.OS !== "web",
        });
    const finish = () => {
      if (!pending) return;
      pending = false;
      done.current?.();
    };
    // Also unlock the next question if the native animation is interrupted.
    const timer = setTimeout(finish, duration + (reduced ? 0 : 100));
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        animation?.stop();
        finish();
      }
    });
    animation?.start(({ finished }) => {
      if (finished) finish();
    });
    return () => {
      pending = false;
      clearTimeout(timer);
      subscription.remove();
      animation?.stop();
    };
  }, [active, falling, reduced, progress]);
  return progress;
}

export function TowerScene({
  width,
  height,
  blocks,
  ghost,
  balance,
  compact = false,
  reducedMotion = true,
  onSettled,
}: Props) {
  const state = balance ?? analyze(ghost ? [...blocks, ghost] : blocks);
  const landing = !ghost && !!onSettled;
  const falling = !ghost && state.status === "falling";
  const aiming = !!ghost;
  const cam = useMemo(
    () =>
      camera(
        width,
        height,
        landing || falling ? blocks.slice(0, -1) : blocks,
        aiming || landing || falling ? REACH : 0,
      ),
    [width, height, blocks, aiming, landing, falling],
  );
  const progress = useLanding(landing, falling, reducedMotion, onSettled);
  const pin = cam.project(state.pivotX, state.joint * rise, depth / 2);
  const dx = pin.x - width / 2;
  const dy = pin.y - height / 2;
  const impulse = Math.max(0, 1 - state.margin / (BLOCK_WIDTH / 2)) * 4.5;
  const pose = falling ? fallPose(cam, blocks, state) : null;
  const degrees = pose
    ? [0, 0, 0.1, 0.39, 1, 0.96].map((f) => f * pose.degrees)
    : [0, 0, impulse, -impulse * 0.45, 0];
  const frame = (from: number, to: number) =>
    progress.interpolate({
      inputRange: [0, 0.35, 1],
      outputRange: [from, to, to],
    });
  const rotate = progress.interpolate({
    inputRange: falling
      ? [0, 0.13, 0.35, 0.62, 0.95, 1]
      : [0, 0.27, 0.52, 0.76, 1],
    outputRange: degrees.map((d) => d * state.direction + "deg"),
  });
  const lift = Math.min(16, 0.05 * height);
  const drop = progress.interpolate({
    inputRange: falling ? [0, 0.13, 1] : [0, 0.27, 0.43, 0.6, 1],
    outputRange: falling ? [-lift, 0, 0] : [-lift, 0, -2, 0, 0],
  });
  const split = landing || falling ? state.joint : blocks.length;
  const arrow =
    ghost && cam.project(ghost.x, (blocks.length + 1) * rise, -depth / 2);
  const id = compact
    ? "tower-card"
    : "tower-" + (ghost ? "preview-" : "") + state.status;
  const piece = (index: number) => (
    <Piece
      key={index}
      cam={cam}
      row={index}
      {...blocks[index]}
      above={(blocks[index + 1] ?? ghost)?.x}
    />
  );
  return (
    <View
      testID="tower-scene"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width,
        height,
        overflow: "hidden",
        borderRadius: compact ? 14 : 22,
        direction: "ltr",
        backgroundColor: "#10213f",
      }}
    >
      <Sky width={width} height={height} />
      <Animated.View
        testID={id}
        style={[
          StyleSheet.absoluteFill,
          pose && {
            transform: [
              { translateX: frame(0, pose.shiftX) },
              { translateY: frame(0, pose.shiftY) },
              { scale: frame(1, pose.scale) },
            ],
          },
        ]}
      >
        <Plinth cam={cam} above={(blocks[0] ?? ghost)?.x} />
        {blocks.slice(0, split).map((_, i) => piece(i))}
        {split < blocks.length && (
          <Animated.View
            testID="tower-moving"
            style={[
              StyleSheet.absoluteFill,
              {
                transform: [
                  { translateX: dx },
                  { translateY: dy },
                  { rotate },
                  { translateX: -dx },
                  { translateY: -dy },
                ],
              },
            ]}
          >
            {blocks.slice(split, -1).map((_, i) => piece(split + i))}
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                { transform: [{ translateY: drop }] },
              ]}
            >
              {piece(blocks.length - 1)}
            </Animated.View>
          </Animated.View>
        )}
        {ghost && arrow && (
          <View
            style={[
              StyleSheet.absoluteFill,
              { transform: [{ translateY: -lift }] },
            ]}
          >
            <Piece cam={cam} row={blocks.length} {...ghost} ghost />
            <View
              style={{
                position: "absolute",
                start: arrow.x - 7,
                top: arrow.y - 23,
                width: 14,
                height: 14,
                borderColor: "#fff2bb",
                borderRightWidth: 4,
                borderBottomWidth: 4,
                transform: [{ rotate: "45deg" }],
              }}
            />
          </View>
        )}
        {!compact && state.status !== "stable" && (
          <Warning balance={state} cam={cam} />
        )}
      </Animated.View>
    </View>
  );
}
