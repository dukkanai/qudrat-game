import React, { useContext, useEffect, useRef } from "react";
import {
  BackHandler,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { GamePressable } from "../TapGuard";
import { Heading } from "../Round";
import type { State } from "../engine";
import { digits as d } from "../reading";
import { Button, colors as c, Line, ReducedMotion, styles as s } from "../ui";
import { Challenge } from "./Challenge";
import { Placement } from "./Placement";
import { firstRescue, jointName } from "./guidance";
import { TowerScene } from "./Scene";
import {
  candidate,
  hasLanding,
  height,
  towerQuestion,
  TURNS,
  type Tower,
} from "./game";
import { analyze, type Balance } from "./physics";
import { useTower } from "./useTower";

const sample = [
  { x: 0, mass: 1 },
  { x: 16, mass: 2 },
  { x: 4, mass: 3 },
  { x: -18, mass: 1 },
];

export function TowerCard({
  open,
  buttonRef,
}: {
  open: () => void;
  buttonRef?: React.Ref<View>;
}) {
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < 280;
  return (
    <GamePressable
      ref={buttonRef}
      accessibilityRole="button"
      accessibilityLabel="برج التوازن"
      accessibilityLanguage="ar-SA"
      accessibilityHint="أجب ثم ضع قطعتك في مكان متّزن"
      onPress={open}
      style={({ pressed }) => [
        t.card,
        {
          flexDirection: narrow ? "column" : "row",
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={{ gap: 6, padding: 16, flexShrink: 1, flexGrow: 1 }}>
        <Line bold color={c.mint} size={22}>
          برج التوازن
        </Line>
        <Line size={16} color="white">
          أجب، ثم وازن قطعتك وارفع البرج.
        </Line>
      </View>
      <TowerScene
        width={Math.min(160, Math.round(width * 0.38))}
        height={116}
        blocks={sample}
        compact
        reducedMotion
      />
    </GamePressable>
  );
}

function Result({
  game,
  balance,
  busy,
  replay,
}: {
  game: Tower;
  balance: Balance;
  busy: boolean;
  replay: () => void;
}) {
  const lost = game.phase === "collapsed";
  const noLanding =
    lost && !hasLanding(game.blocks.slice(0, -1), candidate(game).mass);
  const title = lost ? "اختلّ التوازن" : "اكتملت الجولة";
  const rescue = firstRescue(game.blocks);
  return (
    <>
      <Heading text={title} label={title} color={lost ? c.wrong : c.sea} />
      {lost && (
        <Line>
          {"وصل مركز الثقل إلى حافة التلامس فوق " +
            jointName(balance) +
            " أو تجاوزها. " +
            (noLanding
              ? "لم يكن لهذه القطعة موضع يمنع السقوط. خفّف الميل في الأدوار السابقة."
              : "جرّب تحريك القطعة إلى " +
                (balance.direction > 0 ? "اليسار." : "اليمين."))}
        </Line>
      )}
      <Line bold>
        {height(game) === TURNS
          ? "بنيت البرج كاملًا!"
          : (lost ? "ارتفاعك قبل السقوط " : "ارتفاعك النهائي ") +
            d(height(game))}
      </Line>
      {rescue > 0 && (
        <Line color={c.sea} bold>
          {"أعادت القطعة الثقيلة رقم " + d(rescue) + " الاتزان إلى برجك."}
        </Line>
      )}
      <Button primary label="العب من جديد" press={replay} disabled={busy} />
    </>
  );
}

type Props = {
  solo: State;
  feedback: (hit: boolean, done: boolean) => void;
  mute: React.ReactNode;
  exit: () => void;
};

export function TowerScreen({ solo, feedback, mute, exit }: Props) {
  const { game, busy, error, send, moving, settled, retry } = useTower(
    solo,
    feedback,
  );
  const { width, height: screenHeight } = useWindowDimensions();
  const reduced = useContext(ReducedMotion);
  const scroll = useRef<ScrollView>(null);
  useEffect(() => {
    const handler = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!busy || error) exit();
      return true;
    });
    return () => handler.remove();
  }, [busy, error, exit]);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [game?.phase, game?.turn, error]);

  const question = game && towerQuestion(game);
  const ghost = game?.phase === "placing" ? candidate(game) : undefined;
  const compact = !!question && !ghost && !moving;
  const sceneWidth = Math.min(620, width) - 36;
  // Leave room for both arrows and the complete landing button on short screens.
  const controlsHeight = 418;
  const sceneHeight = compact
    ? 140
    : Math.round(
        Math.max(
          148,
          Math.min(
            340,
            screenHeight * 0.37,
            sceneWidth * 0.92,
            screenHeight - controlsHeight,
          ),
        ),
      );
  const balance =
    game && analyze(ghost ? [...game.blocks, ghost] : game.blocks);
  return (
    <ScrollView
      ref={scroll}
      style={{ flex: 1 }}
      contentContainerStyle={[s.body, { gap: 10, paddingVertical: 10 }]}
    >
      <View
        style={[s.row, { justifyContent: "space-between", flexWrap: "wrap" }]}
      >
        <Line title size={24}>
          برج التوازن
        </Line>
        <GamePressable
          accessibilityRole="button"
          accessibilityLabel="الألعاب"
          accessibilityLanguage="ar-SA"
          onPress={exit}
          disabled={busy && !error}
          style={({ pressed }) => [t.back, { opacity: pressed ? 0.65 : 1 }]}
        >
          <Line size={16} color={c.sea} bold>
            الألعاب
          </Line>
        </GamePressable>
      </View>
      {error ? (
        <>
          <Heading text={error} label={error} color={c.wrong} />
          {!busy && <Button primary label="إعادة المحاولة" press={retry} />}
        </>
      ) : !game || !balance ? (
        <Line>جارٍ تجهيز البرج</Line>
      ) : (
        <>
          <View style={t.card}>
            <View style={[s.row, t.score]}>
              <Line color="white" bold size={17}>
                {"الارتفاع " + d(height(game))}
              </Line>
              <Line color={c.gold} bold size={17}>
                {"أفضل ارتفاع " + d(game.best)}
              </Line>
            </View>
            <TowerScene
              blocks={game.blocks}
              ghost={ghost}
              balance={balance}
              width={sceneWidth}
              height={sceneHeight}
              compact={compact}
              reducedMotion={reduced}
              onSettled={moving ? settled : undefined}
            />
          </View>
          {moving ? (
            <Line bold>
              {game.phase === "collapsed" ? "يميل البرج…" : "تستقرّ القطعة…"}
            </Line>
          ) : !question ? (
            <Result
              game={game}
              balance={balance}
              busy={busy}
              replay={() => send("replay")}
            />
          ) : (
            <>
              {game.phase === "question" && game.turn === 0 && (
                <Line size={16} color={c.muted}>
                  أجب لتكسب قطعة، ثم حرّكها فوق القاعدة قبل وضعها.
                </Line>
              )}
              <Challenge
                key={question.id}
                controls={(reviewing) => (
                  <Placement
                    game={game}
                    balance={balance}
                    busy={busy}
                    send={send}
                    focus={!reviewing}
                  />
                )}
                scrollTo={(y) =>
                  scroll.current?.scrollTo({ y, animated: false })
                }
                game={game}
                q={question}
                busy={busy}
                send={send}
              />
            </>
          )}
        </>
      )}
      {mute}
    </ScrollView>
  );
}

const t = StyleSheet.create({
  card: {
    direction: "rtl",
    backgroundColor: "#0C243B",
    borderRadius: 22,
    overflow: "hidden",
    alignItems: "center",
  },
  back: {
    borderRadius: 16,
    paddingHorizontal: 16,
    minHeight: 44,
    backgroundColor: "white",
    justifyContent: "center",
  },
  score: {
    width: "100%",
    paddingHorizontal: 18,
    paddingVertical: 9,
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
});
