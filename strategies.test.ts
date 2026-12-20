import { createHash } from "node:crypto";
import { bank } from "./engine";
import { alternative, speak, writtenStep } from "./reading";
import { strategy } from "./strategies";
import { illustrationText } from "./Scenery";
import reviewed from "./reviewed.json";
import { station, target } from "./Ladder";

const numbers = (s: string): string[] => s.match(/[٠-٩]+(?:٫[٠-٩]+)?/g) ?? [];
test("شروح مستقلة ومراجعة كاملة لبطاقات المعطيات", () => {
  expect(new Set(bank.map((q) => strategy(q).hint)).size).toBe(bank.length);
  expect(bank.filter((q) => illustrationText(q))).toHaveLength(13);
  expect(Object.keys(reviewed)).toEqual(bank.map((q) => q.id));
  expect(target(54)).toBe("هدفك التالي ٦٠ نقطة");
  expect(station(100)).toBe("بوابة ١٠٠");
  expect(target(100)).toContain("من جديد");
});
test.each(bank)(
  "$id خطوات مرتبطة بالمعطيات قبل الإجابة وتفسير المشتتات بعدها",
  (q) => {
    const { hint, worked } = strategy(q);
    const steps = hint.split("\n");
    expect(steps[0]).toMatch(/^المطلوب /);
    expect(steps.length).toBeGreaterThanOrEqual(3);
    for (const step of steps) expect(step.trim().length).toBeGreaterThan(18);
    const givens = numbers(q.prompt + " " + alternative(q));
    const correct = q.choices[q.answer];
    const answer = numbers(correct)[0];
    const numeric = !q.format || /^[٠-٩]+(?:٫[٠-٩]+)?٪?$/.test(correct);
    const shown = numbers(hint);
    expect(shown.some((x) => givens.includes(x))).toBe(true);
    if (numeric) expect(shown).not.toContain(answer);
    if (q.format) {
      expect(hint).not.toContain(correct);
      expect(hint).not.toMatch(
        /الكمية (الأولى|الثانية) أكبر|الكميتان متساويتان|المعطيات غير كافية/,
      );
    }
    expect(hint).not.toMatch(
      /الخيار|البديل|الإجابة|الاختيار|الصواب|استبعد|الجواب|اختر|الحرف/,
    );
    if (numeric) expect(numbers(worked)).toContain(answer);
    expect(new Set(q.explanations).size).toBe(4);
    const cards = illustrationText(q);
    if (cards) {
      expect(numbers(cards).sort()).toEqual(numbers(q.prompt).sort());
      expect(numbers(cards)).not.toContain(answer);
    }
    expect(speak(hint + worked + cards).normalize("NFKC")).not.toMatch(
      /[a-z0-9٪٫\p{Cf}]/iu,
    );
    // A paraphrase or written-out equivalent also requires fresh human review.
    expect(
      createHash("sha256")
        .update(JSON.stringify([q, hint, worked, cards]))
        .digest("hex"),
    ).toBe(reviewed[q.id as keyof typeof reviewed]);
  },
);

test("تقصر التهيئة المرئية دون تغيير أي عدد أو مجموعة حسابية في التلميح والتصحيح", () => {
  expect(
    writtenStep(
      "للوصول إلى المطلوب، بقي أن تحسب بين قوسين ٢٦٤ ضرب ١٢٠ نهاية القوسين مقسومًا على ٣٦٠.",
    ),
  ).toBe("احسب (٢٦٤ ضرب ١٢٠) مقسومًا على ٣٦٠.");
  expect(writtenStep("احسب الفرق بين قوسين.")).toBe("احسب الفرق بين قوسين.");
  for (const q of bank) {
    const { hint, worked } = strategy(q);
    for (const script of [...hint.split("\n"), worked, ...q.explanations]) {
      const shown = writtenStep(script);
      expect(numbers(shown)).toEqual(numbers(script));
      expect(shown).not.toContain("نهاية القوسين");
      expect(
        shown.replace(/\(/g, "بين قوسين ").replace(/\)/g, " نهاية القوسين"),
      ).toBe(
        script.replace(
          /^للوصول إلى المطلوب، (نفّذ العملية الأخيرة بنفسك\. احسب|أتمّ الحل بحساب|بقي أن تحسب) /,
          "احسب ",
        ),
      );
    }
  }
});
