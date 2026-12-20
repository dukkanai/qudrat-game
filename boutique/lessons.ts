import { bank } from "../engine";
import type { Lessons, Ticket } from "./contracts";

const questions = new Map(bank.map((q) => [q.id, q]));
const historySize = 60;

export function drawLessons(
  recent: string[],
  excluded: readonly string[],
): Lessons {
  const skip = new Set(excluded);
  const seen = new Set(recent);
  const tickets = [1, 2, 3].map((level) => {
    const candidates = bank.filter((q) => q.level === level && !skip.has(q.id));
    if (!candidates.length) throw new Error("لا يتوفر سؤال لهذا المستوى.");
    const fresh = candidates.filter((q) => !seen.has(q.id));
    const { id, version } = fresh.length
      ? fresh[Math.floor(Math.random() * fresh.length)]
      : candidates.reduce((a, b) =>
          recent.lastIndexOf(a.id) < recent.lastIndexOf(b.id) ? a : b,
        );
    return { id, version, choice: null, assisted: false };
  });
  return {
    tickets,
    recent: [...recent, ...tickets.map((t) => t.id)].slice(-historySize),
  };
}

function validChoice(n: number) {
  return Number.isInteger(n) && n >= 0 && n < 4;
}

export function validLessons(raw: unknown): raw is Lessons {
  if (!raw || typeof raw !== "object") return false;
  const { tickets, recent } = raw as Partial<Lessons>;
  if (
    !Array.isArray(tickets) ||
    tickets.length !== 3 ||
    !Array.isArray(recent) ||
    recent.length < 3 ||
    recent.length > historySize ||
    !Array.from(recent).every((id) => questions.has(id))
  )
    return false;
  let pending = false;
  for (const [index, t] of tickets.entries()) {
    if (
      !t ||
      typeof t.assisted !== "boolean" ||
      t.id !== recent[recent.length - 3 + index]
    )
      return false;
    const q = questions.get(t.id);
    if (!q || q.version !== t.version || q.level !== index + 1) return false;
    if (pending && (t.choice !== null || t.assisted)) return false;
    if (t.choice === null) pending = true;
    else if (!validChoice(t.choice)) return false;
  }
  return true;
}

export function ticketQuestion(t: Ticket) {
  const q = questions.get(t.id);
  if (!q || q.version !== t.version) throw new Error("تعذّر استعادة السؤال.");
  return q;
}

export function answerTicket(t: Ticket, choice: number): Ticket {
  return t.choice === null && validChoice(choice) ? { ...t, choice } : t;
}

export function success(t: Ticket): boolean {
  return t.choice !== null && t.choice === ticketQuestion(t).answer;
}
export function independent(t: Ticket): boolean {
  return !t.assisted && success(t);
}
