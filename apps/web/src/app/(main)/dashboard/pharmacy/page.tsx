"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Pill,
  ScanBarcode,
  Settings,
  Users,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiRequest } from "@/lib/api-client";
import { formatDateByMode, formatEtb, t } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface OrgDetails {
  id: string;
  name: string;
  tinNumber?: string | null;
  efdaLicenseNumber?: string | null;
  branches: Array<{ id: string; code: string; name: string; city?: string | null }>;
  taxConfigs: Array<{ id: string; code: string; name: string; ratePercent: string }>;
}

export default function PharmacyDashboardPage() {
  const { accessToken, context, user, locale, calendarMode } = useSessionStore();
  const [org, setOrg] = useState<OrgDetails | null>(null);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);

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
      .catch(() => {
        setNeedsBootstrap(true);
      });
  }, [accessToken, context?.tenantId]);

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
              <Button asChild size="sm" variant="outline">
                <Link href="/signin">Sign In</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/signup">Register Pharmacy</Link>
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {user && needsBootstrap && (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Finish Organization Profile Setup</AlertTitle>
          <AlertDescription className="mt-2 flex items-center justify-between gap-3">
            <span>
              Your user account is active, but your Pharmacy Organization & Main Branch have not been initialized in Tenant Service yet.
            </span>
            <Button asChild size="sm">
              <Link href="/dashboard/settings">Initialize Organization</Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t(locale, "todaySales")}</CardDescription>
            <CardTitle className="text-2xl">{formatEtb(0)}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Live POS activates in Phase 7 (Sales Service)</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t(locale, "expiringSoon")}</CardDescription>
            <CardTitle className="text-2xl text-amber-600">0 Batches</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">FEFO batch engine activates in Phase 5</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t(locale, "lowStockItems")}</CardDescription>
            <CardTitle className="text-2xl">0 SKUs</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Stock ledger alerts activate in Phases 5 & 8</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t(locale, "activeBranches")}</CardDescription>
            <CardTitle className="text-2xl">{org?.branches.length ?? 0}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {org ? `${org.taxConfigs.length} tax rule(s) configured` : "Sign in to view live branches"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Operations Grid */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-emerald-600" />
              Employees & RBAC (Live)
            </CardTitle>
            <CardDescription>
              Invite pharmacists, technicians, and cashiers with branch-restricted permissions.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <Badge variant="default" className="gap-1 bg-emerald-600">
              <CheckCircle2 className="h-3 w-3" /> Live API
            </Badge>
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/employees">Manage Staff</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Settings className="h-4 w-4 text-blue-600" />
              Branches & Tax Rules (Live)
            </CardTitle>
            <CardDescription>
              Manage Ethiopian branches (Sub-City/Woreda), EFDA licenses, and VAT/Exempt rules.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <Badge variant="default" className="gap-1 bg-emerald-600">
              <CheckCircle2 className="h-3 w-3" /> Live API
            </Badge>
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/settings">Open Settings</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="h-4 w-4 text-amber-600" />
              Next: Medicine Catalog & FEFO
            </CardTitle>
            <CardDescription>
              Phase 4 builds Medicine Catalog Service; Phase 5 builds Batches & FEFO Allocation.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <Badge variant="secondary">Next Sprint</Badge>
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/pos">Preview POS</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
