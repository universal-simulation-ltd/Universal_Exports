import { CheckCircle2, Download, Pencil } from "lucide-react";
import { ValueChip } from "@unisim/sdk";
import { Button } from "@/components/ui/button";
import type { MessageKey } from "@/lib/i18n";
import { useDrafterI18n } from "@/lib/i18n/drafter/useDrafterI18n";
import { downloadSectionPdf, type DocBranding } from "@/lib/sectionPdf";
import type { BusinessDoc } from "@unisim/doc";

export type { DocBranding };

interface LockedSectionViewProps {
  /** The section's name, as a message key. */
  title: MessageKey;
  /** [label key, value] rows. */
  fields: [MessageKey, string][];
  onEdit: () => void;
  colSpanFields?: MessageKey[]; // labels that should span 2 columns
  /** When provided, shows a "Download PDF" button that exports this document,
   *  stamped with the issuer's logo + company details. */
  branding?: DocBranding;
  /** The quote, invoice, delivery note or packing list as a line-item
   *  document (lib/businessPdf.ts): Download PDF prints that instead of the rows. */
  businessDoc?: BusinessDoc | null;
}

const LockedSectionView = ({ title, fields, onEdit, colSpanFields = [], branding, businessDoc }: LockedSectionViewProps) => {
  const { t, date } = useDrafterI18n();

  // The same file Generate Document gives on the open form (lib/sectionPdf.ts).
  const handleDownload = () => downloadSectionPdf({ title, fields, colSpanFields, branding, businessDoc });

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <h2 className="text-base font-semibold text-foreground">{t(title)}</h2>
        <ValueChip tone="good" label={<CheckCircle2 aria-hidden="true" />}>{t("lock.sectionAccepted")}</ValueChip>
      </div>
      <div className="grid grid-cols-2 gap-4 max-w-lg">
        {fields.map(([label, value]) => (
          <div key={label} className={colSpanFields.includes(label) ? "col-span-2" : ""}>
            <p className="text-xs text-muted-foreground">{t(label)}</p>
            <p className="text-sm font-medium text-foreground">{value ? date(value) : "-"}</p>
          </div>
        ))}
      </div>
      <div className="flex gap-2 mt-2">
        <Button variant="outline" size="sm" onClick={onEdit}>
          <Pencil className="mr-1.5 h-3.5 w-3.5" /> {t("lock.edit")}
        </Button>
        {branding && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownload}
          >
            <Download className="mr-1.5 h-3.5 w-3.5" /> {t("doc.downloadPdf")}
          </Button>
        )}
      </div>
    </div>
  );
};

export default LockedSectionView;
