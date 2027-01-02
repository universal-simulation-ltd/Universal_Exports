import { useId, useMemo, useState } from "react";
import { useFileDrop } from "@unisim/sdk";
import { AlertTriangle, Upload } from "lucide-react";
import { Button, Key } from "@/components/ui/button";
import { useDrafterI18n } from "@/lib/i18n/drafter/useDrafterI18n";
import { parseProducts, type PastedProduct } from "@/lib/productPaste";

/** Many products at once: rows copied from a spreadsheet, or a CSV file. */
const ProductPaste = ({ currency, onAdd, onCancel }: { currency?: string; onAdd: (products: PastedProduct[]) => Promise<void>; onCancel: () => void }) => {
  const { t, tf, tp, price } = useDrafterI18n();
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const { products, skipped } = useMemo(() => parseProducts(text, currency), [text, currency]);
  const picker = useFileDrop({
    onFiles: (files) => { void files[0]?.text().then(setText); },
    accept: ".csv,.tsv,.txt",
    multiple: false,
    clickToBrowse: false,
  });

  return (
    <div className="rounded-md border border-border p-4 space-y-3 bg-secondary/20">
      <label htmlFor={id} className="text-sm font-medium text-foreground block">{t("paste.title")}</label>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">{t("paste.hint")}</p>
      <textarea
        id={id}
        aria-describedby={`${id}-hint`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        spellCheck={false}
        className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      />
      <input {...picker.inputProps} className="hidden" />
      {skipped.length > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-400 flex items-start gap-1.5">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" /> {tf("paste.skipped", { rows: skipped.join(", ") })}
        </p>
      )}
      {products.length > 0 && (
        <div className="max-h-60 overflow-auto rounded-md border border-border bg-card">
          <table className="w-full text-xs">
            <thead className="text-muted-foreground bg-secondary/30">
              <tr>
                <th className="px-3 py-2 text-left font-medium">{t("product.colProduct")}</th>
                <th className="px-3 py-2 text-left font-medium">{t("product.code")}</th>
                <th className="px-3 py-2 text-left font-medium">{t("product.hsCode")}</th>
                <th className="px-3 py-2 text-right font-medium">{t("product.units")}</th>
                <th className="px-3 py-2 text-right font-medium">{t("product.unitPrice")}</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="px-3 py-1.5 text-foreground">{p.name}</td>
                  <td className="px-3 py-1.5 text-muted-foreground">{p.code || "-"}</td>
                  <td className="px-3 py-1.5 text-muted-foreground font-mono">{p.hsCode || "-"}</td>
                  <td className="px-3 py-1.5 text-right text-foreground">{p.units}</td>
                  <td className="px-3 py-1.5 text-right text-foreground">{price(p.unitPrice, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {products.length > 0 && <Button size="sm" disabled={busy} onClick={async () => { setBusy(true); try { await onAdd(products); } finally { setBusy(false); } }}>
          {tp("paste.add", products.length)}
        </Button>}
        <Button size="sm" variant="outline" onClick={picker.open}><Key><Upload /></Key> {t("paste.file")}</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>{t("setup.cancel")}</Button>
      </div>
    </div>
  );
};

export default ProductPaste;
