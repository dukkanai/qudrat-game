import { render } from "./render";

test("تحتفظ الغرفة الثابتة بعمقها وألوانها دون بقايا من الطقم أو الزاوية السابقة", () => {
  const outfit = [0, 4, 5].map((id) => ({ id, variant: 2 }));
  const front = render(outfit, 0);
  const side = render([], 90);
  expect(front === side).toBe(false);
  render(outfit, 180, 112, 112, true);
  render([], 45, 112, 112);
  expect(render(outfit, 0) === front).toBe(true);
  expect(render([], 90) === side).toBe(true);
});

test("تظل ترويسة الصورة وحشوة الترميز صحيحتين للأطوال الثلاثة", () => {
  for (const height of [111, 112, 113]) {
    const uri = render([], 0, 112, height, true);
    expect(uri.startsWith("data:image/png;base64,iVBORw0KGgo")).toBe(true);
    const bytes = 68 + height * (1 + 112 * 3);
    const padding = (3 - (bytes % 3)) % 3;
    expect(uri.length).toBe(22 + Math.ceil(bytes / 3) * 4);
    expect(uri.match(/=*$/)?.[0].length).toBe(padding);
  }
});
