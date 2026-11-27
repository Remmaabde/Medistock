"use client";

import { useCallback, useEffect, useState } from "react";
import { ReceiptText, RotateCcw } from "lucide-react";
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
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiRequest } from "@/lib/api-client";
import { formatDateByMode, formatEtb, t } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface SaleRecord {
  id: string;
  receiptNumber: string;
  paymentMethod: string;
  totalEtb: number;
  status: string;
  createdAt: string;
  items: Array<{
    id: string;
    medicineName: string;
    quantity: number;
    batchAllocations: Array<{ batchId: string; batchNumber: string; quantity: number }>;
  }>;
}

export default function SalesHistoryPage() {
  const { accessToken, calendarMode, locale } = useSessionStore();
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [returnTarget, setReturnTarget] = useState<SaleRecord | null>(null);
  const [returnQty, setReturnQty] = useState("1");
  const [returnCondition, setReturnCondition] = useState<"RESELLABLE" | "DAMAGED">("RESELLABLE");
  const [returnReason, setReturnReason] = useState("");

  const loadSales = useCallback(async () => {
    if (!accessToken) return;
    try {
      const data = await apiRequest<SaleRecord[]>("/api/v1/sales");
      setSales(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load sales history");
    }
  }, [accessToken]);

  useEffect(() => {
    void loadSales();
  }, [loadSales]);

  async function handleReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!returnTarget) return;
    const firstItem = returnTarget.items[0];
    const firstBatch = firstItem?.batchAllocations[0];
    if (!firstItem || !firstBatch) {
      toast.error("No batch allocation found to restock");
      return;
    }

    try {
      await apiRequest(`/api/v1/sales/${returnTarget.id}/returns`, {
        method: "POST",
        body: JSON.stringify({
          reason: returnReason,
          refundMethod: returnTarget.paymentMethod,
          items: [
            {
              saleItemId: firstItem.id,
              batchId: firstBatch.batchId,
              quantityReturned: Number(returnQty),
              condition: returnCondition,
            },
          ],
        }),
      });
      toast.success("Return processed & inventory updated");
      setReturnTarget(null);
      setReturnReason("");
      await loadSales();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Return failed");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t(locale, "salesTitle")}</h1>
        <p className="text-sm text-muted-foreground">
          {t(locale, "salesSubtitle")}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ReceiptText className="h-4 w-4 text-emerald-600" />
            Recent Receipts ({sales.length})
          </CardTitle>
          <CardDescription>FEFO batch allocations are preserved on every receipt</CardDescription>
        </CardHeader>
        <CardContent>
          {!accessToken ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Please sign in to view sales history.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Receipt #</TableHead>
                  <TableHead>{t(locale, "dateCol")}</TableHead>
                  <TableHead>Items & Batches</TableHead>
                  <TableHead>{t(locale, "paymentCol")}</TableHead>
                  <TableHead>{t(locale, "status")}</TableHead>
                  <TableHead className="text-right">{t(locale, "totalCol")}</TableHead>
                  <TableHead className="text-right">{t(locale, "actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sales.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-mono text-xs">{s.receiptNumber}</TableCell>
                    <TableCell className="text-xs">{formatDateByMode(s.createdAt, calendarMode, locale)}</TableCell>
                    <TableCell className="text-xs">
                      {s.items.map((i) => `${i.medicineName} (×${i.quantity})`).join(", ")}
                    </TableCell>
                    <TableCell><Badge variant="outline">{s.paymentMethod}</Badge></TableCell>
                    <TableCell><Badge variant={s.status === "COMPLETED" ? "default" : "secondary"}>{s.status}</Badge></TableCell>
                    <TableCell className="text-right font-semibold">{formatEtb(s.totalEtb)}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost" onClick={() => setReturnTarget(s)}>
                        <RotateCcw className="mr-1 h-3.5 w-3.5" /> Return
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!returnTarget} onOpenChange={(v) => !v && setReturnTarget(null)}>
        <DialogContent>
          <form onSubmit={handleReturn}>
            <DialogHeader>
              <DialogTitle>Process Sale Return</DialogTitle>
              <DialogDescription>Receipt: {returnTarget?.receiptNumber}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 py-4">
              <div className="space-y-1.5">
                <Label>Quantity Returned</Label>
                <Input type="number" min="1" required value={returnQty} onChange={(e) => setReturnQty(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Returned Item Condition</Label>
                <Select value={returnCondition} onValueChange={(v) => v && setReturnCondition(v as "RESELLABLE" | "DAMAGED")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="RESELLABLE">Resellable (Unopened → Restock)</SelectItem>
                    <SelectItem value="DAMAGED">Damaged / Opened (Quarantine)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Return Reason *</Label>
                <Input required minLength={3} value={returnReason} onChange={(e) => setReturnReason(e.target.value)} placeholder="Unopened pack returned same day" />
              </div>
            </div>
            <DialogFooter><Button type="submit">Process Return</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
