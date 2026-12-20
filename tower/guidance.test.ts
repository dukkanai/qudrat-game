import { candidate, startTower, towerQuestion, towerStep } from "./game";
import { firstRescue, placementAdvice } from "./guidance";
import { analyze } from "./physics";

function preview(...xs: number[]) {
  let game = startTower();
  for (const [turn, x] of xs.entries()) {
    game = towerStep(game, { choice: towerQuestion(game)!.answer });
    game = towerStep(game, { x });
    expect(game.x).toEqual(x);
    if (turn < xs.length - 1) game = towerStep(game, "place");
  }
  const stack = [...game.blocks, candidate(game)];
  return { ...placementAdvice(game, analyze(stack)), stack };
}

test("يميز التحذير القريب من السقوط ويتجنب توجيه اللاعب إلى جار ينهار", () => {
  expect(preview(0, 20, 50).message).toBe("ميل يمينًا عند القطعة ١");
  expect(preview(0, 20, 50, 70).message).toMatch(/ميل حرج/);
  expect(preview(0, 20, 50, 70, 100).tip).toContain("يسارًا");
  expect(preview(-50, -40, -80, -40).tip).not.toContain("يمينًا");
  expect(preview(-50, -40, -80, -30).message).toContain("ستسقط");
});

test("ينبه إلى انعدام المواضع في الدور التالي ثم يتوقف عن اقتراح حركة مستحيلة", () => {
  const xs = [10, 50, 40, 30, 0, 30, 20, 0, -30, -50];
  expect(preview(...xs).message).toBe("ستسقط القطعة التالية");
  const last = preview(...xs, -10);
  expect(last.message).toBe("لا موضع يمنع السقوط");
  expect(last.tip).toContain("ستسقط يسارًا عند القطعة ٢");
});

test("يحتسب الإنقاذ عندما يكون وزن القطعة الثقيلة هو ما أزال التحذير", () => {
  const rescue = preview(0, 0, 0, 0, 0, -40, -50, -20, -50, -10, -20);
  expect(rescue.message).toBe("الثقيلة تعيد الاتزان");
  expect(firstRescue(rescue.stack)).toBe(11);
  expect(firstRescue([...rescue.stack, { x: -20, mass: 3 }])).toBe(11);
  expect(firstRescue(rescue.stack.slice(0, 10))).toBe(0);
  expect(firstRescue(preview(...Array(15).fill(0)).stack)).toBe(0);
});
