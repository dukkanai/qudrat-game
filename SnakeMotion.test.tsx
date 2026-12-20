import React from "react";
import { act, render } from "@testing-library/react-native";
import { SnakeBoard } from "./SnakeBoard";
import { SnakeMotion } from "./SnakeMotion";
import { moveSnake } from "./snakeEngine";
import { duration, point, sample } from "./snakePath";

jest.mock("./SnakeBoard", () => ({ SnakeBoard: jest.fn(() => null) }));

function board() {
  const calls = jest.mocked(SnakeBoard).mock.calls;
  return calls[calls.length - 1][0];
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => {
  jest.useRealTimers();
});

function advance(ms: number) {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
}

const ladder = moveSnake(1, 2, true);
test.each([ladder, moveSnake(13, 3, true), moveSnake(5, 3, true)])(
  "تتصل الخانات والرابط من $from إلى $to ولا تتكرر الحركة",
  (move) => {
    const initial = jest.fn();
    const latest = jest.fn();
    const props = { position: move.to, move, reduced: false, onDone: initial };
    const screen = render(<SnakeMotion {...props} move={null} />);
    expect(board().cursor).toBeUndefined();
    advance(160);
    expect(initial).not.toHaveBeenCalled();
    screen.rerender(<SnakeMotion {...props} />);
    expect(board().cursor).toEqual(point(move.from));
    let peak = 0;
    for (let ms = 16; ms < duration(move); ms += 16) {
      advance(16);
      expect(board().position).toBe(move.to);
      expect(board().cursor).toEqual(sample(move, ms));
      peak = Math.max(peak, board().glow ?? 0);
      if (ms === 320) {
        screen.rerender(
          <SnakeMotion {...props} move={{ ...move }} onDone={latest} />,
        );
      }
    }
    expect(latest).not.toHaveBeenCalled();
    advance(16);
    expect(board().cursor).toBeUndefined();
    expect(board().glow).toBe(0);
    if (move.kind === "step") expect(peak).toBe(0);
    else expect(peak).toBeGreaterThan(0.99);
    screen.rerender(<SnakeMotion {...props} />);
    advance(3000);
    expect(initial).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
  },
);

test("إغلاق اللوحة يلغي الإطارات والإشعار", () => {
  const done = jest.fn();
  const screen = render(
    <SnakeMotion
      position={ladder.to}
      move={ladder}
      reduced={false}
      onDone={done}
    />,
  );
  advance(160);
  screen.unmount();
  advance(3000);
  expect(done).not.toHaveBeenCalled();
});

test.each([true, false])(
  "تقليل الحركة عند البداية أو أثناء السير (%s)",
  (reduced) => {
    const props = { position: ladder.to, move: ladder, onDone: jest.fn() };
    const screen = render(<SnakeMotion {...props} reduced={reduced} />);
    advance(160);
    screen.rerender(<SnakeMotion {...props} reduced />);
    expect(board().cursor).toBeUndefined();
    expect(board().position).toBe(ladder.to);
    expect(props.onDone).toHaveBeenCalledTimes(1);
    screen.rerender(<SnakeMotion {...props} reduced={false} />);
    advance(3000);
    expect(props.onDone).toHaveBeenCalledTimes(1);
  },
);

test("الخطأ لا يحرك القطعة", () => {
  const done = jest.fn();
  render(
    <SnakeMotion
      position={1}
      move={moveSnake(1, 2, false)}
      reduced={false}
      onDone={done}
    />,
  );
  expect(done).toHaveBeenCalledTimes(1);
  expect(board().cursor).toBeUndefined();
});
