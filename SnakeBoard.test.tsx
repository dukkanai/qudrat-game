import React from "react";
import { render } from "@testing-library/react-native";
import { SnakeBoard } from "./SnakeBoard";
import { links, finish } from "./snakeEngine";
import { point } from "./snakePath";
import { digits } from "./reading";

let mockScale = 1;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  default: () => ({
    width: 320,
    height: 640,
    scale: 2,
    fontScale: mockScale,
  }),
}));
test("تتطابق الأرقام والوصف مع خانات المحرك وروابطه", () => {
  const screen = render(<SnakeBoard position={1} />);
  const map = screen.getByRole("image");
  const description = map.props.accessibilityLabel;
  expect(description).toContain("موضع القطعة ١ من ٣٦");
  expect(description).not.toMatch(/[0-9a-z]/i);
  for (const { from, to } of links)
    expect(description).toContain(
      (from > to ? "ثعبان" : "سلّم") +
        " من " +
        digits(from) +
        " إلى " +
        digits(to),
    );
  const tiles = screen.getAllByText(/^[٠-٩]+$/, {
    includeHiddenElements: true,
  });
  expect(tiles.map((t) => t.props.children)).toEqual(
    Array.from({ length: finish }, (_, i) => digits(i + 1)),
  );
  for (let n = 0; n < finish; n++) {
    const { x, y } = point(n + 1);
    const style = tiles[n].props.style;
    expect(Math.abs(style.start + style.width / 2 - 142)).toBeLessThan(142);
    for (let k = 0; k < n; k++) {
      const other = point(k + 1);
      if (other.y === y)
        expect(
          (style.start - tiles[k].props.style.start) * (x - other.x),
        ).toBeGreaterThan(0);
      else expect(style.top).toBeLessThan(tiles[k].props.style.top);
    }
  }
});
test("يظهر وصف قابل للتكبير خارج الرسم", () => {
  mockScale = 2;
  const screen = render(<SnakeBoard position={finish} />);
  expect(
    screen.getByText(/^موضع القطعة ٣٦ من ٣٦/).props.allowFontScaling,
  ).not.toBe(false);
});
