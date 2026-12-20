import React from "react";
import { Image, View } from "react-native";
import anchors from "./art/anchors.json";

const scenes = {
  main: require("./art/main.png"),
  mistakes: require("./art/mistakes.png"),
  skill: require("./art/skill.png"),
};

// A single pre-rendered perspective scene per mode. Its pin is projected by
// the same camera as the platforms in art/routes.py. The spoken progress
// already precedes this purely decorative image.
export function Route({
  mode,
  index,
}: {
  mode: keyof typeof scenes;
  index: number;
}) {
  const [x, y] = anchors[mode][index];
  return (
    <View
      testID={"route-" + mode}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: "100%",
        aspectRatio: 840 / 234,
        direction: "ltr",
        borderRadius: 12,
        overflow: "hidden",
      }}
    >
      <Image
        source={scenes[mode]}
        resizeMode="stretch"
        fadeDuration={0}
        style={{ width: "100%", height: "100%" }}
      />
      <View
        style={{
          position: "absolute",
          start: (x * 100 - 2.4 + "%") as `${number}%`,
          top: (y * 100 - 19 + "%") as `${number}%`,
          width: "4.8%",
          height: "22%",
          alignItems: "center",
          justifyContent: "flex-end",
        }}
      >
        <View
          style={{
            width: "96%",
            height: "26%",
            backgroundColor: "#102944",
            borderRadius: 20,
          }}
        />
        <View
          style={{
            position: "absolute",
            bottom: "13%",
            width: "62%",
            height: "57%",
            backgroundColor: "#FFB629",
            borderColor: "#122849",
            borderWidth: 1,
            borderRadius: 3,
          }}
        />
        <View
          style={{
            position: "absolute",
            top: 0,
            width: "85%",
            aspectRatio: 1,
            backgroundColor: "#D93936",
            borderColor: "#122849",
            borderWidth: 1.5,
            borderRadius: 30,
          }}
        >
          <View
            style={{
              marginStart: "15%",
              marginTop: "8%",
              width: "42%",
              aspectRatio: 1,
              borderRadius: 10,
              backgroundColor: "#FFF4DA",
            }}
          />
        </View>
      </View>
    </View>
  );
}
