"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, CalendarDays, Globe, LogIn, LogOut, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiRequest } from "@/lib/api-client";
import { formatDateByMode, t } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface BranchOption {
  id: string;
  code: string;
  name: string;
  isMainBranch: boolean;
}

interface OrganizationSummary {
  id: string;
  name: string;
  defaultCurrency: string;
  efdaLicenseNumber?: string | null;
}

export function TenantBranchBar() {
  const router = useRouter();
  const {
    accessToken,
    refreshToken,
    user,
    context,
    availableTenants,
    locale,
    calendarMode,
    setLocale,
    updateTokens,
    clearSession,
  } = useSessionStore();

  const [org, setOrg] = useState<OrganizationSummary | null>(null);
  const [branches, setBranches] = useState<BranchOption[]>([]);

  const loadTenantContext = useCallback(async () => {
    if (!accessToken || !context) {
      setOrg(null);
      setBranches([]);
      return;
    }

    try {
      const [orgRes, branchesRes] = await Promise.all([
        apiRequest<OrganizationSummary>("/api/v1/tenants/organizations/current"),
        apiRequest<BranchOption[]>("/api/v1/tenants/branches"),
      ]);
      setOrg(orgRes);
      setBranches(branchesRes);
    } catch {
      // Org may not be bootstrapped yet for brand-new account
      setOrg(null);
      setBranches([]);
    }
  }, [accessToken, context]);

  useEffect(() => {
    void loadTenantContext();
  }, [loadTenantContext]);

  async function handleSwitchBranch(branchId: string) {
    if (!context) return;
    try {
      const data = await apiRequest<{
        accessToken: string;
        refreshToken: string;
        context: typeof context;
      }>("/api/v1/auth/switch-context", {
        method: "POST",
        body: JSON.stringify({ tenantId: context.tenantId, branchId }),
      });
      updateTokens(data);
      toast.success("Branch context switched");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to switch branch");
    }
  }

  async function handleSwitchOrg(tenantId: string) {
    try {
      const data = await apiRequest<{
        accessToken: string;
        refreshToken: string;
        context: NonNullable<typeof context>;
      }>("/api/v1/auth/switch-context", {
        method: "POST",
        body: JSON.stringify({ tenantId }),
      });
      updateTokens(data);
      toast.success("Organization switched");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to switch organization");
    }
  }

  async function handleSignOut() {
    try {
      if (refreshToken) {
        await apiRequest("/api/v1/auth/logout", {
          method: "POST",
          body: JSON.stringify({ refreshToken }),
          skipAuth: true,
        });
      }
    } catch {
      // ignore network error on logout
    } finally {
      clearSession();
      router.push("/signin");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Live Ethiopian + Gregorian Date Badge */}
      <div className="hidden items-center gap-1.5 rounded-md border bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground xl:flex">
        <CalendarDays className="h-3.5 w-3.5 text-emerald-600" />
        <span>{formatDateByMode(new Date(), calendarMode, locale)}</span>
      </div>

      {/* Organization Switcher / Badge */}
      {context && availableTenants.length > 1 ? (
        <Select value={context.tenantId} onValueChange={(v) => v && handleSwitchOrg(v)}>
          <SelectTrigger className="h-8 w-[180px] text-xs">
            <Building2 className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
            <SelectValue placeholder={org?.name || "Organization"} />
          </SelectTrigger>
          <SelectContent>
            {availableTenants.map((item) => (
              <SelectItem key={item.tenantId} value={item.tenantId}>
                {item.tenantId === org?.id ? org.name : `Org ${item.tenantId.slice(0, 8)}`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : org ? (
        <Badge variant="outline" className="hidden h-8 gap-1.5 px-2.5 text-xs font-medium md:flex">
          <Building2 className="h-3.5 w-3.5 text-emerald-600" />
          <span>{org.name}</span>
          <span className="text-muted-foreground">({org.defaultCurrency})</span>
        </Badge>
      ) : null}

      {/* Branch Selector */}
      {context && branches.length > 0 && (
        <Select
          value={context.activeBranchId ?? branches[0]?.id}
          onValueChange={(v) => v && handleSwitchBranch(v)}
        >
          <SelectTrigger className="h-8 w-[185px] text-xs">
            <MapPin className="mr-1.5 h-3.5 w-3.5 text-blue-600" />
            <SelectValue placeholder={t(locale, "selectBranch")} />
          </SelectTrigger>
          <SelectContent>
            {branches.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.name} ({b.code})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {/* Language Toggle (EN / አማ) */}
      <Button
        variant="outline"
        size="sm"
        className="h-8 gap-1 px-2.5 text-xs"
        onClick={() => setLocale(locale === "en" ? "am" : "en")}
        title="Switch English / Amharic"
      >
        <Globe className="h-3.5 w-3.5" />
        <span>{locale === "en" ? "EN" : "አማ"}</span>
      </Button>

      {/* Auth Status */}
      {user && context ? (
        <div className="flex items-center gap-1.5">
          <Badge variant="secondary" className="hidden text-xs sm:inline-flex">
            {user.fullName} · {context.role}
          </Badge>
          <Button variant="ghost" size="sm" className="h-8 gap-1 px-2 text-xs" onClick={handleSignOut}>
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t(locale, "signOut")}</span>
          </Button>
        </div>
      ) : (
        <Button asChild size="sm" className="h-8 gap-1 px-3 text-xs">
          <Link href="/signin">
            <LogIn className="h-3.5 w-3.5" />
            <span>{t(locale, "signIn")}</span>
          </Link>
        </Button>
      )}
    </div>
  );
}
