import { bank } from "../engine";
import { narration } from "../reading";
import scripts from "./v1/scripts.json";

test("نصوص التسجيل المسبق مطابقة للبنك وترتيب الخيارات", () => {
  expect(scripts).toEqual(bank.map(narration));
});
