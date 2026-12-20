import { GamePressable } from "../TapGuard";
import React, { memo, useMemo } from "react";
import { Image, Text, View } from "react-native";
import { render } from "./render";

type Piece = { id: number; variant: number };

export const Thumbnail = memo(function Thumbnail({
  id,
  variant,
  size = 78,
}: Piece & { size?: number }) {
  const uri = useMemo(
    () => render([{ id, variant }], -12, 112, 112, true),
    [id, variant],
  );
  return (
    <Image
      accessible={false}
      style={{ width: size, height: size, borderRadius: 12 }}
      source={{ uri }}
    />
  );
});

const views = [
  "الأمام",
  "الأمام من اليمين",
  "الجانب الأيمن",
  "الخلف من اليمين",
  "الخلف",
  "الخلف من اليسار",
  "الجانب الأيسر",
  "الأمام من اليسار",
];
export function Studio({
  pieces,
  angle,
  rotate,
}: {
  pieces: Piece[];
  angle: number;
  rotate: (degrees: number) => void;
}) {
  const key = pieces.map((p) => p.id + "-" + p.variant).join(",");
  const uri = useMemo(() => render(pieces, angle), [key, angle]);
  const label = views[Math.round(angle / 45) % 8];
  return (
    <View style={{ width: "100%", maxWidth: 380, alignSelf: "center" }}>
      <Image
        accessible
        accessibilityLabel={"مجسّم العرض من جهة " + label}
        style={{ width: "100%", aspectRatio: 336 / 400, borderRadius: 22 }}
        source={{ uri }}
      />
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: 6,
          direction: "ltr",
        }}
      >
        {[-45, 45].map((step) => (
          <React.Fragment key={step}>
            {step > 0 && (
              <Text
                accessibilityLiveRegion="polite"
                style={{
                  flex: 1,
                  textAlign: "center",
                  color: "#542c46",
                  fontWeight: "700",
                }}
              >
                {label}
              </Text>
            )}
            <GamePressable
              accessibilityRole="button"
              accessibilityLabel={
                "تدوير المجسّم " +
                (step > 0 ? "يمينًا" : "يسارًا") +
                " خمسًا وأربعين درجة"
              }
              onPress={() => rotate(step)}
              style={({ pressed }) => ({
                width: 58,
                minHeight: 48,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 18,
                backgroundColor: pressed ? "#915776" : "#542c46",
              })}
            >
              <Text style={{ color: "#fff", fontSize: 26 }}>
                {step > 0 ? "↻" : "↺"}
              </Text>
            </GamePressable>
          </React.Fragment>
        ))}
      </View>
    </View>
  );
}
