import { digits as d } from "../reading";
import {
  candidate,
  hasLanding,
  level,
  limits,
  STEP,
  TURNS,
  type Tower,
} from "./game";
import { analyze, type Balance, type Block } from "./physics";

export function jointName(balance: Balance) {
  return balance.joint === 0 ? "القاعدة" : "القطعة " + d(balance.joint);
}

// Only award the rescue if the extra mass made a difference at this position.
function rescues(blocks: Block[], piece: Block) {
  return (
    piece.mass === 3 &&
    analyze(blocks).status === "warning" &&
    analyze([...blocks, piece]).status === "stable" &&
    analyze([...blocks, { ...piece, mass: 2 }]).status !== "stable"
  );
}

export function firstRescue(blocks: Block[]) {
  return blocks.findIndex((piece, i) => rescues(blocks.slice(0, i), piece)) + 1;
}

export function placementAdvice(game: Tower, balance: Balance) {
  const { blocks, turn } = game;
  const piece = candidate(game);
  const where = balance.direction > 0 ? "يمينًا" : "يسارًا";
  const correction = balance.direction > 0 ? "يسارًا" : "يمينًا";
  const at = where + " عند " + jointName(balance);
  if (balance.status === "falling") {
    if (!hasLanding(blocks, piece.mass))
      return {
        message: "لا موضع يمنع السقوط",
        tip: "ستسقط " + at + ". تراكم الميل في القطع السابقة.",
      };
    return {
      message: "ستسقط " + at,
      tip: "حرّك القطعة " + correction + " قبل وضعها لتتجنّب السقوط.",
    };
  }
  const stack = [...blocks, piece];
  if (turn + 1 < TURNS && !hasLanding(stack, level(turn + 1)))
    return {
      message: "ستسقط القطعة التالية",
      tip: "تثبت هذه القطعة هنا، لكن لن تجد موضعًا للقطعة التالية. جرّب موضعًا آخر الآن.",
    };
  if (balance.status === "warning") {
    const { min, max } = limits(game);
    const x = piece.x - balance.direction * STEP;
    const improves =
      x >= min &&
      x <= max &&
      analyze([...blocks, { ...piece, x }]).margin > balance.margin;
    return {
      message: (balance.margin <= STEP / 2 ? "ميل حرج " : "ميل ") + at,
      tip: improves
        ? "ستثبت هنا. جرّب تحريكها " + correction + " لتخفيف الميل."
        : "ستثبت هنا رغم قرب مركز الثقل من الحافة.",
    };
  }
  if (rescues(blocks, piece))
    return {
      message: "الثقيلة تعيد الاتزان",
      tip: "هنا يزول التحذير بفضل وزن القطعة الثقيلة. لو كانت متوسطة لبقي الخطر.",
    };
  return {
    message: "موضع متّزن",
    tip:
      blocks.length === 0
        ? "حرّك القطعة الشفافة واختر موضعها فوق القاعدة."
        : "كلّ معيّن يمثّل وحدة وزن. كلما زاد وزن القطعة زاد أثرها في الاتزان.",
  };
}
