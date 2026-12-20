export type Ticket = {
  id: string;
  version: number;
  choice: number | null;
  assisted: boolean;
};
export type Lessons = { tickets: Ticket[]; recent: string[] };
