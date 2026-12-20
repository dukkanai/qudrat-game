export type Slot =
  "abaya" | "dress" | "top" | "bottom" | "shoes" | "bag" | "scarf" | "jewel";
export type Item = {
  id: number;
  slot: Slot;
  name: string;
  price: number;
  style: number;
};
export const styles = ["ناعم", "كلاسيكي", "عصري", "فاخر", "عملي", "رومانسي"];
export const variants = [
  { name: "مخمل ليلي", color: "#32324e" },
  { name: "حرير وردي", color: "#da8997" },
  { name: "زمرد مخطط", color: "#157765" },
  { name: "لؤلؤ منقّط", color: "#efdebf" },
  { name: "مخمل توتي", color: "#8e3156" },
  { name: "حرير سماوي", color: "#82bccc" },
  { name: "عسلي مخطط", color: "#bf7c36" },
  { name: "خزامى منقّط", color: "#aa8bce" },
  { name: "مخمل زيتوني", color: "#5d7251" },
  { name: "حرير مرجاني", color: "#e0715c" },
  { name: "نيلي مخطط", color: "#424c91" },
  { name: "نعناع منقّط", color: "#94ceba" },
  { name: "تطريز السلطان", color: "#572f6b" },
];

function collection(kind: string, shapes: string, details: string) {
  return details
    .split("|")
    .flatMap((detail) =>
      shapes
        .split("|")
        .map((shape) => [kind, shape, detail].filter(Boolean).join(" ")),
    );
}
const groups: [Slot, number, string[]][] = [
  [
    "abaya",
    80,
    collection(
      "عباية",
      "النسيم|الطيّات|الرداء|الفراشة|القوس|الشراع|الواحة|السحاب",
      "|بصف أزرار|بياقة مجنحة|بوشاح جانبي|بحزام",
    ),
  ],
  [
    "dress",
    100,
    collection(
      "فستان",
      "البتلات|الجرس|الأمواج|القمر|التوليب|الشلال",
      "|بصف أزرار|بياقة مجنحة|بوشاح جانبي|بحزام|بطبقة كتف",
    ),
  ],
  [
    "top",
    55,
    collection(
      "بلوزة",
      "الكشكش|الحرّة|السترة|الدانتيل|الغيمة|الضفيرة",
      "|بصف أزرار|بياقة مجنحة",
    ),
  ],
  [
    "bottom",
    60,
    collection(
      "",
      "تنورة الموج|تنورة الجرس|تنورة الطبقات|بنطال واسع|بنطال مستقيم|بنطال جرس",
      "|بحاشية مزدوجة|بخصر عالٍ",
    ),
  ],
  [
    "shoes",
    65,
    collection(
      "حذاء",
      "الفيونكة|اللؤلؤ|الرصيف|المنصّة|الفروسية|الشتاء|الريشة|الرباط",
      "|بحزام|بإبزيم|بطوق",
    ),
  ],
  [
    "bag",
    70,
    collection(
      "حقيبة",
      "الهلال|الظرف|الدائرة|السلة|الصندوق|المخمل|الدلو|الصدفة",
      "|بغطاء|بجيبين|بشرّابة",
    ),
  ],
  [
    "scarf",
    35,
    collection(
      "شال",
      "الندى|الطيف|السحاب|الليل|الصباح|الرياح|الأفق",
      "|بطرفين|بثنية|بأهداب",
    ),
  ],
  [
    "jewel",
    40,
    collection(
      "عقد",
      "القطرة|الزهرة|الهالة|الماسة|العنقود|النجمة",
      "|بخرز|بطبقتين|بثلاث دلايات|بطوق|بجديلة",
    ),
  ],
];
export const catalog: Item[] = [];
export const cuts: number[] = [];
for (let cut = 0; cut < Math.max(...groups.map((g) => g[2].length)); cut++) {
  for (const [slot, base, names] of groups) {
    if (!names[cut]) continue;
    cuts.push(cut);
    catalog.push({
      id: catalog.length,
      slot,
      name: names[cut],
      price: base + 10 * cut,
      style: cut % styles.length,
    });
  }
}
