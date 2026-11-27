"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowUpDown, History, Package, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { apiRequest } from "@/lib/api-client";
import { formatDateByMode, formatEtb, t } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface BatchItem {
  id: string;
  branchId: string;
  medicineId: string;
  batchNumber: string;
  expiryDate: string;
  purchasePriceEtb: number;
  quantityReceived: number;
  quantityAvailable: number;
  quantityReserved: number;
  quantityDamaged: number;
  status: string;
}

interface MedicineLookup {
  id: string;
  genericName: string;
  brandName?: string | null;
  strength: string;
}

interface BranchLookup {
  id: string;
  name: string;
  code: string;
}

interface MovementItem {
  id: string;
  movementType: string;
  quantityDelta: number;
  balanceAfter: number;
  reason?: string | null;
  createdAt: string;
}

export default function BatchesPage() {
  const { accessToken, context, calendarMode, locale } = useSessionStore();
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [medicines, setMedicines] = useState<MedicineLookup[]>([]);
  const [branches, setBranches] = useState<BranchLookup[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");

  const [receiveOpen, setReceiveOpen] = useState(false);
  const [medicineId, setMedicineId] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("2027-12-31");
  const [quantity, setQuantity] = useState("50");
  const [purchasePriceEtb, setPurchasePriceEtb] = useState("90");

  // Adjustment dialog
  const [adjustBatch, setAdjustBatch] = useState<BatchItem | null>(null);
  const [adjustType, setAdjustType] = useState("DAMAGE");
  const [adjustQty, setAdjustQty] = useState("1");
  const [adjustReason, setAdjustReason] = useState("");

  // Movements dialog
  const [movementsOpen, setMovementsOpen] = useState(false);
  const [movements, setMovements] = useState<MovementItem[]>([]);

  const loadData = useCallback(async () => {
    if (!accessToken) return;
    try {
      const [medRes, branchRes] = await Promise.all([
        apiRequest<{ data: MedicineLookup[] }>("/api/v1/catalog/medicines?limit=100"),
        apiRequest<BranchLookup[]>("/api/v1/tenants/branches"),
      ]);
      setMedicines(medRes.data);
      setBranches(branchRes);

      const branchToUse = selectedBranchId || context?.activeBranchId || branchRes[0]?.id || "";
      if (branchToUse && !selectedBranchId) setSelectedBranchId(branchToUse);

      const batchUrl = branchToUse
        ? `/api/v1/inventory/batches?branchId=${branchToUse}`
        : "/api/v1/inventory/batches";
      const batchRes = await apiRequest<BatchItem[]>(batchUrl);
      setBatches(batchRes);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load batches");
    }
  }, [accessToken, context?.activeBranchId, selectedBranchId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const medMap = new Map(medicines.map((m) => [m.id, m]));

  async function handleReceiveBatch(e: React.FormEvent) {
    e.preventDefault();
    const targetBranch = selectedBranchId || branches[0]?.id;
    if (!targetBranch || !medicineId) {
      toast.error("Select a branch and medicine first");
      return;
    }

    try {
      await apiRequest("/api/v1/inventory/batches/receive", {
        method: "POST",
        body: JSON.stringify({
          branchId: targetBranch,
          medicineId,
          batchNumber,
          expiryDate,
          quantity: Number(quantity),
          purchasePriceEtb: Number(purchasePriceEtb),
          notes: "Opening / Manual stock batch receipt",
        }),
      });
      toast.success("Batch added to FEFO inventory");
      setReceiveOpen(false);
      setBatchNumber("");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to receive batch");
    }
  }

  async function handleAdjustSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustBatch) return;
    try {
      await apiRequest(`/api/v1/inventory/batches/${adjustBatch.id}/adjust`, {
        method: "POST",
        body: JSON.stringify({
          adjustmentType: adjustType,
          quantity: Number(adjustQty),
          reason: adjustReason,
        }),
      });
      toast.success("Stock adjustment recorded in audit ledger");
      setAdjustBatch(null);
      setAdjustReason("");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Adjustment failed");
    }
  }

  async function openMovements(batchId: string) {
    try {
      const rows = await apiRequest<MovementItem[]>(`/api/v1/inventory/batches/${batchId}/movements`);
      setMovements(rows);
      setMovementsOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load stock movements");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t(locale, "batchesTitle")}</h1>
          <p className="text-sm text-muted-foreground">
            {t(locale, "batchesSubtitle")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {branches.length > 0 && (
            <Select value={selectedBranchId} onValueChange={(v) => v && setSelectedBranchId(v)}>
              <SelectTrigger className="w-52">
                <SelectValue placeholder="Filter Branch" />
              </SelectTrigger>
              <SelectContent>
                {branches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Dialog open={receiveOpen} onOpenChange={setReceiveOpen}>
            <DialogTrigger asChild>
              <Button disabled={!accessToken}>
                <Plus className="mr-2 h-4 w-4" /> {t(locale, "receiveOpeningBatch")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <form onSubmit={handleReceiveBatch}>
                <DialogHeader>
                  <DialogTitle>Receive Medicine Batch</DialogTitle>
                  <DialogDescription>
                    Records opening stock (supplier deliveries flow via GRN in Phase 6).
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-3 py-4">
                  <div className="space-y-1.5">
                    <Label>Medicine *</Label>
                    <Select value={medicineId} onValueChange={(v) => v && setMedicineId(v)}>
                      <SelectTrigger><SelectValue placeholder="Choose medicine..." /></SelectTrigger>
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
                      <Label>Batch Number *</Label>
                      <Input required value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} placeholder="AMX-2611" />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Expiry Date *</Label>
                      <Input type="date" required value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Quantity *</Label>
                      <Input type="number" min="1" required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Unit Cost (ETB)</Label>
                      <Input type="number" step="0.01" min="0" required value={purchasePriceEtb} onChange={(e) => setPurchasePriceEtb(e.target.value)} />
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit">Save Batch</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Package className="h-4 w-4 text-emerald-600" />
            Active & Historical Batches ({batches.length})
          </CardTitle>
          <CardDescription>Earliest expiring batches appear at the top for FEFO visibility</CardDescription>
        </CardHeader>
        <CardContent>
          {!accessToken ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Please sign in to inspect inventory batches.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t(locale, "medicineCol")}</TableHead>
                  <TableHead>{t(locale, "batchCol")}</TableHead>
                  <TableHead>{t(locale, "expiryCol")}</TableHead>
                  <TableHead className="text-right">Available</TableHead>
                  <TableHead className="text-right">Reserved / Dmg</TableHead>
                  <TableHead className="text-right">Unit Cost</TableHead>
                  <TableHead>{t(locale, "status")}</TableHead>
                  <TableHead className="text-right">{t(locale, "actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batches.map((b) => {
                  const med = medMap.get(b.medicineId);
                  return (
                    <TableRow key={b.id}>
                      <TableCell>
                        <div className="font-medium">{med ? `${med.genericName} ${med.strength}` : b.medicineId.slice(0, 8)}</div>
                        <div className="text-xs text-muted-foreground">{med?.brandName || ""}</div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{b.batchNumber}</TableCell>
                      <TableCell className="text-xs">{formatDateByMode(b.expiryDate, calendarMode, locale)}</TableCell>
                      <TableCell className="text-right font-semibold">{b.quantityAvailable}</TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground">
                        {b.quantityReserved} / {b.quantityDamaged}
                      </TableCell>
                      <TableCell className="text-right text-xs">{formatEtb(b.purchasePriceEtb)}</TableCell>
                      <TableCell>
                        <Badge variant={b.status === "ACTIVE" ? "default" : "destructive"}>{b.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setAdjustBatch(b)} title="Adjust / Quarantine">
                            <ArrowUpDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => openMovements(b.id)} title="Movement Ledger">
                            <History className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Stock Adjustment Modal */}
      <Dialog open={!!adjustBatch} onOpenChange={(v) => !v && setAdjustBatch(null)}>
        <DialogContent>
          <form onSubmit={handleAdjustSubmit}>
            <DialogHeader>
              <DialogTitle>Controlled Stock Adjustment</DialogTitle>
              <DialogDescription>Batch: {adjustBatch?.batchNumber}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 py-4">
              <div className="space-y-1.5">
                <Label>Adjustment Type</Label>
                <Select value={adjustType} onValueChange={(v) => v && setAdjustType(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DAMAGE">Damaged Stock</SelectItem>
                    <SelectItem value="QUARANTINE">Quarantine Batch</SelectItem>
                    <SelectItem value="ADJUSTMENT_OUT">Audit Deduction</SelectItem>
                    <SelectItem value="ADJUSTMENT_IN">Audit Addition</SelectItem>
                    <SelectItem value="COUNT_VARIANCE">Stock Count Correction (+)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Quantity</Label>
                <Input type="number" min="1" required value={adjustQty} onChange={(e) => setAdjustQty(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Audit Reason (Mandatory)</Label>
                <Input required minLength={3} value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} placeholder="Broken blister pack during shelf audit" />
              </div>
            </div>
            <DialogFooter>
              <Button type="submit">Record Adjustment</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Immutable Ledger Modal */}
      <Dialog open={movementsOpen} onOpenChange={setMovementsOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Immutable Stock Movement Ledger</DialogTitle>
            <DialogDescription>Append-only audit trail for this batch</DialogDescription>
          </DialogHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Delta</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead>Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movements.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="font-mono text-xs">{m.movementType}</TableCell>
                  <TableCell className="text-right font-semibold">{m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}</TableCell>
                  <TableCell className="text-right">{m.balanceAfter}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{m.reason}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DialogContent>
      </Dialog>
    </div>
  );
}
