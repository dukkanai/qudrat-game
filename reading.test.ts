import { bank } from "./engine";
import { alternative, digits, narration, speak } from "./reading";

function arabic(text: string) {
  expect(text.normalize("NFKC")).toMatch(/^[\p{Script=Arabic}\p{M} ،.؟٪٫]+$/u);
  expect(text).toMatch(/[ء-ي٠-٩]/);
}
test.each(bank)("$id تطابق نص العرض مع النطق قبل الإجابة وبعدها", (q) => {
  const n = narration(q);
  const alt = alternative(q);
  const displayed = [q.prompt, ...q.choices, ...q.explanations];
  if (alt) displayed.push(alt);
  displayed.forEach(arabic);
  const spoken = [n.question, ...n.options, ...n.explanations];
  spoken.forEach((t) => {
    arabic(t);
    expect(t).not.toMatch(/[٪٫]/);
  });
  expect(n.question).toBe(speak(q.prompt + (alt ? " " + alt : "")));
  expect(n.options).toEqual(
    ["ألف", "باء", "جيم", "دال"].map((l, i) => l + "، " + speak(q.choices[i])),
  );
  expect(n.explanations).toEqual(q.explanations.map(speak));
  expect(n.path).toBe("audio/v" + q.version + "/" + q.id + ".m4a");
  if (!q.visual && !q.format) expect(alt).toBe("");
});
test("علاقات الرسم والجدول بالترتيب نفسه ودون استنتاجات", () => {
  expect(bank.filter((q) => q.visual).map(alternative)).toEqual([
    "الفئة قصص، عدد الكتب ٢٠. الفئة كتب علمية، عدد الكتب ٣٠.",
    "الزمن بالدقائق ٢، عدد الأرغفة ١٤. الزمن بالدقائق ٤، عدد الأرغفة ٢٨. الزمن بالدقائق ٦، عدد الأرغفة ٤٢.",
  ]);
});
test("النسب والعشري والاختيارات", () => {
  expect(digits(1234567890)).toEqual("١٢٣٤٥٦٧٨٩٠");
  expect(speak("الصواب هو ج، ١٥٪")).toBe("الصواب هو جيم، ١٥ في المئة");
  expect(speak("١٧٫٦٥٪")).toBe("١٧ فاصلة ٦٥ في المئة");
});
