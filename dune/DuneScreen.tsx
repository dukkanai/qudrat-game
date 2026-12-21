import React from "react";
import {
  AppState,
  BackHandler,
  Pressable,
  Text,
  View,
  StyleSheet,
  type NativeEventSubscription,
} from "react-native";
import type { ExpoWebGLRenderingContext } from "expo-gl";
import { digits } from "../reading";
import { Clock } from "./clock";
import { Controls } from "./Controls";
import { crest, finish } from "./ground";
import { initialDrive } from "./physics";
import { makeRenderer } from "./renderer";
import { createMotor } from "./sound";
import type { Drive, Pedals, Sand } from "./types";

type Props = {
  muted: boolean;
  toggle: () => void;
  exit: () => void;
  reduced: boolean;
};
type Mode =
  "loading" | "ready" | "running" | "paused" | "won" | "back" | "failed";
function Key({
  title,
  action,
  active = false,
}: {
  title: string;
  action: () => void;
  active?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={
        title.startsWith("رمل ") ? { selected: active } : undefined
      }
      onPress={action}
      style={({ pressed }) => [
        css.key,
        active && css.active,
        pressed && { opacity: 0.68 },
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.3}
        style={[css.text, active && { color: "#102733" }]}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function DuneScreen(props: Props) {
  const [track, reset] = React.useState({ sand: "soft" as Sand, id: 0 });
  return (
    <Run
      key={track.id}
      {...props}
      sand={track.sand}
      restart={(sand) => reset({ sand, id: track.id + 1 })}
    />
  );
}

function feedback(d: Drive) {
  if (!d.front.load && !d.rear.load) return "في الهواء";
  if (Math.max(d.front.sink, d.rear.sink) > 0.35)
    return "غرزت · اضغط مطوّلًا على «خفّف»";
  if (Math.max(d.front.slip, d.rear.slip) >= 0.5) return "انزلاق · خفّف البنزين";
  if (d.vx < -0.25) return "تراجع · اضغط الفرامل";
  return d.x < crest ? "حافظ على الزخم" : "راقب الهبوط";
}

class Run extends React.Component<
  Props & { sand: Sand; restart: (s: Sand) => void },
  { mode: Mode; hud: Drive }
> {
  clock = new Clock(initialDrive(this.props.sand));
  state: { mode: Mode; hud: Drive } = {
    mode: "loading",
    hud: this.clock.state,
  };
  scene?: ReturnType<typeof makeRenderer>;
  audio?: ReturnType<typeof createMotor>;
  pedals: Pedals = { gas: 0, brake: 0 };
  subs: NativeEventSubscription[] = [];
  frame?: number;
  timer?: ReturnType<typeof setTimeout>;
  live = true;
  driving = false;
  foreground =
    AppState.currentState !== "background" &&
    AppState.currentState !== "inactive";
  componentDidMount() {
    this.subs.push(
      BackHandler.addEventListener("hardwareBackPress", () => {
        this.props.exit();
        return true;
      }),
      AppState.addEventListener("change", (status) => {
        this.foreground = status === "active";
        if (!this.foreground) this.pause();
      }),
    );
    if (!this.scene) this.timer = setTimeout(this.fail, 10000);
  }
  componentDidUpdate() {
    if (this.props.muted) this.silence();
  }
  componentWillUnmount() {
    this.live = false;
    clearTimeout(this.timer);
    this.stop();
    this.subs.forEach((s) => s.remove());
    this.dispose();
  }
  silence() {
    this.audio?.stop();
    this.audio = undefined;
  }
  dispose() {
    try {
      this.scene?.dispose();
    } catch {
      /* native context already detached */
    }
    this.scene = undefined;
  }
  stop() {
    this.driving = false;
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.pedals = { gas: 0, brake: 0 };
    this.silence();
  }
  pause = () => {
    if (!this.driving) return;
    this.stop();
    this.setState({ mode: "paused", hud: this.clock.state });
  };
  fail = () => {
    if (!this.live) return;
    this.stop();
    this.dispose();
    this.setState({ mode: "failed" });
  };
  init = (gl: ExpoWebGLRenderingContext) => {
    if (!this.live) return;
    clearTimeout(this.timer);
    this.pause();
    this.dispose();
    try {
      this.scene = makeRenderer(gl, this.props.sand);
      this.scene.draw(this.clock.state, this.props.reduced);
      this.setState({
        mode: this.clock.state.tick
          ? this.state.mode === "running"
            ? "paused"
            : this.state.mode
          : "ready",
      });
    } catch {
      this.fail();
    }
  };
  pedal = (p: Pedals) => {
    if (!this.live || !this.foreground || !this.scene) return;
    this.pedals = p;
    if (this.state.mode === "ready" && !this.driving && p.gas > 0) {
      this.driving = true;
      this.setState({ mode: "running" });
      this.frame = requestAnimationFrame(this.loop);
    }
  };
  tick = (d: Drive) => {
    if (this.props.muted) return;
    this.audio ??= createMotor();
    this.audio.update(d);
  };
  loop = (now: number) => {
    if (!this.driving || !this.live) return;
    const pose = this.clock.frame(now, this.pedals, this.tick);
    if (!pose) {
      this.pause();
      return;
    }
    const hud = this.clock.state;
    const done = hud.x >= finish || hud.x <= -5;
    try {
      this.scene?.draw(done ? hud : pose, this.props.reduced);
    } catch {
      this.fail();
      return;
    }
    if (done) {
      this.stop();
      this.setState({ mode: hud.x >= finish ? "won" : "back", hud });
      return;
    }
    if (hud.tick - this.state.hud.tick >= 6) this.setState({ hud });
    this.frame = requestAnimationFrame(this.loop);
  };
  render() {
    const { sand, exit, toggle, muted, restart } = this.props;
    const { mode, hud: d } = this.state;
    const play = mode === "ready" || mode === "running";
    const reset = () => restart(sand);
    let Surface: typeof import("expo-gl").GLView | undefined;
    try {
      Surface = require("expo-gl").GLView;
    } catch {
      /* older native client */
    }
    const slip = digits(
      Math.round(Math.max(0, d.front.slip, d.rear.slip) * 100),
    );
    return (
      <View style={css.base}>
        <View style={css.row}>
          <Key title="الرئيسية" action={exit} />
          <Key
            title={muted ? "تشغيل المؤثرات" : "كتم المؤثرات"}
            action={toggle}
          />
          <Key title="إعادة" action={reset} />
        </View>
        <View style={css.row}>
          <Key
            title="رمل ناعم"
            active={sand === "soft"}
            action={() => sand !== "soft" && restart("soft")}
          />
          <Key
            title="رمل متماسك"
            active={sand === "firm"}
            action={() => sand !== "firm" && restart("firm")}
          />
          {mode === "running" && <Key title="توقّف" action={this.pause} />}
        </View>
        <View style={{ flex: 1 }}>
          {Surface && mode !== "failed" && (
            <Surface
              testID="dune-surface"
              style={StyleSheet.absoluteFill}
              msaaSamples={0}
              onContextCreate={this.init}
            />
          )}
          {play && (
            <View style={[css.row, css.strip]} pointerEvents="none">
              {[
                "المسافة " + digits(Math.max(0, Math.floor(d.x))) + " م",
                "السرعة " +
                  digits(Math.round(Math.hypot(d.vx, d.vy) * 3.6)) +
                  " كم/س",
                "انزلاق " + slip + "٪",
              ].map((v) => (
                <Text
                  key={v.split(" ")[0]}
                  style={css.text}
                  maxFontSizeMultiplier={1.25}
                >
                  {v}
                </Text>
              ))}
            </View>
          )}
          {!play && (
            <View style={css.panel}>
              <Text style={[css.text, { fontSize: 21 }]}>
                {mode === "failed"
                  ? "تعذّر رسم المشهد"
                  : mode === "paused"
                    ? "توقف مؤقت"
                    : mode === "won"
                      ? "عبرت الطعس!"
                      : mode === "back"
                        ? "رجعت خلف البداية"
                        : "نجهّز الطعس…"}
              </Text>
              {mode !== "loading" && (
                <View style={css.row}>
                  <Key
                    active
                    title={mode === "paused" ? "متابعة" : "حاول مجددًا"}
                    action={
                      mode === "paused"
                        ? () => {
                            this.clock = new Clock(d);
                            this.setState({ mode: "ready" });
                          }
                        : reset
                    }
                  />
                </View>
              )}
            </View>
          )}
        </View>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[css.text, { color: "#ffce82", paddingVertical: 6 }]}
          maxFontSizeMultiplier={1.4}
        >
          {!play
            ? "طلعة الطعس"
            : mode === "ready"
              ? "اضغط مطوّلًا على بنزين · الهدف " + digits(finish) + " م"
              : feedback(d)}
        </Text>
        <View style={{ minHeight: 88, justifyContent: "center" }}>
          {play ? (
            <Controls onChange={this.pedal} />
          ) : (
            <Text style={css.text}>البنزين للدفع · خفّف لاستعادة الجرّ</Text>
          )}
        </View>
      </View>
    );
  }
}
const css = StyleSheet.create({
  base: {
    flex: 1,
    backgroundColor: "#0A2232",
    direction: "rtl",
    paddingVertical: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-evenly",
    gap: 5,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  text: {
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
    writingDirection: "rtl",
    color: "#FFF7E9",
    flexShrink: 1,
  },
  key: {
    flexGrow: 1,
    flexShrink: 1,
    backgroundColor: "#1B4052",
    borderRadius: 13,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  active: { backgroundColor: "#FFBC54" },
  strip: { backgroundColor: "#082435ed", paddingVertical: 7 },
  panel: {
    alignSelf: "center",
    marginVertical: "auto",
    backgroundColor: "#082435ef",
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
});
