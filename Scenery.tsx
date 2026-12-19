import React from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import type { Question } from "./engine";
import { speak } from "./reading";
import { colors } from "./ui";

// The session chooses only paint. The backdrop has no layout or input surface.
const scenes = [
  { sky: "#F1F8FF", trace: "#DBEAF8", sides: 0, tilt: "0deg" },
  { sky: "#F0FBF6", trace: "#D5EFE6", sides: 36, tilt: "45deg" },
  { sky: "#FFF8EE", trace: "#F4E6D6", sides: 12, tilt: "30deg" },
] as const;

const silent = {
  accessible: false,
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
  pointerEvents: "none",
} as const;

export function ThemeBackdrop({ session }: { session: number }) {
  const scene = scenes[session % scenes.length];
  return (
    <View
      {...silent}
      style={[
        StyleSheet.absoluteFill,
        { overflow: "hidden", backgroundColor: scene.sky },
      ]}
    >
      {[-1, 1, -1].map((side, i) => (
        <View
          key={i}
          style={{
            position: "absolute",
            top: 38 + i * 305,
            width: 230,
            height: 230,
            ...(side < 0 ? { left: -115 } : { right: -115 }),
            transform: [{ rotate: scene.tilt }],
          }}
        >
          {[230, 174, 118].map((size) => (
            <View
              key={size}
              style={{
                position: "absolute",
                top: (230 - size) / 2,
                left: (230 - size) / 2,
                width: size,
                height: size,
                borderRadius: scene.sides || size / 2,
                borderWidth: 9,
                borderColor: scene.trace,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

// Each # is a numeric token from the versioned prompt, including its percent sign.
// The cards only regroup givens. No calculation, scale or ordering by size.
const layouts: Readonly<Record<string, readonly [string, string][]>> = {
  "18-07": [
    ["الزوار", "# زائرًا"],
    ["الهدف", "# زائرًا"],
  ],
  "18-10": [
    ["السبيكة الأولى", "# غرام\nنحاس #"],
    ["السبيكة الثانية", "# غرام\nنحاس #"],
  ],
  "19-01": [
    ["ثمن الخوذة", "# ريالًا"],
    ["الخصم", "#"],
  ],
  "19-02": [
    ["الدخل قبل", "# ريالًا"],
    ["الدخل بعد", "# ريال"],
  ],
  "19-03": [
    ["التكلفة", "# ريالًا"],
    ["سعر البيع", "# ريالًا"],
  ],
  "19-04": [
    ["الرحلات قبل", "# رحلة"],
    ["الرحلات بعد", "# رحلة"],
  ],
  "19-05": [
    ["الزيادة", "#"],
    ["الثمن بعدها", "# ريالًا"],
  ],
  "19-06": [
    ["الشراء", "# ريالًا"],
    ["النقل", "# ريالًا"],
    ["البيع", "# ريالًا"],
  ],
  "19-08": [
    ["الكرسي", "# ريال\nخصم #"],
    ["المصباح", "# ريال\nخصم #"],
  ],
  "19-09": [
    ["الزيادة", "#"],
    ["الخصم بعدها", "#"],
    ["الثمن الأخير", "# ريالًا"],
  ],
  "20-05": [
    ["الخزان أولًا", "# مضخات\n# دقيقة"],
    ["الخزان نفسه", "# مضخات"],
  ],
  "20-07": [
    ["الطباعة الأولى", "# طابعات\n# ملصق\n# ساعات"],
    ["الطباعة الثانية", "# طابعات\n# ساعات"],
  ],
  "20-08": [
    ["الصنبور الأول", "# ساعات للملء"],
    ["الصنبور الثاني", "# ساعات للملء"],
  ],
};

function cards(q: Question) {
  const layout = layouts[q.id];
  if (!layout || q.visual || q.version !== 1) return [];
  const values = q.prompt.match(/[٠-٩]+(?:٫[٠-٩]+)?٪?/g) ?? [];
  // The prompt lists both prices before the respective discounts.
  const order = q.id === "19-08" ? [0, 2, 1, 3] : undefined;
  let index = 0;
  const items = layout.map(([label, pattern]) => ({
    label,
    value: pattern.replace(/#/g, () => {
      const i = index++;
      return values[order?.[i] ?? i];
    }),
  }));
  return index === values.length ? items : [];
}

export function illustrationText(q: Question): string {
  return cards(q)
    .map(({ label, value }) => speak(label + "، " + value.replace(/\n/g, "، ")))
    .join(". ");
}

export function Illustration({ q }: { q: Question }) {
  const { fontScale } = useWindowDimensions();
  const items = cards(q);
  if (!items.length) return null;
  const price = q.lesson === 19;
  // The adjacent spoken question already contains every datum in these cards.
  return (
    <View {...silent} style={styles.group}>
      {items.map(({ label, value }, i) => (
        <View
          key={label}
          style={[
            styles.tag,
            {
              flexBasis: (items.length === 3 ? 86 : 122) * fontScale,
              borderTopColor: i === 1 ? "#866021" : colors.sea,
              borderTopLeftRadius: price ? 23 : 12,
            },
          ]}
        >
          {price && <View style={styles.punch} />}
          <Text style={styles.caption}>{label}</Text>
          <Text style={styles.value}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    direction: "rtl",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  tag: {
    flexGrow: 1,
    flexShrink: 1,
    maxWidth: "100%",
    paddingVertical: 6,
    paddingHorizontal: 5,
    gap: 2,
    backgroundColor: "white",
    borderWidth: 1,
    borderTopWidth: 4,
    borderColor: "#B7C7D6",
    borderRadius: 12,
  },
  punch: {
    position: "absolute",
    top: 5,
    left: 7,
    borderRadius: 4,
    width: 7,
    height: 7,
    backgroundColor: "#C9D7E5",
  },
  caption: {
    writingDirection: "rtl",
    textAlign: "center",
    color: colors.muted,
    fontSize: 16,
    paddingHorizontal: 7,
  },
  value: {
    writingDirection: "rtl",
    textAlign: "center",
    color: colors.ink,
    fontWeight: "700",
    fontSize: 18,
  },
});
