import type { Question } from "./engine";
export const letters = ["أ", "ب", "ج", "د"];
const names = ["ألف", "باء", "جيم", "دال"];
export const digits = (n: number) =>
  String(n)
    .replace(".", "٫")
    .replace(/[0-9]/g, (x) => "٠١٢٣٤٥٦٧٨٩"[Number(x)]);
export const speak = (text: string) =>
  text
    .replace(
      /(^|\s)(سم|كجم)(?=[ .،؟]|$)/g,
      (_, space, unit) => space + (unit === "سم" ? "سنتيمتر" : "كيلوجرام"),
    )
    .replace(/٪/g, " في المئة")
    .replace(/٫/g, " فاصلة ")
    .replace(
      /(^|\s)([أبجد])،/g,
      (_, space, letter) => space + names[letters.indexOf(letter)] + "،",
    )
    .replace(/و(?=[٠-٩])/g, "و ");

export function alternative({ visual: v, format }: Question) {
  if (format) return format.alt;
  if (!v) return "";
  return v.rows
    .map(
      ([label, n]) =>
        v.headers[0] +
        " " +
        label +
        "، " +
        v.headers[1] +
        " " +
        digits(Number(n)) +
        ".",
    )
    .join(" ");
}
export function narration(q: Question) {
  return {
    path: "audio/v" + q.version + "/" + q.id + ".m4a",
    question: speak([q.prompt, alternative(q)].filter(Boolean).join(" ")),
    options: q.choices.map((x, i) => speak(letters[i] + "، " + x)),
    explanations: q.explanations.map(speak),
  };
}

export function scoreMessage(score: number) {
  return "رصيدك " + digits(score) + " من ١٠٠";
}

// Keep the reviewed script for speech. On screen, replace paired spoken
// delimiters, including nested groups, but leave ordinary prose intact.
export function writtenStep(script: string) {
  const text = script.replace(
    /^للوصول إلى المطلوب، (?:نفّذ العملية الأخيرة بنفسك\. احسب|أتمّ الحل بحساب|بقي أن تحسب) (?=\S)/,
    "احسب ",
  );
  if (!text.includes("نهاية القوسين")) return text;
  return text.replace(/بين قوسين /g, "(").replace(/ نهاية القوسين/g, ")");
}
