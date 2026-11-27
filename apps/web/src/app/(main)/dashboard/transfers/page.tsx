"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeftRight, CheckCircle2, Plus } from "lucide-react";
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
import { formatDateByMode, t } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface TransferItem {
  id: string;
  transferNumber: string;
  sourceBranchId: string;
  destinationBranchId: string;
  medicineId: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  status: string;
  createdAt: string;
}

interface BatchItem {
  id: string;
  branchId: string;
  medicineId: string;
  batchNumber: string;
  quantityAvailable: number;
  status: string;
}

interface BranchItem {
  id: string;
  name: string;
}

interface MedItem {
  id: string;
  genericName: string;
  strength: string;
}

export default function BranchTransfersPage() {
  const { accessToken, calendarMode, locale } = useSessionStore();
  const [transfers, setTransfers] = useState<TransferItem[]>([]);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [medicines, setMedicines] = useState<MedItem[]>([]);

  const [open, setOpen] = useState(false);
  const [sourceBatchId, setSourceBatchId] = useState("");
  const [destBranchId, setDestBranchId] = useState("");
  const [qty, setQty] = useState("5");
  const [notes, setNotes] = useState("");

  const loadAll = useCallback(async () => {
    if (!accessToken) return;
    try {
      const [trRes, bRes, brRes, mRes] = await Promise.all([
        apiRequest<TransferItem[]>("/api/v1/inventory/transfers"),
        apiRequest<BatchItem[]>("/api/v1/inventory/batches?status=ACTIVE"),
        apiRequest<BranchItem[]>("/api/v1/tenants/branches"),
        apiRequest<{ data: MedItem[] }>("/api/v1/catalog/medicines?limit=100"),
      ]);
      setTransfers(trRes);
      setBatches(bRes.filter((b) => b.quantityAvailable > 0));
      setBranches(brRes);
      setMedicines(mRes.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load transfers");
    }
  }, [accessToken]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const branchMap = new Map(branches.map((b) => [b.id, b.name]));
  const medMap = new Map(medicines.map((m) => [m.id, `${m.genericName} ${m.strength}`]));

  async function handleInitiate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/api/v1/inventory/transfers", {
        method: "POST",
        body: JSON.stringify({
          sourceBatchId,
          destinationBranchId: destBranchId,
          quantity: Number(qty),
          notes: notes || undefined,
        }),
      });
      toast.success("Stock dispatched IN_TRANSIT to destination branch");
      setOpen(false);
      setNotes("");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Transfer failed");
    }
  }

  async function handleReceive(id: string) {
    try {
      await apiRequest(`/api/v1/inventory/transfers/${id}/receive`, { method: "POST" });
      toast.success("Transfer received into destination branch FEFO inventory!");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Confirm receipt failed");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t(locale, "transfersTitle")}</h1>
          <p className="text-sm text-muted-foreground">{t(locale, "transfersSubtitle")}</p>
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button disabled={!accessToken || branches.length < 2}>
              <Plus className="mr-2 h-4 w-4" /> {t(locale, "newTransfer")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <form onSubmit={handleInitiate}>
              <DialogHeader>
                <DialogTitle>{t(locale, "newTransfer")}</DialogTitle>
                <DialogDescription>
                  Deducts from source branch immediately and puts stock IN_TRANSIT until received.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 py-4">
                <div className="space-y-1.5">
                  <Label>Source Batch *</Label>
                  <Select value={sourceBatchId} onValueChange={(v) => v && setSourceBatchId(v)}>
                    <SelectTrigger className="w-full"><SelectValue placeholder="Choose active batch..." /></SelectTrigger>
                    <SelectContent>
                      {batches.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {branchMap.get(b.branchId) ?? "Branch"} · {medMap.get(b.medicineId) ?? b.medicineId.slice(0, 6)} · {b.batchNumber} (Avail: {b.quantityAvailable})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Destination Branch *</Label>
                  <Select value={destBranchId} onValueChange={(v) => v && setDestBranchId(v)}>
                    <SelectTrigger className="w-full"><SelectValue placeholder="Choose receiving branch..." /></SelectTrigger>
                    <SelectContent>
                      {branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Quantity *</Label>
                  <Input type="number" min="1" required value={qty} onChange={(e) => setQty(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Notes (Optional)</Label>
                  <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Rebalancing near-expiry stock" />
                </div>
              </div>
              <DialogFooter><Button type="submit">{t(locale, "save")}</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ArrowLeftRight className="h-4 w-4 text-emerald-600" />
            Branch Transfers ({transfers.length})
          </CardTitle>
          <CardDescription>Create at least 2 branches in Settings to transfer stock between branches.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Transfer #</TableHead>
                <TableHead>Medicine & Batch</TableHead>
                <TableHead>From → To</TableHead>
                <TableHead>Expiry</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead>{t(locale, "status")}</TableHead>
                <TableHead className="text-right">{t(locale, "actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transfers.map((tr) => (
                <TableRow key={tr.id}>
                  <TableCell className="font-mono text-xs">{tr.transferNumber}</TableCell>
                  <TableCell className="text-xs">
                    <div className="font-medium">{medMap.get(tr.medicineId) ?? tr.medicineId.slice(0, 8)}</div>
                    <div className="font-mono text-muted-foreground">{tr.batchNumber}</div>
                  </TableCell>
                  <TableCell className="text-xs">
                    {branchMap.get(tr.sourceBranchId) ?? "Source"} → {branchMap.get(tr.destinationBranchId) ?? "Dest"}
                  </TableCell>
                  <TableCell className="text-xs">{formatDateByMode(tr.expiryDate, calendarMode, locale)}</TableCell>
                  <TableCell className="text-right font-semibold">{tr.quantity}</TableCell>
                  <TableCell>
                    <Badge variant={tr.status === "RECEIVED" ? "default" : "secondary"}>{tr.status}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {tr.status === "IN_TRANSIT" && (
                      <Button size="sm" onClick={() => handleReceive(tr.id)}>
                        <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> {t(locale, "confirmReceipt")}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
