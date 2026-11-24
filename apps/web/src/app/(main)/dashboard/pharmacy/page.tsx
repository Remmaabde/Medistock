"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bot,
  Building2,
  CalendarClock,
  CheckCircle2,
  Pill,
  ScanBarcode,
  Settings,
  Sparkles,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api-client";
import { formatDateByMode, formatEtb, t } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface OrgDetails {
  id: string;
  name: string;
  branches: Array<{ id: string; code: string; name: string }>;
  taxConfigs: Array<{ id: string; code: string; name: string }>;
}

interface ReportOverview {
  totals: { orderCount: number; netSalesEtb: number; taxEtb: number };
}

interface ExpirySummary {
  expired: unknown[];
  critical30Days: unknown[];
}

export default function PharmacyDashboardPage() {
  const { accessToken, context, user, locale, calendarMode } = useSessionStore();
  const [org, setOrg] = useState<OrgDetails | null>(null);
  const [overview, setOverview] = useState<ReportOverview | null>(null);
  const [expiry, setExpiry] = useState<ExpirySummary | null>(null);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);

  // AI Copilot state
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [aiProvider, setAiProvider] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    if (!accessToken) {
      setOrg(null);
      return;
    }

    apiRequest<OrgDetails>("/api/v1/tenants/organizations/current")
      .then((res) => {
        setOrg(res);
        setNeedsBootstrap(false);
      })
      .catch(() => setNeedsBootstrap(true));

    apiRequest<ReportOverview>("/api/v1/reports/overview")
      .then(setOverview)
      .catch(() => undefined);

    apiRequest<ExpirySummary>("/api/v1/inventory/expiry-dashboard")
      .then(setExpiry)
      .catch(() => undefined);
  }, [accessToken, context?.tenantId]);

  async function handleAskAi(e: React.FormEvent) {
    e.preventDefault();
    if (!aiQuestion.trim()) return;
    setAiLoading(true);
    try {
      const res = await apiRequest<{ provider: string; answer: string }>(
        "/api/v1/reports/ai-assistant",
        {
          method: "POST",
          body: JSON.stringify({ question: aiQuestion, locale }),
        },
      );
      setAiAnswer(res.answer);
      setAiProvider(res.provider);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "AI Copilot unavailable");
    } finally {
      setAiLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t(locale, "commandCenter")}</h1>
          <p className="text-sm text-muted-foreground">
            {org
              ? `${org.name} · ${formatDateByMode(new Date(), calendarMode, locale)}`
              : "Multi-tenant Ethiopian Pharmacy Operations (ETB · FEFO · EFDA Audit Ready)"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/dashboard/catalog">
              <Pill className="mr-2 h-4 w-4" />
              {t(locale, "medicineCatalog")}
            </Link>
          </Button>
          <Button asChild>
            <Link href="/dashboard/pos">
              <ScanBarcode className="mr-2 h-4 w-4" />
              {t(locale, "posTerminal")}
            </Link>
          </Button>
        </div>
      </div>

      {!user && (
        <Alert>
          <Building2 className="h-4 w-4" />
          <AlertTitle>Connect to your live Pharmacy Workspace</AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <span>
              Sign in with your pharmacy account or register a new organization to manage branches, employees, and FEFO stock.
            </span>
            <div className="flex gap-2">
              <Button asChild size="sm" variant="outline"><Link href="/signin">{t(locale, "signIn")}</Link></Button>
              <Button asChild size="sm"><Link href="/signup">Register Pharmacy</Link></Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {user && needsBootstrap && (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Finish Organization Profile Setup</AlertTitle>
          <AlertDescription className="mt-2 flex items-center justify-between gap-3">
            <span>Initialize your Pharmacy Organization & Main Branch in Tenant Service.</span>
            <Button asChild size="sm"><Link href="/dashboard/settings">Initialize Organization</Link></Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Live KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t(locale, "todaySales")}</CardDescription>
            <CardTitle className="text-2xl text-emerald-600">
              {formatEtb(overview?.totals.netSalesEtb ?? 0)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {overview?.totals.orderCount ?? 0} completed POS order(s)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t(locale, "expiringSoon")}</CardDescription>
            <CardTitle className="text-2xl text-amber-600">
              {expiry?.critical30Days.length ?? 0} Batches
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Monitored by FEFO engine</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t(locale, "expiredBlocked")}</CardDescription>
            <CardTitle className="text-2xl text-destructive">
              {expiry?.expired.length ?? 0} Batches
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Physically blocked from POS sale</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t(locale, "activeBranches")}</CardDescription>
            <CardTitle className="text-2xl">{org?.branches.length ?? 0}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {org ? `${org.taxConfigs.length} tax rule(s) active` : "Sign in to view live branches"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Live AI Pharmacy Operations Copilot */}
      <Card className="border-emerald-600/25">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bot className="h-5 w-5 text-emerald-600" />
            {t(locale, "aiTitle")}
            {aiProvider && <Badge variant="outline" className="ml-auto font-mono text-[11px]">{aiProvider}</Badge>}
          </CardTitle>
          <CardDescription>{t(locale, "aiSubtitle")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleAskAi} className="flex flex-wrap gap-2">
            <Input
              value={aiQuestion}
              onChange={(e) => setAiQuestion(e.target.value)}
              placeholder={t(locale, "aiPlaceholder")}
              className="flex-1"
            />
            <Button type="submit" disabled={!accessToken || aiLoading}>
              <Sparkles className="mr-2 h-4 w-4" />
              {aiLoading ? "..." : t(locale, "aiAskButton")}
            </Button>
          </form>

          {aiAnswer && (
            <div className="whitespace-pre-line rounded-lg border bg-muted/40 p-4 text-sm leading-relaxed">
              {aiAnswer}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick Operations Grid */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-emerald-600" />
              {t(locale, "employees")}
            </CardTitle>
            <CardDescription>RBAC & branch-scoped staff accounts</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <Badge className="gap-1 bg-emerald-600"><CheckCircle2 className="h-3 w-3" /> Live</Badge>
            <Button asChild size="sm" variant="outline"><Link href="/dashboard/employees">{t(locale, "manageStaff")}</Link></Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Settings className="h-4 w-4 text-blue-600" />
              {t(locale, "settings")}
            </CardTitle>
            <CardDescription>Branches, EFDA license, VAT/Exempt rules</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <Badge className="gap-1 bg-emerald-600"><CheckCircle2 className="h-3 w-3" /> Live</Badge>
            <Button asChild size="sm" variant="outline"><Link href="/dashboard/settings">{t(locale, "openSettings")}</Link></Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="h-4 w-4 text-amber-600" />
              {t(locale, "reportsAudit")}
            </CardTitle>
            <CardDescription>Daily Z-Reports, SMS logs & RabbitMQ Audit Trail</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <Badge className="gap-1 bg-emerald-600"><CheckCircle2 className="h-3 w-3" /> Live</Badge>
            <Button asChild size="sm" variant="outline"><Link href="/dashboard/reports">{t(locale, "viewReports")}</Link></Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
