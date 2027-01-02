/** Who makes which document: the seller, or the buyer. */

const FROM_THE_BUYER = ["purchase-order"];
const FROM_THE_SELLER = ["estimate-quote", "invoice", "delivery-note", "receipt", "credit-note"];

/** Documents the other side sends, so they are recorded here, not made here. */
export function isReceivedDoc(role: string, docId: string): boolean {
  if (role === "seller") return FROM_THE_BUYER.includes(docId);
  if (role === "buyer") return FROM_THE_SELLER.includes(docId);
  return false;
}

/** A received document is recorded once its number and date are in, or a file is attached. */
export function receivedDocRecorded(form: Record<string, string> | undefined): boolean {
  const has = (key: string) => !!form?.[key]?.trim();
  return (has("referenceNo") && has("date")) || has("attachedFileName");
}

/** The two companies by what they do in the deal. With no role, you are the exporter, as before. */
export function tradeParties<T>(role: string, you: T, them: T): { exporter: T; importer: T } {
  return role === "buyer" ? { exporter: them, importer: you } : { exporter: you, importer: them };
}
