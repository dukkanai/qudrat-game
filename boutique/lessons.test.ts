import React from "react";
import { render, fireEvent } from "@testing-library/react-native";
import { bank } from "../engine";
import { strategy } from "../strategies";
import { Station } from "./Station";
import {
  answerTicket,
  drawLessons,
  independent,
  success,
  ticketQuestion,
  validLessons,
} from "./lessons";

test("سحب متدرج يستبعد الجولة الحالية وآخر ستين سؤالًا", () => {
  const excluded = bank.slice(0, 20).map((q) => q.id);
  let recent: string[] = [];
  for (let n = 0; n < 40; n++) {
    const lessons = drawLessons(recent, excluded);
    expect(validLessons(lessons)).toBe(true);
    expect(lessons.tickets.map((t) => ticketQuestion(t).level)).toEqual([
      1, 2, 3,
    ]);
    for (const { id } of lessons.tickets)
      expect([...recent, ...excluded]).not.toContain(id);
    recent = lessons.recent;
  }
  expect(recent).toHaveLength(60);
  expect(() =>
    drawLessons(
      [],
      bank.filter((q) => q.level === 1).map((q) => q.id),
    ),
  ).toThrow();
});

test("رفض الاختيارات التالفة وحفظ أول إجابة وأثر المساعدة", () => {
  const lessons = drawLessons([], []);
  const [t, b, c] = lessons.tickets;
  const correct = ticketQuestion(t).answer;
  for (const choice of [-1, 4, 0.5, NaN]) {
    expect(answerTicket(t, choice)).toBe(t);
    expect(
      validLessons({ ...lessons, tickets: [{ ...t, choice }, b, c] }),
    ).toBe(false);
  }
  expect(
    validLessons({
      ...lessons,
      tickets: [{ ...t, version: t.version + 1 }, b, c],
    }),
  ).toBe(false);
  expect(
    validLessons({ ...lessons, tickets: [t, answerTicket(b, 1), c] }),
  ).toBe(false);
  const win = answerTicket(t, correct);
  expect(answerTicket(win, (correct + 1) % 4)).toBe(win);
  expect(independent(win)).toBe(true);
  const aided = answerTicket({ ...t, assisted: true }, correct);
  expect(success(aided)).toBe(true);
  expect(independent(aided)).toBe(false);
});

test("التلميح بعد اعتماد المساعدة والتصحيح بعد الإجابة", () => {
  const ticket = { id: "18-01", version: 1, choice: null, assisted: false };
  const q = ticketQuestion(ticket);
  const { hint, worked } = strategy(q);
  const wrong = (q.answer + 1) % 4;
  const props = {
    ticket,
    disabled: false,
    answer: jest.fn(),
    help: jest.fn(),
    hidden: false,
    reveal: jest.fn(),
  };
  const view = render(React.createElement(Station, props));
  fireEvent.press(view.getByText("اشرح لي"));
  expect(props.help).toHaveBeenCalledTimes(1);
  expect(view.queryByText(hint.split("\n")[0])).toBeNull();
  const aided = { ...ticket, assisted: true };
  view.rerender(React.createElement(Station, { ...props, ticket: aided }));
  expect(view.getByText(hint.split("\n")[0])).toBeTruthy();
  expect(view.getByText("العودة للسؤال")).toBeTruthy();
  view.rerender(
    React.createElement(Station, { ...props, ticket: aided, hidden: true }),
  );
  expect(view.queryByText("طريقة الحل")).toBeNull();
  expect(view.getByText("عرض الشرح مجددًا")).toBeTruthy();
  expect(props.reveal).toHaveBeenCalledTimes(2);
  expect(view.queryByText(worked)).toBeNull();
  expect(view.queryByText(q.explanations[wrong])).toBeNull();
  view.rerender(
    React.createElement(Station, {
      ...props,
      ticket: answerTicket(aided, wrong),
    }),
  );
  expect(view.getByText(q.explanations[wrong])).toBeTruthy();
  expect(view.getByText(worked)).toBeTruthy();
  expect(view.queryByText("اشرح لي")).toBeNull();
});
