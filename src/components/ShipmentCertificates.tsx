import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ValueChip, useHostedUploads, useUniversal } from "@unisim/sdk";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import DocAttachments from "@/components/DocAttachments";
import { useDrafterI18n } from "@/lib/i18n/drafter/useDrafterI18n";
import type { MessageKey } from "@/lib/i18n";
import { attachmentFolder, removeAttachment } from "@/lib/attachments";
import {
  CERTIFICATE_KINDS,
  certificateDocId,
  certificateState,
  newCertificateId,
  parseCertificates,
  type CertificateKind,
  type ShipmentCertificate,
} from "@/lib/certificates";

const KIND_KEYS: Record<CertificateKind, MessageKey> = {
  health: "certs.kind.health",
  phyto: "certs.kind.phyto",
  conformity: "certs.kind.conformity",
  inspection: "certs.kind.inspection",
  fumigation: "certs.kind.fumigation",
  dangerous: "certs.kind.dangerous",
  insurance: "certs.kind.insurance",
  licence: "certs.kind.licence",
  other: "certs.kind.other",
};

interface ShipmentCertificatesProps {
  projectId: string;
  /** forms["certificates"].items, as stored. */
  items: string;
  onChange: (items: string) => void;
  /** yyyy-mm-dd: when the goods are expected, to flag a certificate that runs out first. */
  arrival?: string;
  /** Accepted and locked: shown, not edited. */
  locked?: boolean;
}

/**
 * The certificates that travel with this shipment (lib/certificates.ts): one
 * card each, with its file attached. Somebody else issues them, so there is
 * nothing to generate here.
 */
export default function ShipmentCertificates({ projectId, items, onChange, arrival, locked = false }: ShipmentCertificatesProps) {
  const { t, date } = useDrafterI18n();
  const { supabase, session, activeOrgId } = useUniversal();
  const { uploads, refresh } = useHostedUploads("exports");
  const [confirming, setConfirming] = useState<string | null>(null);
  const certificates = useMemo(() => parseCertificates(items), [items]);
  const today = new Date().toISOString().slice(0, 10);

  const write = (next: ShipmentCertificate[]) => onChange(next.length ? JSON.stringify(next) : "");
  const update = (id: string, patch: Partial<ShipmentCertificate>) => write(certificates.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const add = () => write([...certificates, { id: newCertificateId(), kind: "health", reference: "", issuer: "", issued: "", expires: "" }]);

  // Its files go with it: nothing else lists them once the certificate is gone.
  const remove = async (id: string) => {
    setConfirming(null);
    write(certificates.filter((c) => c.id !== id));
    const user = session?.user && session.user.is_anonymous !== true ? session.user : null;
    if (!user || !activeOrgId) return;
    const folder = attachmentFolder(activeOrgId, user.id, projectId, certificateDocId(id));
    const files = uploads.filter((u) => u.storage_path.startsWith(folder));
    if (!files.length) return;
    await Promise.all(files.map((f) => removeAttachment(supabase, f)));
    refresh();
  };

  const stateChip = (c: ShipmentCertificate) => {
    const state = certificateState(c, today, arrival);
    if (state === "ok") return null;
    return <ValueChip tone="crit">{t(state === "expired" ? "certs.expired" : "certs.beforeArrival")}</ValueChip>;
  };

  if (locked) {
    return certificates.length === 0 ? (
      <p className="text-sm text-muted-foreground">{t("certs.none")}</p>
    ) : (
      <ul className="space-y-3 max-w-lg">
        {certificates.map((c) => (
          <li key={c.id} className="rounded-md border border-border p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-foreground">{c.kind === "other" && c.name?.trim() ? c.name : t(KIND_KEYS[c.kind])}</p>
              {stateChip(c)}
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              {([["certs.reference", c.reference], ["certs.issuer", c.issuer], ["certs.issued", c.issued ? date(c.issued) : ""], ["certs.expires", c.expires ? date(c.expires) : ""]] as [MessageKey, string][]).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{t(label)}</dt>
                  <dd className="text-sm font-medium text-foreground">{value || "-"}</dd>
                </div>
              ))}
            </dl>
            <DocAttachments key={`${projectId}:${c.id}`} projectId={projectId} docId={certificateDocId(c.id)} label={t("certs.attach")} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="space-y-4 max-w-lg">
      {certificates.map((c) => {
        const ids = { kind: `cert-${c.id}-kind`, name: `cert-${c.id}-name`, reference: `cert-${c.id}-reference`, issuer: `cert-${c.id}-issuer`, issued: `cert-${c.id}-issued`, expires: `cert-${c.id}-expires` };
        return (
          <div key={c.id} className="rounded-md border border-border p-4 space-y-4" data-testid="certificate-card">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 flex items-end gap-2">
                <div className="flex-1 min-w-0">
                  <label htmlFor={ids.kind} className="text-sm font-medium text-foreground mb-1.5 block">{t("certs.kind")}</label>
                  <select
                    id={ids.kind}
                    className="flex h-10 w-full rounded-md border border-input bg-secondary/50 px-3 py-2 text-sm ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                    value={c.kind}
                    onChange={(e) => update(c.id, { kind: e.target.value as CertificateKind })}
                  >
                    {CERTIFICATE_KINDS.map((k) => (
                      <option key={k} value={k}>{t(KIND_KEYS[k])}</option>
                    ))}
                  </select>
                </div>
                {confirming === c.id ? (
                  <>
                    <Button variant="outline" size="sm" onClick={() => void remove(c.id)}>{t("att.removeYes")}</Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirming(null)}>{t("setup.cancel")}</Button>
                  </>
                ) : (
                  <Button variant="ghost" size="icon" aria-label={t("certs.remove")} title={t("certs.remove")} onClick={() => setConfirming(c.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
              {c.kind === "other" && (
                <div className="col-span-2">
                  <label htmlFor={ids.name} className="text-sm font-medium text-foreground mb-1.5 block">{t("certs.name")}</label>
                  <Input id={ids.name} className="bg-secondary/50" value={c.name ?? ""} onChange={(e) => update(c.id, { name: e.target.value })} />
                </div>
              )}
              <div>
                <label htmlFor={ids.reference} className="text-sm font-medium text-foreground mb-1.5 block">{t("certs.reference")}</label>
                <Input id={ids.reference} className="bg-secondary/50" value={c.reference} onChange={(e) => update(c.id, { reference: e.target.value })} />
              </div>
              <div>
                <label htmlFor={ids.issuer} className="text-sm font-medium text-foreground mb-1.5 block">{t("certs.issuer")}</label>
                <Input id={ids.issuer} className="bg-secondary/50" value={c.issuer} onChange={(e) => update(c.id, { issuer: e.target.value })} />
              </div>
              <div>
                <label htmlFor={ids.issued} className="text-sm font-medium text-foreground mb-1.5 block">{t("certs.issued")}</label>
                <Input id={ids.issued} type="date" className="bg-secondary/50" value={c.issued} onChange={(e) => update(c.id, { issued: e.target.value })} />
              </div>
              <div>
                <label htmlFor={ids.expires} className="text-sm font-medium text-foreground mb-1.5 block">{t("certs.expires")}</label>
                <Input id={ids.expires} type="date" className="bg-secondary/50" value={c.expires} onChange={(e) => update(c.id, { expires: e.target.value })} />
              </div>
            </div>
            {stateChip(c)}
            <DocAttachments key={`${projectId}:${c.id}`} projectId={projectId} docId={certificateDocId(c.id)} label={t("certs.attach")} />
          </div>
        );
      })}
      <Button variant="outline" onClick={add}>
        <Plus className="mr-1.5 h-4 w-4" /> {t("certs.add")}
      </Button>
    </div>
  );
}
