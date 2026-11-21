"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertOctagon, CalendarClock, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiRequest } from "@/lib/api-client";
import { formatDateByMode } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface BatchRow {
  id: string;
  batchNumber: string;
  medicineId: string;
  expiryDate: string;
  quantityAvailable: number;
  status: string;
  quarantineReason?: string | null;
}

interface ExpiryDashboardData {
  expired: BatchRow[];
  critical30Days: BatchRow[];
  warning90Days: BatchRow[];
  quarantinedOrRecalled: BatchRow[];
}

export default function ExpiryWatchPage() {
  const { accessToken, calendarMode, locale } = useSessionStore();
  const [data, setData] = useState<ExpiryDashboardData | null>(null);

  // Recall form
  const [batchNumber, setBatchNumber] = useState("");
  const [efdaReference, setEfdaReference] = useState("");
  const [reason, setReason] = useState("");

  const loadDashboard = useCallback(async () => {
    if (!accessToken) return;
    try {
      const res = await apiRequest<ExpiryDashboardData>("/api/v1/inventory/expiry-dashboard");
      setData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load expiry watch");
    }
  }, [accessToken]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function handleRecall(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ affectedBatchCount: number; totalQuarantinedQty: number }>(
        "/api/v1/inventory/recalls",
        {
          method: "POST",
          body: JSON.stringify({
            batchNumber,
            efdaReference: efdaReference || undefined,
            reason,
          }),
        },
      );
      toast.success(
        `Recall locked ${res.affectedBatchCount} batch(es) (${res.totalQuarantinedQty} units quarantined across all branches)`,
      );
      setBatchNumber("");
      setEfdaReference("");
      setReason("");
      await loadDashboard();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Recall failed");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Expiry & Medicine Recall Watch</h1>
        <p className="text-sm text-muted-foreground">
          Expired, quarantined, and recalled batches are blocked automatically from FEFO POS allocation.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Expired (Blocked)</CardDescription>
            <CardTitle className="text-2xl text-destructive">{data?.expired.length ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Critical (≤ 30 Days)</CardDescription>
            <CardTitle className="text-2xl text-amber-600">{data?.critical30Days.length ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Warning (31–90 Days)</CardDescription>
            <CardTitle className="text-2xl text-blue-600">{data?.warning90Days.length ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Quarantined / Recalled</CardDescription>
            <CardTitle className="text-2xl">{data?.quarantinedOrRecalled.length ?? 0}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-destructive">
            <ShieldAlert className="h-4 w-4" />
            Issue Instant Medicine Batch Recall (All Branches)
          </CardTitle>
          <CardDescription>
            Locks every matching batch number across all branches of your organization immediately.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleRecall} className="grid gap-3 md:grid-cols-4">
            <div className="space-y-1">
              <Label>Batch Number *</Label>
              <Input required placeholder="e.g. AMX-2611" value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>EFDA Alert Reference</Label>
              <Input placeholder="EFDA-REC-2026-01" value={efdaReference} onChange={(e) => setEfdaReference(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Recall Reason *</Label>
              <Input required minLength={5} placeholder="Quality defect / recall notice" value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
            <div className="flex items-end">
              <Button type="submit" variant="destructive" className="w-full" disabled={!accessToken}>
                <AlertOctagon className="mr-2 h-4 w-4" /> Quarantine Recall
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="h-4 w-4 text-amber-600" />
            Batches Requiring Attention
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Bucket</TableHead>
                <TableHead>Batch #</TableHead>
                <TableHead>Expiry Date</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead>Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[
                ...(data?.expired.map((b) => ({ ...b, bucket: "EXPIRED" })) ?? []),
                ...(data?.critical30Days.map((b) => ({ ...b, bucket: "CRITICAL ≤30d" })) ?? []),
                ...(data?.warning90Days.map((b) => ({ ...b, bucket: "WARNING ≤90d" })) ?? []),
                ...(data?.quarantinedOrRecalled.map((b) => ({ ...b, bucket: b.status })) ?? []),
              ].map((b) => (
                <TableRow key={b.id}>
                  <TableCell>
                    <Badge variant={b.bucket === "EXPIRED" || b.bucket === "RECALLED" ? "destructive" : "secondary"}>
                      {b.bucket}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{b.batchNumber}</TableCell>
                  <TableCell className="text-xs">{formatDateByMode(b.expiryDate, calendarMode, locale)}</TableCell>
                  <TableCell className="text-right font-medium">{b.quantityAvailable}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{b.quarantineReason || "-"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
