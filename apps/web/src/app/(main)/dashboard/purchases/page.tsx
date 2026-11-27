"use client";

import { useCallback, useEffect, useState } from "react";
import { ClipboardCheck, ClipboardList, Plus, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiRequest } from "@/lib/api-client";
import { formatDateByMode, formatEtb, t } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface SupplierOption {
  id: string;
  name: string;
  code: string;
}

interface BranchOption {
  id: string;
  name: string;
}

interface MedicineOption {
  id: string;
  genericName: string;
  brandName?: string | null;
  strength: string;
  sellingPriceEtb?: number;
  stripPriceEtb?: number | null;
  tenantId?: string | null;
}

interface PurchaseOrder {
  id: string;
  branchId: string;
  supplierId: string;
  poNumber: string;
  status: string;
  totalEstimatedEtb: number;
  amountPaidEtb?: number;
  balanceDueEtb?: number;
  dueDate?: string | null;
  paymentStatus?: string;
  createdAt: string;
  supplier: { name: string };
  items: Array<{
    id: string;
    medicineId: string;
    quantityOrdered: number;
    quantityReceived: number;
    unitCostEtb: number;
  }>;
}

interface GoodsReceipt {
  id: string;
  grnNumber: string;
  supplierInvoiceNumber?: string | null;
  totalCostEtb: number;
  receivedAt: string;
  supplier: { name: string };
  items: Array<{ id: string; batchNumber: string; quantityReceived: number }>;
}

interface GrnDraftLine {
  key: string;
  medicineId: string;
  batchNumber: string;
  manufacturingDate: string;
  expiryDate: string;
  quantityReceived: string;
  unitCostEtb: string;
}

function emptyGrnLine(): GrnDraftLine {
  return {
    key: crypto.randomUUID(),
    medicineId: "",
    batchNumber: "",
    manufacturingDate: "",
    expiryDate: "2028-06-30",
    quantityReceived: "50",
    unitCostEtb: "85",
  };
}

export default function PurchasesPage() {
  const { accessToken, context, calendarMode, locale } = useSessionStore();
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [grns, setGrns] = useState<GoodsReceipt[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [medicines, setMedicines] = useState<MedicineOption[]>([]);

  // PO Modal
  const [poOpen, setPoOpen] = useState(false);
  const [poBranchId, setPoBranchId] = useState("");
  const [poSupplierId, setPoSupplierId] = useState("");
  const [poMedId, setPoMedId] = useState("");
  const [poQty, setPoQty] = useState("50");
  const [poCost, setPoCost] = useState("85");

  // Multi-Line GRN Workbench
  const [grnOpen, setGrnOpen] = useState(false);
  const [grnBranchId, setGrnBranchId] = useState("");
  const [grnSupplierId, setGrnSupplierId] = useState("");
  const [grnPoId, setGrnPoId] = useState("NONE");
  const [grnInvoice, setGrnInvoice] = useState("");
  const [grnNotes, setGrnNotes] = useState("");
  const [grnLines, setGrnLines] = useState<GrnDraftLine[]>([emptyGrnLine()]);
  const [postingGrn, setPostingGrn] = useState(false);
  const [payPo, setPayPo] = useState<PurchaseOrder | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("BANK_TRANSFER");
  const [payRef, setPayRef] = useState("");

  const loadAll = useCallback(async () => {
    if (!accessToken) return;
    try {
      const [poRes, grnRes, supRes, brRes, medRes] = await Promise.all([
        apiRequest<PurchaseOrder[]>("/api/v1/procurement/purchase-orders"),
        apiRequest<GoodsReceipt[]>("/api/v1/procurement/grns"),
        apiRequest<SupplierOption[]>("/api/v1/procurement/suppliers"),
        apiRequest<BranchOption[]>("/api/v1/tenants/branches"),
        apiRequest<{ data: MedicineOption[] }>("/api/v1/catalog/medicines?limit=100"),
      ]);
      setPos(poRes);
      setGrns(grnRes);
      setSuppliers(supRes);
      setBranches(brRes);
      setMedicines(medRes.data);

      const defaultBranch = context?.activeBranchId || brRes[0]?.id || "";
      if (defaultBranch) {
        setPoBranchId((p) => p || defaultBranch);
        setGrnBranchId((p) => p || defaultBranch);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load procurement data");
    }
  }, [accessToken, context?.activeBranchId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function handleSelectLinkedPo(poId: string) {
    setGrnPoId(poId);
    if (poId === "NONE") {
      setGrnLines([emptyGrnLine()]);
      return;
    }
    const found = pos.find((p) => p.id === poId);
    if (!found) return;

    setGrnBranchId(found.branchId);
    setGrnSupplierId(found.supplierId);
    const pendingLines = found.items
      .filter((i) => i.quantityOrdered > i.quantityReceived)
      .map((i) => ({
        key: crypto.randomUUID(),
        medicineId: i.medicineId,
        batchNumber: "",
        manufacturingDate: "",
        expiryDate: "2028-06-30",
        quantityReceived: String(i.quantityOrdered - i.quantityReceived),
        unitCostEtb: String(i.unitCostEtb),
      }));

    setGrnLines(pendingLines.length > 0 ? pendingLines : [emptyGrnLine()]);
    toast.info(`Auto-populated ${pendingLines.length} item(s) from ${found.poNumber}`);
  }

  function updateGrnLine(key: string, field: keyof GrnDraftLine, value: string) {
    setGrnLines((prev) => prev.map((l) => (l.key === key ? { ...l, [field]: value } : l)));
  }

  function removeGrnLine(key: string) {
    setGrnLines((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));
  }

  const grnGrandTotal = grnLines.reduce(
    (sum, l) => sum + (Number(l.quantityReceived) || 0) * (Number(l.unitCostEtb) || 0),
    0,
  );
  const grnTotalUnits = grnLines.reduce((sum, l) => sum + (Number(l.quantityReceived) || 0), 0);

  async function handleCreatePo(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/api/v1/procurement/purchase-orders", {
        method: "POST",
        body: JSON.stringify({
          branchId: poBranchId,
          supplierId: poSupplierId,
          items: [{ medicineId: poMedId, quantityOrdered: Number(poQty), unitCostEtb: Number(poCost) }],
        }),
      });
      toast.success("Purchase Order created (inventory unchanged until GRN confirmation)");
      setPoOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create PO");
    }
  }

  async function handleRecordPoPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payPo) return;
    try {
      await apiRequest(`/api/v1/procurement/purchase-orders/${payPo.id}/payments`, {
        method: "POST",
        body: JSON.stringify({
          amountEtb: Number(payAmount),
          paymentMethod: payMethod,
          reference: payRef || undefined,
        }),
      });
      toast.success("Supplier installment recorded");
      setPayPo(null);
      setPayAmount("");
      setPayRef("");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Payment recording failed");
    }
  }

  async function handleSendPo(id: string) {
    try {
      await apiRequest(`/api/v1/procurement/purchase-orders/${id}/send`, { method: "POST" });
      toast.success("PO marked as SENT to supplier");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send PO");
    }
  }

  async function handleCreateGrn(e: React.FormEvent) {
    e.preventDefault();
    if (!grnBranchId || !grnSupplierId) {
      toast.error("Please select a receiving branch and supplier");
      return;
    }
    if (grnLines.some((l) => !l.medicineId || !l.batchNumber.trim() || !l.expiryDate)) {
      toast.error("Every GRN line requires a medicine, batch number, and expiry date");
      return;
    }

    setPostingGrn(true);
    try {
      await apiRequest("/api/v1/procurement/grns", {
        method: "POST",
        body: JSON.stringify({
          branchId: grnBranchId,
          supplierId: grnSupplierId,
          purchaseOrderId: grnPoId === "NONE" ? undefined : grnPoId,
          supplierInvoiceNumber: grnInvoice || undefined,
          notes: grnNotes || undefined,
          items: grnLines.map((l) => ({
            medicineId: l.medicineId,
            batchNumber: l.batchNumber.trim(),
            manufacturingDate: l.manufacturingDate || undefined,
            expiryDate: l.expiryDate,
            quantityReceived: Number(l.quantityReceived),
            unitCostEtb: Number(l.unitCostEtb),
          })),
        }),
      });
      toast.success(`GRN confirmed! ${grnLines.length} batch(es) posted atomically to Inventory.`);
      setGrnOpen(false);
      setGrnPoId("NONE");
      setGrnInvoice("");
      setGrnNotes("");
      setGrnLines([emptyGrnLine()]);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "GRN posting failed");
    } finally {
      setPostingGrn(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t(locale, "purchasesTitle")}</h1>
          <p className="text-sm text-muted-foreground">
            {t(locale, "purchasesSubtitle")}
          </p>
        </div>

        <div className="flex gap-2">
          <Dialog open={poOpen} onOpenChange={setPoOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" disabled={!accessToken}>
                <Plus className="mr-2 h-4 w-4" /> {t(locale, "newPo")}
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <form onSubmit={handleCreatePo}>
                <DialogHeader>
                  <DialogTitle>Create Purchase Order</DialogTitle>
                  <DialogDescription>Does not affect sellable stock until received via GRN.</DialogDescription>
                </DialogHeader>
                <div className="grid gap-3 py-4">
                  <div className="space-y-1.5">
                    <Label>Receiving Branch *</Label>
                    <Select value={poBranchId} onValueChange={(v) => v && setPoBranchId(v)}>
                      <SelectTrigger className="w-full"><SelectValue placeholder="Branch" /></SelectTrigger>
                      <SelectContent>
                        {branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Supplier *</Label>
                    <Select value={poSupplierId} onValueChange={(v) => v && setPoSupplierId(v)}>
                      <SelectTrigger className="w-full"><SelectValue placeholder="Select supplier" /></SelectTrigger>
                      <SelectContent>
                        {suppliers.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Medicine *</Label>
                    <Select value={poMedId} onValueChange={(v) => v && setPoMedId(v)}>
                      <SelectTrigger className="w-full"><SelectValue placeholder="Select medicine" /></SelectTrigger>
                      <SelectContent>
                        {medicines.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.genericName} {m.strength} {m.brandName ? `(${m.brandName})` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Order Qty</Label>
                      <Input type="number" min="1" required value={poQty} onChange={(e) => setPoQty(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Est. Unit Cost (ETB)</Label>
                      <Input type="number" step="0.01" min="0" required value={poCost} onChange={(e) => setPoCost(e.target.value)} />
                    </div>
                  </div>
                </div>
                <DialogFooter><Button type="submit">Create PO</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          {/* Wide Spacious GRN Workbench (sm:max-w-5xl properly overrides shadcn's sm:max-w-lg!) */}
          <Dialog open={grnOpen} onOpenChange={setGrnOpen}>
            <DialogTrigger asChild>
              <Button disabled={!accessToken}>
                <ClipboardCheck className="mr-2 h-4 w-4" /> {t(locale, "receiveGrn")}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[92vh] w-[95vw] max-w-5xl overflow-y-auto p-6 sm:max-w-5xl">
              <form onSubmit={handleCreateGrn} className="space-y-6">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-xl">
                    <ClipboardCheck className="h-5 w-5 text-emerald-600" />
                    Goods Received Note (GRN) Receiving Workbench
                  </DialogTitle>
                  <DialogDescription>
                    Verify physical shipment details, batch numbers, and expiry dates before committing into FEFO stock.
                  </DialogDescription>
                </DialogHeader>

                {/* Delivery Header Card */}
                <div className="grid gap-4 rounded-xl border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Link Purchase Order (Optional)</Label>
                    <Select value={grnPoId} onValueChange={(v) => v && handleSelectLinkedPo(v)}>
                      <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">Direct Delivery (No PO)</SelectItem>
                        {pos
                          .filter((p) => p.status !== "RECEIVED" && p.status !== "CANCELLED")
                          .map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.poNumber} · {p.supplier.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Receiving Branch *</Label>
                    <Select value={grnBranchId} onValueChange={(v) => v && setGrnBranchId(v)}>
                      <SelectTrigger className="w-full"><SelectValue placeholder="Select branch" /></SelectTrigger>
                      <SelectContent>
                        {branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Supplier *</Label>
                    <Select value={grnSupplierId} onValueChange={(v) => v && setGrnSupplierId(v)}>
                      <SelectTrigger className="w-full"><SelectValue placeholder="Select supplier" /></SelectTrigger>
                      <SelectContent>
                        {suppliers.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Supplier Invoice / Waybill #</Label>
                    <Input value={grnInvoice} onChange={(e) => setGrnInvoice(e.target.value)} placeholder="INV-EPSS-2026-019" />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label className="text-xs font-medium">Receiving & Cold-Chain Inspection Notes</Label>
                    <Input value={grnNotes} onChange={(e) => setGrnNotes(e.target.value)} placeholder="Packaging intact; seal & temperature verified upon arrival" />
                  </div>
                </div>

                {/* Spacious 2-Row Line Cards */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">Received Medicine Batches ({grnLines.length})</h3>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setGrnLines((prev) => [...prev, emptyGrnLine()])}
                    >
                      <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Medicine Line
                    </Button>
                  </div>

                  <div className="space-y-3">
                    {grnLines.map((line, index) => {
                      const lineTotal = (Number(line.quantityReceived) || 0) * (Number(line.unitCostEtb) || 0);
                      return (
                        <div key={line.key} className="space-y-3 rounded-xl border bg-card p-4 shadow-xs">
                          <div className="flex items-center justify-between border-b pb-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="secondary">Batch Line #{index + 1}</Badge>
                              <span className="text-xs text-muted-foreground">Subtotal:</span>
                              <span className="text-sm font-semibold text-emerald-600">{formatEtb(lineTotal)}</span>
                              {(() => {
                                const med = medicines.find((m) => m.id === line.medicineId);
                                const retail = Number(med?.stripPriceEtb ?? med?.sellingPriceEtb ?? 0);
                                const cost = Number(line.unitCostEtb) || 0;
                                if (!med || retail <= 0 || cost <= 0) return null;
                                const marginPct = ((retail - cost) / retail) * 100;
                                if (marginPct >= 15) return null;
                                return (
                                  <Badge variant="destructive" className="text-[11px]">
                                    Margin Guard: {marginPct <= 0 ? "COST >= RETAIL!" : `${marginPct.toFixed(1)}% (<15%)`} (Retail {formatEtb(retail)})
                                  </Badge>
                                );
                              })()}
                            </div>
                            {grnLines.length > 1 && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                                onClick={() => removeGrnLine(line.key)}
                              >
                                <Trash2 className="mr-1 h-3.5 w-3.5" /> Remove
                              </Button>
                            )}
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <div className="space-y-1.5 sm:col-span-2">
                              <Label className="text-xs">Medicine *</Label>
                              <Select
                                value={line.medicineId}
                                onValueChange={(v) => v && updateGrnLine(line.key, "medicineId", v)}
                              >
                                <SelectTrigger className="w-full"><SelectValue placeholder="Choose medicine..." /></SelectTrigger>
                                <SelectContent>
                                  {medicines.map((m) => (
                                    <SelectItem key={m.id} value={m.id}>
                                      {m.genericName} {m.strength} {m.brandName ? `(${m.brandName})` : ""}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs">Batch Number *</Label>
                              <Input
                                required
                                placeholder="e.g. AMX-2611-A"
                                value={line.batchNumber}
                                onChange={(e) => updateGrnLine(line.key, "batchNumber", e.target.value)}
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs">Qty Received *</Label>
                              <Input
                                type="number"
                                min="1"
                                required
                                value={line.quantityReceived}
                                onChange={(e) => updateGrnLine(line.key, "quantityReceived", e.target.value)}
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs">Mfg Date (Optional)</Label>
                              <Input
                                type="date"
                                value={line.manufacturingDate}
                                onChange={(e) => updateGrnLine(line.key, "manufacturingDate", e.target.value)}
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs">Expiry Date *</Label>
                              <Input
                                type="date"
                                required
                                value={line.expiryDate}
                                onChange={(e) => updateGrnLine(line.key, "expiryDate", e.target.value)}
                              />
                            </div>

                            <div className="space-y-1.5 sm:col-span-2">
                              <Label className="text-xs">Unit Purchase Cost (ETB) *</Label>
                              <Input
                                type="number"
                                step="0.01"
                                min="0"
                                required
                                value={line.unitCostEtb}
                                onChange={(e) => updateGrnLine(line.key, "unitCostEtb", e.target.value)}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Summary Bar & Submit */}
                <DialogFooter className="flex flex-col items-stretch justify-between gap-3 border-t pt-4 sm:flex-row sm:items-center">
                  <div className="flex flex-wrap items-center gap-6 text-sm">
                    <span className="text-muted-foreground">
                      Total Units: <strong className="text-foreground">{grnTotalUnits}</strong>
                    </span>
                    <span className="text-muted-foreground">
                      Invoice Grand Total:{" "}
                      <strong className="text-lg text-emerald-600">{formatEtb(grnGrandTotal)}</strong>
                    </span>
                  </div>
                  <Button type="submit" size="lg" disabled={postingGrn}>
                    {postingGrn ? "Posting Batches Atomically..." : "Confirm GRN & Stock In"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Tabs defaultValue="pos" className="space-y-4">
        <TabsList>
          <TabsTrigger value="pos" className="gap-1.5">
            <ClipboardList className="h-4 w-4" /> Purchase Orders ({pos.length})
          </TabsTrigger>
          <TabsTrigger value="grns" className="gap-1.5">
            <ClipboardCheck className="h-4 w-4" /> Goods Received ({grns.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pos">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>PO #</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Total / Paid</TableHead>
                    <TableHead className="text-right">Balance Due</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pos.map((po) => (
                    <TableRow key={po.id}>
                      <TableCell className="font-mono text-xs">{po.poNumber}</TableCell>
                      <TableCell className="font-medium">{po.supplier.name}</TableCell>
                      <TableCell className="text-xs">{formatDateByMode(po.createdAt, calendarMode, locale)}</TableCell>
                      <TableCell><Badge variant="outline">{po.status}</Badge></TableCell>
                      <TableCell className="text-right text-xs">
                        <div>{formatEtb(po.totalEstimatedEtb)}</div>
                        <div className="text-muted-foreground">Paid: {formatEtb(po.amountPaidEtb ?? 0)}</div>
                      </TableCell>
                      <TableCell className="text-right text-xs font-semibold">
                        <div>{formatEtb(po.balanceDueEtb ?? po.totalEstimatedEtb)}</div>
                        <Badge variant="outline" className="text-[10px]">{po.paymentStatus ?? "UNPAID"}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {(po.balanceDueEtb ?? po.totalEstimatedEtb) > 0 && (
                          <Button size="sm" variant="outline" className="mr-1" onClick={() => { setPayPo(po); setPayAmount(String(po.balanceDueEtb ?? po.totalEstimatedEtb)); }}>
                            Pay Supplier
                          </Button>
                        )}
                        {po.status === "DRAFT" && (
                          <Button size="sm" variant="ghost" onClick={() => handleSendPo(po.id)}>
                            <Send className="mr-1 h-3.5 w-3.5" /> Send
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="grns">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>GRN #</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Invoice #</TableHead>
                    <TableHead>Received At</TableHead>
                    <TableHead>Batches</TableHead>
                    <TableHead className="text-right">Total Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {grns.map((g) => (
                    <TableRow key={g.id}>
                      <TableCell className="font-mono text-xs">{g.grnNumber}</TableCell>
                      <TableCell className="font-medium">{g.supplier.name}</TableCell>
                      <TableCell className="text-xs">{g.supplierInvoiceNumber || "-"}</TableCell>
                      <TableCell className="text-xs">{formatDateByMode(g.receivedAt, calendarMode, locale)}</TableCell>
                      <TableCell className="text-xs">{g.items.map((i) => `${i.batchNumber} (${i.quantityReceived})`).join(", ")}</TableCell>
                      <TableCell className="text-right font-semibold">{formatEtb(g.totalCostEtb)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      <Dialog open={!!payPo} onOpenChange={(v) => !v && setPayPo(null)}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleRecordPoPayment}>
            <DialogHeader>
              <DialogTitle>Record Supplier Payment ({payPo?.poNumber})</DialogTitle>
              <DialogDescription>Balance Due: {formatEtb(payPo?.balanceDueEtb ?? 0)}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 py-4">
              <div className="space-y-1.5">
                <Label>Installment Amount (ETB) *</Label>
                <Input type="number" step="0.01" min="0.01" required value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Payment Method</Label>
                <Select value={payMethod} onValueChange={(v) => v && setPayMethod(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BANK_TRANSFER">Bank Transfer</SelectItem>
                    <SelectItem value="CBE_BIRR">CBE Birr</SelectItem>
                    <SelectItem value="CASH">Cash</SelectItem>
                    <SelectItem value="CHEQUE">Cheque</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Bank TT / Receipt Ref</Label>
                <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="CBE-TT-2026..." />
              </div>
            </div>
            <DialogFooter><Button type="submit">Record Payment</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
