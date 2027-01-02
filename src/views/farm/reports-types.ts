export type ReportDay = { day: string; collected: number; sold: number; cash: number; mpesa: number; refunds: number; spent: number };
export type Report = {
  from: string; to: string; days: ReportDay[];
  eggs: { opening: number; collected: number; collectedHeld: number; held: number; released: number; thrownAway: number; brokenCollecting: number; broken: number; gifts: number; homeUse: number; sold: number; returned: number; firstCount: number; difference: number; closing: number };
  money: { cash: number; mpesa: number; refunds: number; income: number; spent: number; left: number };
  sales: { count: number; eggs: number; total: number; discounts: number }; birdsDied: number; laying: { birds: number; provisional: boolean };
  expenses: { category: string; amount: number }[]; buyers: { name: string; eggs: number; total: number; sales: number }[];
};
export type Waiting = { codes: number; uncheckedPayments: number; uncheckedAmount: number; orders: number; oldOrders: number; bills: number; owed: number; low: string[] };
export const moneyIn = (d: ReportDay) => d.cash + d.mpesa - d.refunds;
