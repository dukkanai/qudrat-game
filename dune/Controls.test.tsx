import React from "react";
import { render, fireEvent } from "@testing-library/react-native";
import { Controls } from "./Controls";

test("أولوية الفرامل ثم التخفيف وعودة البنزين عند رفع الإصبع الآخر", () => {
  const change = jest.fn();
  const view = render(<Controls onChange={change} />);
  const touch = (id: string, action: string, identifier: number) =>
    fireEvent(view.getByTestId("dune-" + id), action, {
      nativeEvent: { identifier },
    });
  touch("gas", "touchStart", 1);
  touch("brake", "touchStart", 2);
  touch("ease", "touchStart", 3);
  touch("brake", "touchCancel", 2);
  touch("ease", "touchEnd", 3);
  view.unmount();
  expect(change.mock.calls.map(([p]) => p)).toEqual([
    { gas: 1, brake: 0 },
    { gas: 0, brake: 1 },
    { gas: 0, brake: 1 },
    { gas: 0.7, brake: 0 },
    { gas: 1, brake: 0 },
    { gas: 0, brake: 0 },
  ]);
});

test("لمستان على نفس الدواسة وإلغاء جماعي", () => {
  const change = jest.fn();
  const view = render(<Controls onChange={change} />);
  const gas = view.getByRole("button", { name: "بنزين" });
  const brake = view.getByRole("button", { name: "فرامل" });
  const [a, b, c] = [1, 2, 3].map((identifier) => ({ identifier }));
  fireEvent(gas, "touchStart", {
    nativeEvent: { targetTouches: [a, b], changedTouches: [a, b, c] },
  });
  fireEvent(gas, "touchEnd", { nativeEvent: { changedTouches: [a] } });
  expect(change).toHaveBeenLastCalledWith({ gas: 1, brake: 0 });
  fireEvent(brake, "touchStart", { nativeEvent: { targetTouches: [c] } });
  fireEvent(brake, "touchCancel", { nativeEvent: { changedTouches: [b, c] } });
  expect(change).toHaveBeenLastCalledWith({ gas: 0, brake: 0 });
});

test("تغيير لمسة واحدة بلا قائمة خاصة بالزر", () => {
  const change = jest.fn();
  const view = render(<Controls onChange={change} />);
  const button = view.getByTestId("dune-ease");
  const data = { nativeEvent: { changedTouches: [{ identifier: 4 }] } };
  fireEvent(button, "touchStart", data);
  expect(change).toHaveBeenLastCalledWith({ gas: 0.7, brake: 0 });
  fireEvent(button, "touchEnd", data);
  expect(change).toHaveBeenLastCalledWith({ gas: 0, brake: 0 });
});
