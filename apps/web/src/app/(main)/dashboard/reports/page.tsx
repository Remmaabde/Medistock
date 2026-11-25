"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, Bell, ChartBar, Download, FileSpreadsheet, ShieldAlert } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiRequest } from "@/lib/api-client";
import { formatDateByMode, formatEtb, t } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface OverviewResponse {
  totals: {
    orderCount: number;
    netSalesEtb: number;
    taxEtb: number;
    refundTotalEtb: number;
    cashTotalEtb: number;
    telebirrEtb: number;
    otherDigitalEtb: number;
  };
  dailySeries: Array<{
    summaryDate: string;
    orderCount: number;
    netSalesEtb: number;
    taxEtb: number;
    cashTotalEtb: number;
    telebirrEtb: number;
  }>;
}

interface AuditEntry {
  id: string;
  eventType: string;
  correlationId: string;
  summary: string;
  occurredAt: string;
}

interface EfdaRegisterRow {
  saleId: string;
  date: string;
  receiptNumber: string;
  rxSerial: string | null;
  patientName: string | null;
  patientIdOrPhone: string;
  prescriberName: string | null;
  prescriberLicense: string | null;
  drugAndStrength: string;
  scheduleClass: string;
  batchNumber: string;
  qtyDispensedBase: number;
  remainingBalance: number | null;
  dispenserName: string;
}

interface DeliveryLog {
  id: string;
  channel: string;
  recipient: string;
  provider: string;
  status: string;
  createdAt: string;
}

export default function ReportsPage() {
  const { accessToken, calendarMode, locale } = useSessionStore();
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryLog[]>([]);
  const [efdaRows, setEfdaRows] = useState<EfdaRegisterRow[]>([]);

  const loadReports = useCallback(async () => {
    if (!accessToken) return;
    const [ov, audit, deliv, efda] = await Promise.allSettled([
      apiRequest<OverviewResponse>("/api/v1/reports/overview"),
      apiRequest<AuditEntry[]>("/api/v1/reports/audit-trail"),
      apiRequest<DeliveryLog[]>("/api/v1/notifications/delivery-logs"),
      apiRequest<EfdaRegisterRow[]>("/api/v1/sales/efda-controlled-register"),
    ]);

    if (ov.status === "fulfilled") setOverview(ov.value);
    if (audit.status === "fulfilled") setAuditLogs(audit.value);
    if (deliv.status === "fulfilled") setDeliveries(deliv.value);
    if (efda.status === "fulfilled") setEfdaRows(efda.value);
  }, [accessToken]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t(locale, "reportsTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t(locale, "reportsSubtitle")}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t(locale, "netSalesLabel")}</CardDescription>
            <CardTitle className="text-2xl text-emerald-600">{formatEtb(overview?.totals.netSalesEtb ?? 0)}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">{overview?.totals.orderCount ?? 0} receipt(s)</CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t(locale, "cashVsTelebirr")}</CardDescription>
            <CardTitle className="text-lg">{formatEtb(overview?.totals.cashTotalEtb ?? 0)}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">Telebirr: {formatEtb(overview?.totals.telebirrEtb ?? 0)}</CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t(locale, "taxCollected")}</CardDescription>
            <CardTitle className="text-2xl">{formatEtb(overview?.totals.taxEtb ?? 0)}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">VAT / TOT</CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t(locale, "returnsRefunds")}</CardDescription>
            <CardTitle className="text-2xl text-destructive">{formatEtb(overview?.totals.refundTotalEtb ?? 0)}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">Returns</CardContent>
        </Card>
      </div>

      <Tabs defaultValue="charts" className="space-y-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="charts" className="gap-1.5">
            <ChartBar className="h-4 w-4" /> {t(locale, "tabRevenue")}
          </TabsTrigger>
          <TabsTrigger value="efda" className="gap-1.5">
            <ShieldAlert className="h-4 w-4 text-destructive" /> {t(locale, "tabEfda")} ({efdaRows.length})
          </TabsTrigger>
          <TabsTrigger value="audit" className="gap-1.5">
            <Activity className="h-4 w-4" /> {t(locale, "tabAudit")} ({auditLogs.length})
          </TabsTrigger>
          <TabsTrigger value="deliveries" className="gap-1.5">
            <Bell className="h-4 w-4" /> {t(locale, "tabDeliveries")} ({deliveries.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="charts">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                {t(locale, "dailyTrend")}
              </CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              {overview && overview.dailySeries.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview.dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="summaryDate" fontSize={12} />
                    <YAxis fontSize={12} />
                    <Tooltip />
                    <Bar dataKey="netSalesEtb" name="Net Sales (ETB)" fill="#059669" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="telebirrEtb" name="Telebirr (ETB)" fill="#0284c7" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  No sales chart data yet.
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="efda">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">{t(locale, "tabEfda")}</CardTitle>
                <CardDescription>Verify retention rules with your licensed Ethiopian pharmacist.</CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={efdaRows.length === 0}
                onClick={() => {
                  const header = "Date,Rx Serial,Patient Name,Patient ID/Phone,Prescriber,Prescriber License,Drug & Strength,Schedule,Batch No,Qty Dispensed,Remaining Balance,Dispenser\n";
                  const csv = efdaRows.map((r) => [r.date.slice(0, 10), r.rxSerial ?? "", r.patientName ?? "", r.patientIdOrPhone, r.prescriberName ?? "", r.prescriberLicense ?? "", r.drugAndStrength, r.scheduleClass, r.batchNumber, r.qtyDispensedBase, r.remainingBalance ?? "", r.dispenserName].map((v) => `"${String(v)}"`).join(",")).join("\n");
                  const blob = new Blob([header + csv], { type: "text/csv" });
                  const u = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = u;
                  a.download = "efda-controlled-register.csv";
                  a.click();
                  URL.revokeObjectURL(u);
                }}
              >
                <Download className="mr-1.5 h-4 w-4" /> {t(locale, "exportCsv")}
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t(locale, "dateCol")} / Rx</TableHead>
                    <TableHead>Patient &amp; ID</TableHead>
                    <TableHead>Prescriber</TableHead>
                    <TableHead>{t(locale, "medicineCol")} &amp; {t(locale, "batchCol")}</TableHead>
                    <TableHead className="text-right">{t(locale, "qtyCol")} / Bal</TableHead>
                    <TableHead>Dispenser</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {efdaRows.map((r, i) => (
                    <TableRow key={`${r.saleId}-${i}`}>
                      <TableCell className="text-xs">
                        <div>{formatDateByMode(r.date, calendarMode, locale)}</div>
                        <div className="font-mono">{r.rxSerial}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{r.patientName}</div>
                        <div className="text-muted-foreground">{r.patientIdOrPhone}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div>{r.prescriberName}</div>
                        <div className="font-mono text-muted-foreground">{r.prescriberLicense}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{r.drugAndStrength}</div>
                        <div className="font-mono text-muted-foreground">{r.batchNumber} ({r.scheduleClass})</div>
                      </TableCell>
                      <TableCell className="text-right text-xs"><strong>-{r.qtyDispensedBase}</strong> / {r.remainingBalance ?? "-"}</TableCell>
                      <TableCell className="text-xs">{r.dispenserName}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t(locale, "dateCol")}</TableHead>
                    <TableHead>Event</TableHead>
                    <TableHead>Summary</TableHead>
                    <TableHead>Correlation ID</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditLogs.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell className="text-xs">{formatDateByMode(entry.occurredAt, calendarMode, locale)}</TableCell>
                      <TableCell><Badge variant="outline" className="font-mono text-xs">{entry.eventType}</Badge></TableCell>
                      <TableCell className="max-w-md truncate text-xs">{entry.summary}</TableCell>
                      <TableCell className="font-mono text-[11px] text-muted-foreground">{entry.correlationId.slice(0, 12)}...</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="deliveries">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Channel</TableHead>
                    <TableHead>Recipient</TableHead>
                    <TableHead>Provider</TableHead>
                    <TableHead>{t(locale, "status")}</TableHead>
                    <TableHead>{t(locale, "dateCol")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {deliveries.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell><Badge variant="secondary">{d.channel}</Badge></TableCell>
                      <TableCell className="font-mono text-xs">{d.recipient}</TableCell>
                      <TableCell className="text-xs">{d.provider}</TableCell>
                      <TableCell><Badge variant={d.status === "SENT" ? "default" : d.status === "FAILED" ? "destructive" : "outline"}>{d.status}</Badge></TableCell>
                      <TableCell className="text-xs">{formatDateByMode(d.createdAt, calendarMode, locale)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
