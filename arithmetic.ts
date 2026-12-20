import { digits } from "./reading";
type Op = "+" | "−" | "×" | "÷" | "=" | "<" | "؟";
type Unary =
  "abs" | "cubeRoot" | "root" | "square" | "negative" | "group" | "percent";
export type Expr =
  | number
  | "س"
  | "؟"
  | [Unary, Expr]
  | [Op | "power" | "pair" | "mixed", Expr, Expr];
const words = {
  "+": "زائد",
  "−": "ناقص",
  "×": "ضرب",
  "÷": "على",
  "=": "يساوي",
  "؟": "عملية مجهولة",
  "<": "أصغر من",
};
export function say(e: Expr): string {
  if (typeof e === "number") return digits(e);
  if (e === "؟") return "فراغ";
  if (e === "س") return "سين";
  const [op, x, y] = e;
  const operand = (term: Expr) =>
    Array.isArray(term) &&
    ["+", "−", "×"].includes(term[0]) &&
    ["+", "−", "×", "power", "square", "negative"].includes(op)
      ? say(["group", term])
      : say(term);
  const a = operand(x);
  switch (op) {
    case "pair":
      return "الزوج المرتب، سين " + a + "، صاد " + say(y);
    case "mixed":
      return "العدد الكسري " + a + " و" + say(y);
    case "cubeRoot":
      return "الجذر التكعيبي للمقدار " + a + " نهاية الجذر";
    case "abs":
      return "القيمة المطلقة للمقدار " + a + " نهاية القيمة المطلقة";
    case "power":
      return "الأساس " + a + " مرفوع للأس " + say(y) + " نهاية القوة";
    case "root":
      return "الجذر التربيعي للمقدار " + a + " نهاية الجذر";
    case "square":
      return "مربع " + a;
    case "negative":
      return "سالب " + a;
    case "group":
      return "بين قوسين " + a + " نهاية القوسين";
    case "percent":
      return a + " في المئة";
    case "÷":
      return "كسر بسطه " + a + " ومقامه " + say(y) + " نهاية الكسر";
    default:
      return a + " " + words[op] + " " + operand(y);
  }
}
