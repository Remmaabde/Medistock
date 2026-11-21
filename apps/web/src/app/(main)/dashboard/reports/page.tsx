"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, Bell, ChartBar, FileSpreadsheet } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiRequest } from "@/lib/api-client";
import { formatDateByMode, formatEtb } from "@/lib/ethiopia";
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

  const loadReports = useCallback(async () => {
    if (!accessToken) return;
    try {
      const [ov, audit, deliv] = await Promise.all([
        apiRequest<OverviewResponse>("/api/v1/reports/overview"),
        apiRequest<AuditEntry[]>("/api/v1/reports/audit-trail"),
        apiRequest<DeliveryLog[]>("/api/v1/notifications/delivery-logs"),
      ]);
      setOverview(ov);
      setAuditLogs(audit);
      setDeliveries(deliv);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load reports");
    }
  }, [accessToken]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Financial Z-Reports, Tax & Audit Trail</h1>
        <p className="text-sm text-muted-foreground">
          Real-time CQRS projections fed asynchronously via RabbitMQ domain events (`reporting-service`).
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Net Sales (ETB)</CardDescription>
            <CardTitle className="text-2xl text-emerald-600">
              {formatEtb(overview?.totals.netSalesEtb ?? 0)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {overview?.totals.orderCount ?? 0} completed receipt(s)
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Cash vs Telebirr</CardDescription>
            <CardTitle className="text-lg">
              {formatEtb(overview?.totals.cashTotalEtb ?? 0)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Telebirr: {formatEtb(overview?.totals.telebirrEtb ?? 0)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tax Collected (VAT/TOT)</CardDescription>
            <CardTitle className="text-2xl">{formatEtb(overview?.totals.taxEtb ?? 0)}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">Configurable tenant tax rules</CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Returns / Refunds</CardDescription>
            <CardTitle className="text-2xl text-destructive">
              {formatEtb(overview?.totals.refundTotalEtb ?? 0)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">Controlled return deductions</CardContent>
        </Card>
      </div>

      <Tabs defaultValue="charts" className="space-y-4">
        <TabsList>
          <TabsTrigger value="charts" className="gap-1.5">
            <ChartBar className="h-4 w-4" /> Revenue & Z-Report
          </TabsTrigger>
          <TabsTrigger value="audit" className="gap-1.5">
            <Activity className="h-4 w-4" /> Cross-Service Audit Trail ({auditLogs.length})
          </TabsTrigger>
          <TabsTrigger value="deliveries" className="gap-1.5">
            <Bell className="h-4 w-4" /> SMS & Email Delivery Logs ({deliveries.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="charts" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                Daily ETB Sales Trend
              </CardTitle>
              <CardDescription>Grouped by Ethiopian local date (Africa/Addis_Ababa)</CardDescription>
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
                  Complete a POS sale to see live RabbitMQ-projected revenue charts here.
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Domain Event</TableHead>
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
                    <TableHead>Status</TableHead>
                    <TableHead>Time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {deliveries.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell><Badge variant="secondary">{d.channel}</Badge></TableCell>
                      <TableCell className="font-mono text-xs">{d.recipient}</TableCell>
                      <TableCell className="text-xs">{d.provider}</TableCell>
                      <TableCell>
                        <Badge variant={d.status === "SENT" ? "default" : d.status === "FAILED" ? "destructive" : "outline"}>
                          {d.status}
                        </Badge>
                      </TableCell>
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
