"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Download, FileSpreadsheet, Printer } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiRequest } from "@/lib/api-client";
import { formatDateByMode, formatEtb, t } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface InsurerGroup {
  payerOrgName: string;
  claimCount: number;
  unpaidCount: number;
  totalClaimEtb: number;
  unpaidEtb: number;
  settledEtb: number;
}

interface ClaimRow {
  id: string;
  receiptNumber: string;
  paymentMethod: string;
  payerOrgName: string;
  memberInsuranceId: string | null;
  patientName: string | null;
  coveragePercent: number | null;
  totalEtb: number;
  insurerAmountEtb: number;
  patientCopayEtb: number;
  claimStatus: string;
  settlementReference: string | null;
  createdAt: string;
}

export default function ClaimsLedgerPage() {
  const { accessToken, calendarMode, locale } = useSessionStore();
  const [groups, setGroups] = useState<InsurerGroup[]>([]);
  const [claims, setClaims] = useState<ClaimRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [payerFilter, setPayerFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [settleOpen, setSettleOpen] = useState(false);
  const [settlementRef, setSettlementRef] = useState("");

  const loadClaims = useCallback(async () => {
    if (!accessToken) return;
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (payerFilter.trim()) params.set("payer", payerFilter.trim());
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    const qs = params.toString();

    try {
      const res = await apiRequest<{ insurerGroups: InsurerGroup[]; claims: ClaimRow[] }>(
        `/api/v1/sales/claims${qs ? `?${qs}` : ""}`,
      );
      setGroups(res.insurerGroups);
      setClaims(res.claims);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load claims");
    }
  }, [accessToken, statusFilter, payerFilter, fromDate, toDate]);

  useEffect(() => {
    void loadClaims();
  }, [loadClaims]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function exportCsv() {
    const header = "Date,Receipt,Method,Insurer,Member ID,Patient,Coverage %,Total ETB,Insurer Claim ETB,Copay ETB,Status,Settlement Ref\n";
    const rows = claims
      .map((c) =>
        [
          c.createdAt.slice(0, 10),
          c.receiptNumber,
          c.paymentMethod,
          `"${c.payerOrgName}"`,
          c.memberInsuranceId ?? "",
          `"${c.patientName ?? ""}"`,
          c.coveragePercent ?? 0,
          c.totalEtb.toFixed(2),
          c.insurerAmountEtb.toFixed(2),
          c.patientCopayEtb.toFixed(2),
          c.claimStatus,
          c.settlementReference ?? "",
        ].join(","),
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cbhi-claims-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSettle(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ settledCount: number; settledTotalEtb: number }>(
        "/api/v1/sales/claims/settle",
        {
          method: "POST",
          body: JSON.stringify({ saleIds: selectedIds, settlementReference: settlementRef }),
        },
      );
      toast.success(`Settled ${res.settledCount} claim(s) totaling ${formatEtb(res.settledTotalEtb)}`);
      setSettleOpen(false);
      setSettlementRef("");
      setSelectedIds([]);
      await loadClaims();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Settlement failed");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t(locale, "claimsTitle")}</h1>
          <p className="text-sm text-muted-foreground">{t(locale, "claimsSubtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportCsv} disabled={claims.length === 0}>
            <Download className="mr-2 h-4 w-4" /> {t(locale, "exportCsv")}
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="mr-2 h-4 w-4" /> {t(locale, "printStatement")}
          </Button>
          <Button disabled={selectedIds.length === 0} onClick={() => setSettleOpen(true)}>
            <CheckCircle2 className="mr-2 h-4 w-4" /> {t(locale, "markSettled")} ({selectedIds.length})
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {groups.map((g) => (
          <Card key={g.payerOrgName}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{g.payerOrgName}</CardTitle>
              <CardDescription>{g.claimCount} claim(s) · {g.unpaidCount} unpaid</CardDescription>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Unpaid Due:</span>
                <strong className="text-amber-600">{formatEtb(g.unpaidEtb)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Settled:</span>
                <span className="text-emerald-600">{formatEtb(g.settledEtb)}</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            {t(locale, "claimLineItems")} ({claims.length})
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            <Input className="w-44" placeholder={t(locale, "search")} value={payerFilter} onChange={(e) => setPayerFilter(e.target.value)} />
            <Input type="date" className="w-36" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            <Input type="date" className="w-36" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            <Select value={statusFilter} onValueChange={(v) => v && setStatusFilter(v)}>
              <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All</SelectItem>
                <SelectItem value="UNPAID">Unpaid</SelectItem>
                <SelectItem value="SETTLED">Settled</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10" />
                <TableHead>{t(locale, "dateCol")}</TableHead>
                <TableHead>{t(locale, "insurerCol")}</TableHead>
                <TableHead>{t(locale, "memberCol")}</TableHead>
                <TableHead className="text-right">{t(locale, "insurerClaimCol")}</TableHead>
                <TableHead className="text-right">{t(locale, "copayCol")}</TableHead>
                <TableHead>{t(locale, "status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {claims.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    {c.claimStatus === "UNPAID" && (
                      <input type="checkbox" checked={selectedIds.includes(c.id)} onChange={() => toggleSelect(c.id)} />
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="font-mono font-medium">{c.receiptNumber}</div>
                    <div className="text-muted-foreground">{formatDateByMode(c.createdAt, calendarMode, locale)}</div>
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="font-medium">{c.payerOrgName}</div>
                    <Badge variant="outline" className="text-[10px]">{c.paymentMethod} ({c.coveragePercent}%)</Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="font-mono">{c.memberInsuranceId}</div>
                    <div className="text-muted-foreground">{c.patientName || "-"}</div>
                  </TableCell>
                  <TableCell className="text-right font-semibold text-emerald-600">{formatEtb(c.insurerAmountEtb)}</TableCell>
                  <TableCell className="text-right text-xs">{formatEtb(c.patientCopayEtb)}</TableCell>
                  <TableCell>
                    <Badge variant={c.claimStatus === "SETTLED" ? "default" : "secondary"}>{c.claimStatus}</Badge>
                    {c.settlementReference && <div className="font-mono text-[10px] text-muted-foreground">{c.settlementReference}</div>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={settleOpen} onOpenChange={setSettleOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleSettle}>
            <DialogHeader><DialogTitle>{t(locale, "markSettled")}</DialogTitle></DialogHeader>
            <div className="space-y-3 py-4">
              <Label>Bank Deposit / Treasury Reference *</Label>
              <Input required minLength={2} value={settlementRef} onChange={(e) => setSettlementRef(e.target.value)} placeholder="CBE-TT-2026-99102" />
            </div>
            <DialogFooter><Button type="submit">{t(locale, "save")} ({selectedIds.length})</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
