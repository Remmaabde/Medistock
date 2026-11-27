"use client";

import { useCallback, useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiRequest } from "@/lib/api-client";
import { formatDateByMode, t } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface BatchRow {
  id: string;
  medicineId: string;
  batchNumber: string;
  expiryDate: string;
  quantityAvailable: number;
  status: string;
}

interface BranchRow {
  id: string;
  name: string;
}

interface MedRow {
  id: string;
  genericName: string;
  strength: string;
}

export default function StockCountPage() {
  const { accessToken, context, calendarMode, locale } = useSessionStore();
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [branchId, setBranchId] = useState("");
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [meds, setMeds] = useState<MedRow[]>([]);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");

  const loadAll = useCallback(async () => {
    if (!accessToken) return;
    try {
      const [brRes, mRes] = await Promise.all([
        apiRequest<BranchRow[]>("/api/v1/tenants/branches"),
        apiRequest<{ data: MedRow[] }>("/api/v1/catalog/medicines?limit=100"),
      ]);
      setBranches(brRes);
      setMeds(mRes.data);
      const activeBr = branchId || context?.activeBranchId || brRes[0]?.id || "";
      if (activeBr && !branchId) setBranchId(activeBr);
      if (activeBr) {
        const bRows = await apiRequest<BatchRow[]>(`/api/v1/inventory/batches?branchId=${activeBr}&status=ACTIVE`);
        setBatches(bRows);
        const initCounts: Record<string, string> = {};
        for (const b of bRows) initCounts[b.id] = String(b.quantityAvailable);
        setCounts(initCounts);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load batches");
    }
  }, [accessToken, branchId, context?.activeBranchId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const medMap = new Map(meds.map((m) => [m.id, `${m.genericName} ${m.strength}`]));

  async function handleSubmit() {
    if (!branchId || batches.length === 0) return;
    try {
      const res = await apiRequest<{ countRef: string }>("/api/v1/inventory/stock-counts", {
        method: "POST",
        body: JSON.stringify({
          branchId,
          notes: notes || undefined,
          items: batches.map((b) => ({
            batchId: b.id,
            countedQty: Number(counts[b.id] ?? b.quantityAvailable),
          })),
        }),
      });
      toast.success(`Stock count ${res.countRef} reconciled in immutable ledger!`);
      setNotes("");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reconciliation failed");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t(locale, "stockCountTitle")}</h1>
          <p className="text-sm text-muted-foreground">{t(locale, "stockCountSubtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          {branches.length > 0 && (
            <Select value={branchId} onValueChange={(v) => v && setBranchId(v)}>
              <SelectTrigger className="w-48"><SelectValue placeholder="Branch" /></SelectTrigger>
              <SelectContent>
                {branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Button onClick={handleSubmit} disabled={!accessToken || batches.length === 0}>
            <ClipboardCheck className="mr-2 h-4 w-4" /> {t(locale, "submitCount")}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="text-base">{t(locale, "stockCount")}</CardTitle>
            <CardDescription>Enter physical shelf count in base units (tablets/capsules/vials)</CardDescription>
          </div>
          <Input className="max-w-xs" placeholder="Audit note (e.g. Monthly Nov count)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t(locale, "medicineCol")}</TableHead>
                <TableHead>{t(locale, "batchCol")}</TableHead>
                <TableHead>{t(locale, "expiryCol")}</TableHead>
                <TableHead className="text-right">System Qty</TableHead>
                <TableHead className="w-32 text-right">Counted Qty</TableHead>
                <TableHead className="text-right">Variance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {batches.map((b) => {
                const counted = Number(counts[b.id] ?? b.quantityAvailable);
                const variance = counted - b.quantityAvailable;
                return (
                  <TableRow key={b.id}>
                    <TableCell className="font-medium">{medMap.get(b.medicineId) ?? b.medicineId.slice(0, 8)}</TableCell>
                    <TableCell className="font-mono text-xs">{b.batchNumber}</TableCell>
                    <TableCell className="text-xs">{formatDateByMode(b.expiryDate, calendarMode, locale)}</TableCell>
                    <TableCell className="text-right">{b.quantityAvailable}</TableCell>
                    <TableCell className="text-right">
                      <Input
                        type="number"
                        min="0"
                        className="h-8 text-right"
                        value={counts[b.id] ?? String(b.quantityAvailable)}
                        onChange={(e) => setCounts((prev) => ({ ...prev, [b.id]: e.target.value }))}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge variant={variance === 0 ? "outline" : variance < 0 ? "destructive" : "default"}>
                        {variance > 0 ? `+${variance}` : variance}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
