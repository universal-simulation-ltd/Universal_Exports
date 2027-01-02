import { useState, useCallback, useMemo, useEffect, useId } from "react";
import { Input } from "@/components/ui/input";
import { Button, Key } from "@/components/ui/button";
import TooltipLabel from "@/components/TooltipLabel";
import { Plus, Trash2, Package, ShoppingCart, Search, Pencil, Check, X, ClipboardPaste } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  CatalogueProduct,
  loadCatalogue,
  addToCatalogue,
  addManyToCatalogue,
  removeFromCatalogue,
  updateCatalogueProduct,
  catalogueDisplayTitle,
} from "@/lib/productCatalogueStore";
import CommodityFinder from "@/components/CommodityFinder";
import ProductPaste from "@/components/ProductPaste";
import type { PastedProduct } from "@/lib/productPaste";
import { ownProducts } from "@/lib/invoicesHandoff";
import { toast } from "sonner";
import { plainAmount, wholeIn } from "@/lib/currency";
import { dealTotals } from "@/lib/lineItems";
import { useDrafterI18n } from "@/lib/i18n/drafter/useDrafterI18n";

interface LineItem {
  catalogueId: string;
  units: string;
  discount: string; // percent
  discountAmount: string; // fixed amount
}

const emptyLine = (): LineItem => ({ catalogueId: "", units: "", discount: "", discountAmount: "" });

interface ProductDetailsProps {
  formData: Record<string, string>;
  onFieldChange: (field: string, value: string) => void;
  /** The deal's, which every price and total here is in. */
  currency: string;
  extraCatalogue?: CatalogueProduct[];
}

function parseLines(formData: Record<string, string>): LineItem[] {
  try {
    const raw = formData["productLines"];
    if (raw) return JSON.parse(raw);
  } catch { /* unreadable lines: start empty */ }
  return [];
}

const ProductDetails = ({ formData, onFieldChange, currency, extraCatalogue }: ProductDetailsProps) => {
  const { t, tf, tp, money } = useDrafterI18n();
  const [catalogueBase, setCatalogueBase] = useState<CatalogueProduct[]>([]);

  useEffect(() => {
    loadCatalogue().then(setCatalogueBase);
  }, []);

  const catalogue = useMemo(() => {
    if (!extraCatalogue?.length) return catalogueBase;
    const baseIds = new Set(catalogueBase.map((p) => p.id));
    const extra = extraCatalogue.filter((p) => !baseIds.has(p.id));
    return [...extra, ...catalogueBase];
  }, [extraCatalogue, catalogueBase]);

  const refreshCatalogue = useCallback(() => {
    loadCatalogue().then(setCatalogueBase);
  }, []);
  const [catalogueOpen, setCatalogueOpen] = useState(false);
  const [catalogueSearch, setCatalogueSearch] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const addFormId = useId();
  const [findingCode, setFindingCode] = useState(false);
  const [showPaste, setShowPaste] = useState(false);
  const [newProduct, setNewProduct] = useState({ code: "", hsCode: "", name: "", description: "", unitPrice: "", vatPercent: "" });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editProduct, setEditProduct] = useState({ code: "", hsCode: "", name: "", description: "", unitPrice: "", vatPercent: "" });

  const lines = parseLines(formData);
  // Products the project carries itself (brought from Universal Invoices):
  // edited and removed in the project, not in the catalogue.
  const own = ownProducts({ "product-details": formData });
  const setOwn = (next: CatalogueProduct[]) => onFieldChange("ownProducts", JSON.stringify(next));

  const updateLines = useCallback(
    (newLines: LineItem[]) => {
      onFieldChange("productLines", JSON.stringify(newLines));
    },
    [onFieldChange]
  );

  const handleAddToCatalogue = useCallback(async () => {
    if (!newProduct.name.trim()) {
      toast.error(t("product.enterName"));
      return;
    }
    try {
      const product = await addToCatalogue({
        code: newProduct.code,
        hsCode: newProduct.hsCode,
        name: newProduct.name,
        description: newProduct.description,
        unitPrice: parseFloat(newProduct.unitPrice) || 0,
        vatPercent: parseFloat(newProduct.vatPercent) || 0,
      });
      refreshCatalogue();
      setNewProduct({ code: "", hsCode: "", name: "", description: "", unitPrice: "", vatPercent: "" });
      setShowAddForm(false);
      // Also add as a line item
      const updated = [...lines, { catalogueId: product.id, units: "1", discount: "", discountAmount: "" }];
      updateLines(updated);
      toast.success(tf("product.added", { name: product.name }));
    } catch (err) {
      toast.error((err instanceof Error && err.message) || t("product.saveFailed"));
    }
  }, [newProduct, lines, updateLines, refreshCatalogue, t, tf]);

  const handlePaste = async (pasted: PastedProduct[]) => {
    const details = ({ code, hsCode, name, description, unitPrice, vatPercent }: Omit<CatalogueProduct, "id">) => ({ code, hsCode, name, description, unitPrice, vatPercent });
    // Pasting the same list again orders the same products, not copies of them.
    const same = (p: Omit<CatalogueProduct, "id">) => JSON.stringify(details(p));
    const known = new Map(catalogue.map((p) => [same(p), p.id]));
    const fresh = [...new Map(pasted.filter((p) => !known.has(same(p))).map((p) => [same(p), details(p)])).values()];
    try {
      for (const p of fresh.length ? await addManyToCatalogue(fresh) : []) known.set(same(p), p.id);
    } catch {
      toast.error(t("product.saveFailed"));
      return;
    }
    refreshCatalogue();
    updateLines([...lines, ...pasted.map((p) => ({ catalogueId: known.get(same(p))!, units: String(p.units), discount: "", discountAmount: "" }))]);
    setShowPaste(false);
    toast.success(tp("paste.added", pasted.length));
  };

  const handleRemoveFromCatalogue = useCallback(async (id: string) => {
    if (own.some((p) => p.id === id)) setOwn(own.filter((p) => p.id !== id));
    else {
      await removeFromCatalogue(id);
      refreshCatalogue();
    }
    // Also remove any line items using this product
    const updated = lines.filter((l) => l.catalogueId !== id);
    updateLines(updated);
    toast.success(t("product.removed"));
  }, [lines, own, updateLines, refreshCatalogue, t]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAddLine = useCallback((productId: string) => {
    const updated = [...lines, { catalogueId: productId, units: "1", discount: "", discountAmount: "" }];
    updateLines(updated);
  }, [lines, updateLines]);

  const handleRemoveLine = useCallback((index: number) => {
    const updated = lines.filter((_, i) => i !== index);
    updateLines(updated);
  }, [lines, updateLines]);

  const handleLineChange = useCallback((index: number, key: keyof LineItem, value: string) => {
    const updated = [...lines];
    updated[index] = { ...updated[index], [key]: value };
    updateLines(updated);
  }, [lines, updateLines]);

  const getProduct = (id: string) => catalogue.find((p) => p.id === id);

  const lineGross = (line: LineItem) => {
    const product = getProduct(line.catalogueId);
    if (!product) return 0;
    const units = parseFloat(line.units) || 0;
    return product.unitPrice * units;
  };

  const lineDiscountAmount = (line: LineItem) => {
    const gross = lineGross(line);
    const percentDiscount = gross * ((parseFloat(line.discount) || 0) / 100);
    const fixedDiscount = parseFloat(line.discountAmount) || 0;
    return percentDiscount + fixedDiscount;
  };

  const lineSubtotal = (line: LineItem) => {
    return wholeIn(Math.max(0, lineGross(line) - lineDiscountAmount(line)), currency);
  };

  const { totalBeforeTax, totalTax: linesTax } = dealTotals(formData["productLines"], catalogue, currency);
  const globalDiscount = parseFloat(formData["globalDiscount"] || "") || 0;
  const totalAfterDiscount = Math.max(0, totalBeforeTax - globalDiscount);
  const totalTax = wholeIn(linesTax * (totalBeforeTax > 0 ? totalAfterDiscount / totalBeforeTax : 1), currency);
  const globalShipping = parseFloat(formData["globalShipping"] || "") || 0;
  const totalIncTax = totalAfterDiscount + totalTax + globalShipping;
  const fmt = (n: number) => money(n, currency);
  const zero = plainAmount(0, currency);

  return (
    <div className="space-y-6">
      <h2 className="text-base font-semibold text-foreground">{t("sidebar.productDetails")}</h2>


      {/* Product Catalogue */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Popover open={catalogueOpen} onOpenChange={setCatalogueOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" disabled={catalogue.length === 0}>
                <ShoppingCart className="mr-1 h-3.5 w-3.5" />
                {t("product.choose")}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-96 p-0" align="start">
              <div className="p-3 border-b border-border">
                <div className="flex items-center gap-2">
                  <Search className="h-4 w-4 text-muted-foreground shrink-0" />
                  <Input
                    placeholder={t("product.search")}
                    className="h-8 text-sm border-0 bg-transparent p-0 focus-visible:ring-0"
                    value={catalogueSearch}
                    onChange={(e) => setCatalogueSearch(e.target.value)}
                  />
                </div>
              </div>
              <div className="max-h-[350px] overflow-y-auto p-1">
                {catalogue
                  .filter((p) => {
                    const q = catalogueSearch.toLowerCase();
                    return !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
                  })
                  .map((p) => (
                    <div key={p.id}>
                      {editingId === p.id ? (
                        <div className="p-3 space-y-3 bg-secondary/20 rounded-sm">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[10px] text-muted-foreground mb-0.5 block">{t("product.code")}</label>
                              <Input className="bg-secondary/50 h-7 text-xs" value={editProduct.code} onChange={(e) => setEditProduct({ ...editProduct, code: e.target.value })} />
                            </div>
                            <div>
                              <label className="text-[10px] text-muted-foreground mb-0.5 block">{t("product.hsCode")}</label>
                              <Input className="bg-secondary/50 h-7 text-xs" value={editProduct.hsCode} onChange={(e) => setEditProduct({ ...editProduct, hsCode: e.target.value })} />
                            </div>
                            <div>
                              <label className="text-[10px] text-muted-foreground mb-0.5 block">{t("product.nameLabel")}</label>
                              <Input className="bg-secondary/50 h-7 text-xs" value={editProduct.name} onChange={(e) => setEditProduct({ ...editProduct, name: e.target.value })} />
                            </div>
                            <div>
                              <label className="text-[10px] text-muted-foreground mb-0.5 block">{t("product.description")}</label>
                              <Input className="bg-secondary/50 h-7 text-xs" value={editProduct.description} onChange={(e) => setEditProduct({ ...editProduct, description: e.target.value })} />
                            </div>
                            <div>
                              <label className="text-[10px] text-muted-foreground mb-0.5 block">{t("product.unitPrice")}</label>
                              <Input type="number" className="bg-secondary/50 h-7 text-xs" value={editProduct.unitPrice} onChange={(e) => setEditProduct({ ...editProduct, unitPrice: e.target.value })} />
                            </div>
                            <div>
                              <label className="text-[10px] text-muted-foreground mb-0.5 block">{t("txn.vatPercent")}</label>
                              <Input type="number" className="bg-secondary/50 h-7 text-xs" value={editProduct.vatPercent} onChange={(e) => setEditProduct({ ...editProduct, vatPercent: e.target.value })} />
                            </div>
                          </div>
                          <div className="flex gap-1">
                            <Button size="sm" onClick={async () => {
                              if (!editProduct.name.trim()) { toast.error(t("product.nameRequired")); return; }
                              const changed = {
                                id: p.id, code: editProduct.code, hsCode: editProduct.hsCode,
                                name: editProduct.name, description: editProduct.description,
                                unitPrice: parseFloat(editProduct.unitPrice) || 0,
                                vatPercent: parseFloat(editProduct.vatPercent) || 0,
                              };
                              if (own.some((o) => o.id === p.id)) setOwn(own.map((o) => (o.id === p.id ? changed : o)));
                              else {
                                try {
                                  await updateCatalogueProduct(changed);
                                } catch {
                                  toast.error(t("product.saveFailed"));
                                  return;
                                }
                                refreshCatalogue();
                              }
                              setEditingId(null);
                              toast.success(t("product.updated"));
                            }}>
                              <Check className="mr-1 h-3 w-3" /> {t("doc.save")}
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setEditingId(null)}>{t("setup.cancel")}</Button>
                          </div>
                        </div>
                      ) : (
                        <div className="w-full rounded-sm px-3 py-2 hover:bg-accent transition-colors flex items-center gap-2 group">
                          <button
                            className="min-w-0 flex-1 text-left"
                            onClick={() => {
                              handleAddLine(p.id);
                              setCatalogueOpen(false);
                              setCatalogueSearch("");
                            }}
                          >
                            <p className="text-sm font-medium text-foreground truncate">{catalogueDisplayTitle(p, currency)}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {p.code && <span className="mr-2">{p.code}</span>}
                              {p.hsCode && <span className="mr-2">HS: {p.hsCode}</span>}
                              {p.description && <span>{p.description}</span>}
                            </p>
                          </button>
                          <div className="flex gap-0.5 shrink-0 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-within:!opacity-100">
                            <Button variant="ghost" size="icon" className="h-6 w-6" aria-label={t("product.edit")} title={t("product.edit")} onClick={(e) => {
                              e.stopPropagation();
                              setEditingId(p.id);
                              setEditProduct({
                                code: p.code, hsCode: p.hsCode, name: p.name,
                                description: p.description, unitPrice: p.unitPrice.toString(),
                                vatPercent: p.vatPercent.toString(),
                              });
                            }}>
                              <Pencil className="h-3 w-3 text-muted-foreground" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-6 w-6" aria-label={t("product.delete")} title={t("product.delete")} onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveFromCatalogue(p.id);
                            }}>
                              <Trash2 className="h-3 w-3 text-muted-foreground" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                {catalogue.filter((p) => {
                  const q = catalogueSearch.toLowerCase();
                  return !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
                }).length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-4">{t("product.noMatch")}</p>
                )}
              </div>
            </PopoverContent>
          </Popover>

          <Button variant="outline" size="sm" onClick={() => setShowAddForm(!showAddForm)} aria-expanded={showAddForm} aria-controls={addFormId}>
            <Key><Plus /></Key>
            {t("product.addNew")}
          </Button>

          <Button variant="outline" size="sm" onClick={() => setShowPaste(!showPaste)} aria-expanded={showPaste} aria-controls={`${addFormId}-paste`}>
            <Key><ClipboardPaste /></Key>
            {t("paste.open")}
          </Button>
        </div>

        {showPaste && <div id={`${addFormId}-paste`}><ProductPaste currency={currency} onAdd={handlePaste} onCancel={() => setShowPaste(false)} /></div>}

        {showAddForm && (
          <div id={addFormId} className="rounded-md border border-border p-4 space-y-3 bg-secondary/20">
            <p className="text-xs font-medium text-muted-foreground">{t("product.newTitle")}</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">{t("product.code")}</label>
                <Input placeholder="SKU-001" className="bg-secondary/50 h-8 text-sm" value={newProduct.code} onChange={(e) => setNewProduct({ ...newProduct, code: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">{t("product.hsCode")}</label>
                <Input placeholder="8471.30" className="bg-secondary/50 h-8 text-sm" value={newProduct.hsCode} onChange={(e) => setNewProduct({ ...newProduct, hsCode: e.target.value })} />
                {!findingCode && (
                  <button type="button" className="mt-1 py-1 text-xs font-medium text-orange-700 dark:text-primary hover:underline" onClick={() => setFindingCode(true)}>
                    {t("product.findCode")}
                  </button>
                )}
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">{t("product.nameLabel")}</label>
                <Input placeholder={t("product.namePlaceholder")} className="bg-secondary/50 h-8 text-sm" value={newProduct.name} onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })} />
              </div>
              {findingCode && (
                <div className="col-span-2">
                  <CommodityFinder initial={newProduct.hsCode || newProduct.name} onPick={(c) => { setNewProduct((p) => ({ ...p, hsCode: c.code })); setFindingCode(false); }} />
                </div>
              )}
              <div className="col-span-2">
                <label className="text-xs text-muted-foreground mb-1 block">{t("product.description")}</label>
                <Input placeholder={t("product.descPlaceholder")} className="bg-secondary/50 h-8 text-sm" value={newProduct.description} onChange={(e) => setNewProduct({ ...newProduct, description: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">{t("product.unitPrice")}</label>
                <Input type="number" placeholder={zero} className="bg-secondary/50 h-8 text-sm" value={newProduct.unitPrice} onChange={(e) => setNewProduct({ ...newProduct, unitPrice: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">{t("txn.vatPercent")}</label>
                <Input type="number" placeholder="0" className="bg-secondary/50 h-8 text-sm" value={newProduct.vatPercent} onChange={(e) => setNewProduct({ ...newProduct, vatPercent: e.target.value })} />
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={handleAddToCatalogue}>{t("product.saveToCatalogue")}</Button>
              <Button variant="ghost" size="sm" onClick={() => setShowAddForm(false)}>{t("setup.cancel")}</Button>
            </div>
          </div>
        )}

        {catalogue.length === 0 && !showAddForm && (
          <p className="text-sm text-muted-foreground">{t("product.emptyCatalogue")}</p>
        )}
      </div>

      {/* Line Items */}
      {lines.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">{t("product.orderLines")}</h3>
          <div className="space-y-2">
            {lines.map((line, idx) => {
              const product = getProduct(line.catalogueId);
              if (!product) return null;
              return (
                <div key={idx} className="rounded-md border border-border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-foreground">{catalogueDisplayTitle(product, currency)}</p>
                    <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={t("product.removeLine")} title={t("product.removeLine")} onClick={() => handleRemoveLine(idx)}>
                      <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 sm:flex gap-3">
                    <div className="flex-1">
                      <label className="text-xs text-muted-foreground mb-1 block">{t("product.units")}</label>
                      <Input
                        type="number"
                        placeholder="1"
                        className="bg-secondary/50 h-8 text-sm"
                        value={line.units}
                        onChange={(e) => handleLineChange(idx, "units", e.target.value)}
                      />
                    </div>
                    <div className="flex-1">
                      <label className="text-xs text-muted-foreground mb-1 block">{t("product.discountPct")}</label>
                      <Input
                        type="number"
                        placeholder="0"
                        className="bg-secondary/50 h-8 text-sm"
                        value={line.discount}
                        onChange={(e) => handleLineChange(idx, "discount", e.target.value)}
                      />
                    </div>
                    <div className="flex-1">
                      <label className="text-xs text-muted-foreground mb-1 block">{t("product.discountAmt")}</label>
                      <Input
                        type="number"
                        placeholder={zero}
                        className="bg-secondary/50 h-8 text-sm"
                        value={line.discountAmount || ""}
                        onChange={(e) => handleLineChange(idx, "discountAmount", e.target.value)}
                      />
                    </div>
                    <div className="text-right pt-4">
                      <p className="text-xs text-muted-foreground">{t("product.discount")}</p>
                      <p className="text-sm font-medium text-foreground">-{fmt(lineDiscountAmount(line))}</p>
                    </div>
                    <div className="text-right pt-4">
                      <p className="text-xs text-muted-foreground">{t("product.subtotal")}</p>
                      <p className="text-sm font-medium text-foreground">{fmt(lineSubtotal(line))}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Totals */}
          <div className="flex justify-end">
            <div className="w-72 space-y-1 text-sm border-t border-border pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground whitespace-nowrap">{t("product.discountAmt")}</span>
                <Input
                  type="number"
                  placeholder={zero}
                  className="bg-secondary/50 h-7 text-sm w-28 text-right"
                  value={formData["globalDiscount"] || ""}
                  onChange={(e) => onFieldChange("globalDiscount", e.target.value)}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground whitespace-nowrap">{t("product.shipping")}</span>
                <Input
                  type="number"
                  placeholder={zero}
                  className="bg-secondary/50 h-7 text-sm w-28 text-right"
                  value={formData["globalShipping"] || ""}
                  onChange={(e) => onFieldChange("globalShipping", e.target.value)}
                />
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("product.totalBeforeTax")}</span>
                <span className="font-medium text-foreground">{fmt(totalAfterDiscount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("product.totalTax")}</span>
                <span className="font-medium text-foreground">{fmt(totalTax)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-1">
                <span className="font-semibold text-foreground">{t("product.totalIncTax")}</span>
                <span className="font-semibold text-foreground">{fmt(totalIncTax)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductDetails;
