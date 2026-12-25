// Date reminders for a letter of credit, worked out from the dates typed into
// the project. Reminders only: the credit's own terms and the bank decide.
//
// The two rules behind them, as the ICC describes UCP 600:
//   - documents with an original transport document are presented within 21
//     calendar days after shipment (unless the credit says otherwise), and
//     never after the expiry date:
//     https://academy.iccwbo.org/trade-finance/article/isbp-insights-avoiding-common-lc-discrepancies/
//   - latest date of shipment plus the presentation period should fit inside the
//     expiry date, or the period is cut short (ICC guidance notes on field 44C):
//     https://iccwbo.org/wp-content/uploads/sites/3/2023/03/Set-of-Guidance-Papers-on-Recommended-Principles-and-Usages-around-UCP600-Rules.pdf

export const DEFAULT_PRESENTATION_DAYS = 21;
/** How close to expiry, in days, a credit is mentioned. */
export const EXPIRY_NOTICE_DAYS = 21;

export interface LcDates {
  /** YYYY-MM-DD, as a date input stores it; anything else is ignored. */
  issued?: string;
  expiry?: string;
  latestShipment?: string;
  /** Days after shipment to present the documents. Empty = 21. */
  presentationDays?: string;
  shipped?: string;
  today: string;
}

export type LcNote =
  | { rule: "expiryBeforeIssue"; expiry: string }
  | { rule: "latestAfterExpiry"; latest: string; expiry: string }
  | { rule: "shippedAfterLatest"; ship: string; latest: string }
  | { rule: "shippedAfterExpiry"; ship: string; expiry: string }
  | { rule: "presentBy"; date: string; ship: string; days: number; left: number }
  | { rule: "presentPassed"; date: string }
  | { rule: "tightWindow"; latest: string; days: number; left: number }
  | { rule: "expired"; expiry: string }
  | { rule: "expiresSoon"; expiry: string; left: number };

const DAY = 86_400_000;

function toDay(value: string | undefined): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((value ?? "").trim());
  if (!m) return null;
  const time = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  // A date input hands over half-typed years ("0002-…"): not a date yet.
  return Number(m[1]) < 1900 ? null : time / DAY;
}

const fromDay = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);

/** Today where the person is, not in UTC. */
export function localToday(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function lcNotes(input: LcDates): LcNote[] {
  const issued = toDay(input.issued);
  const expiry = toDay(input.expiry);
  const latest = toDay(input.latestShipment);
  const shipped = toDay(input.shipped);
  const today = toDay(input.today);
  const typed = Number.parseInt(input.presentationDays ?? "", 10);
  const days = typed > 0 ? typed : DEFAULT_PRESENTATION_DAYS;
  const notes: LcNote[] = [];

  if (expiry !== null && issued !== null && expiry < issued) notes.push({ rule: "expiryBeforeIssue", expiry: fromDay(expiry) });
  if (expiry !== null && latest !== null && latest > expiry) notes.push({ rule: "latestAfterExpiry", latest: fromDay(latest), expiry: fromDay(expiry) });
  if (shipped !== null && latest !== null && shipped > latest) notes.push({ rule: "shippedAfterLatest", ship: fromDay(shipped), latest: fromDay(latest) });
  if (shipped !== null && expiry !== null && shipped > expiry) notes.push({ rule: "shippedAfterExpiry", ship: fromDay(shipped), expiry: fromDay(expiry) });

  if (shipped !== null && (expiry === null || shipped <= expiry)) {
    const by = Math.min(shipped + days, expiry ?? Infinity);
    if (today !== null && today > by) notes.push({ rule: "presentPassed", date: fromDay(by) });
    else if (today !== null) notes.push({ rule: "presentBy", date: fromDay(by), ship: fromDay(shipped), days, left: by - today });
  } else if (shipped === null && latest !== null && expiry !== null && latest <= expiry && latest + days > expiry) {
    notes.push({ rule: "tightWindow", latest: fromDay(latest), days, left: expiry - latest });
  }

  if (expiry !== null && today !== null) {
    if (today > expiry) notes.push({ rule: "expired", expiry: fromDay(expiry) });
    // Once shipped, the presentation date above already says what is left.
    else if (shipped === null && expiry - today <= EXPIRY_NOTICE_DAYS) notes.push({ rule: "expiresSoon", expiry: fromDay(expiry), left: expiry - today });
  }
  return notes;
}
