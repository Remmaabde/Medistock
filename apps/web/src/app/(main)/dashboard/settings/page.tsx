"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, MapPin, Percent, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiRequest } from "@/lib/api-client";
import { t } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface Branch {
  id: string;
  code: string;
  name: string;
  city?: string | null;
  subCity?: string | null;
  woreda?: string | null;
  isMainBranch: boolean;
  isActive: boolean;
}

interface TaxConfig {
  id: string;
  code: string;
  name: string;
  ratePercent: string;
  isDefault: boolean;
}

interface OrgData {
  id: string;
  name: string;
  legalName?: string | null;
  tinNumber?: string | null;
  efdaLicenseNumber?: string | null;
  defaultCurrency: string;
  timezone: string;
  receiptPaperWidth?: string;
  fiscalPrinterUrl?: string | null;
  branches: Branch[];
  taxConfigs: TaxConfig[];
}

export default function SettingsPage() {
  const { accessToken, locale } = useSessionStore();
  const [org, setOrg] = useState<OrgData | null>(null);
  const [notBootstrapped, setNotBootstrapped] = useState(false);

  // Bootstrap form
  const [orgName, setOrgName] = useState("");
  const [tinNumber, setTinNumber] = useState("");
  const [efdaLicense, setEfdaLicense] = useState("");

  // New Branch form
  const [branchCode, setBranchCode] = useState("");
  const [branchName, setBranchName] = useState("");
  const [city, setCity] = useState("Addis Ababa");
  const [subCity, setSubCity] = useState("");

  // New Tax form
  const [taxCode, setTaxCode] = useState("");
  const [taxName, setTaxName] = useState("");
  const [taxRate, setTaxRate] = useState("15");
  const [paperWidth, setPaperWidth] = useState("80mm");
  const [fiscalUrl, setFiscalUrl] = useState("");

  const loadSettings = useCallback(async () => {
    async function handleSaveFiscal(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/api/v1/tenants/organizations/current", {
        method: "PATCH",
        body: JSON.stringify({
          receiptPaperWidth: paperWidth,
          fiscalPrinterUrl: fiscalUrl,
        }),
      });
      toast.success("Thermal paper & ERCA fiscal bridge settings saved");
      await loadSettings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    }
  }

  if (!accessToken) return;
    try {
      const data = await apiRequest<OrgData>("/api/v1/tenants/organizations/current");
      setOrg(data);
      setPaperWidth(data.receiptPaperWidth || '80mm');
      setFiscalUrl(data.fiscalPrinterUrl || '');
      setNotBootstrapped(false);
    } catch {
      setOrg(null);
      setNotBootstrapped(true);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  async function handleBootstrap(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/api/v1/tenants/organizations/bootstrap", {
        method: "POST",
        body: JSON.stringify({
          name: orgName,
          tinNumber: tinNumber || undefined,
          efdaLicenseNumber: efdaLicense || undefined,
        }),
      });
      toast.success("Organization initialized!");
      await loadSettings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Initialization failed");
    }
  }

  async function handleAddBranch(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/api/v1/tenants/branches", {
        method: "POST",
        body: JSON.stringify({
          code: branchCode,
          name: branchName,
          city,
          subCity: subCity || undefined,
        }),
      });
      toast.success("Branch created");
      setBranchCode("");
      setBranchName("");
      setSubCity("");
      await loadSettings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create branch");
    }
  }

  async function handleAddTax(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/api/v1/tenants/tax-configs", {
        method: "POST",
        body: JSON.stringify({
          code: taxCode,
          name: taxName,
          ratePercent: Number(taxRate),
        }),
      });
      toast.success("Tax rule added");
      setTaxCode("");
      setTaxName("");
      await loadSettings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create tax rule");
    }
  }

  async function handleSaveFiscal(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/api/v1/tenants/organizations/current", {
        method: "PATCH",
        body: JSON.stringify({
          receiptPaperWidth: paperWidth,
          fiscalPrinterUrl: fiscalUrl,
        }),
      });
      toast.success("Thermal paper & ERCA fiscal bridge settings saved");
      await loadSettings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    }
  }

  if (!accessToken) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          Please sign in to configure your pharmacy organization, branches, and tax settings.
        </CardContent>
      </Card>
    );
  }

  if (notBootstrapped) {
    return (
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Initialize Your Organization in Tenant Service</CardTitle>
          <CardDescription>
            Complete your Ethiopian pharmacy profile to unlock multi-branch & tax configuration.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleBootstrap} className="space-y-4">
            <div className="space-y-2">
              <Label>Pharmacy Name</Label>
              <Input required value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Selam Pharmacy PLC" />
            </div>
            <div className="space-y-2">
              <Label>TIN Number</Label>
              <Input value={tinNumber} onChange={(e) => setTinNumber(e.target.value)} placeholder="0012345678" />
            </div>
            <div className="space-y-2">
              <Label>EFDA License</Label>
              <Input value={efdaLicense} onChange={(e) => setEfdaLicense(e.target.value)} placeholder="EFDA-AA-2026-01" />
            </div>
            <Button type="submit">Initialize Organization</Button>
          </form>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t(locale, "settingsTitle")}</h1>
        <p className="text-sm text-muted-foreground">
          {t(locale, "settingsSubtitle")}
        </p>
      </div>

      <Tabs defaultValue="branches" className="space-y-4">
        <TabsList>
          <TabsTrigger value="org" className="gap-1.5">
            <Building2 className="h-4 w-4" /> {t(locale, "tabOrg")}
          </TabsTrigger>
          <TabsTrigger value="branches" className="gap-1.5">
            <MapPin className="h-4 w-4" /> {t(locale, "tabBranches")} ({org?.branches.length ?? 0})
          </TabsTrigger>
          <TabsTrigger value="tax" className="gap-1.5">
            <Percent className="h-4 w-4" /> {t(locale, "tabTax")} ({org?.taxConfigs.length ?? 0})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="org">
          <Card>
            <CardHeader>
              <CardTitle>{org?.name}</CardTitle>
              <CardDescription>Currency: {org?.defaultCurrency} · Timezone: {org?.timezone}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm md:grid-cols-3">
              <div>
                <p className="text-muted-foreground">TIN Number</p>
                <p className="font-medium">{org?.tinNumber || "Not set"}</p>
              </div>
              <div>
                <p className="text-muted-foreground">EFDA License</p>
                <p className="font-medium">{org?.efdaLicenseNumber || "Not set"}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Tenant UUID</p>
                <p className="font-mono text-xs">{org?.id}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">58mm / 80mm Thermal Printer &amp; ERCA / MoR Fiscal Bridge</CardTitle>
              <CardDescription>Verify local fiscal device driver specs with your Ethiopian CPA before enabling live fiscalization.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveFiscal} className="grid gap-3 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Thermal Paper Width</Label>
                  <select className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={paperWidth} onChange={(e) => setPaperWidth(e.target.value)}>
                    <option value="80mm">80mm Standard POS</option>
                    <option value="58mm">58mm Compact POS</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Local Fiscal Bridge Webhook URL</Label>
                  <Input value={fiscalUrl} onChange={(e) => setFiscalUrl(e.target.value)} placeholder="http://127.0.0.1:9100/fiscal-print" />
                </div>
                <div className="flex items-end">
                  <Button type="submit">Save Receipt &amp; Fiscal Settings</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="branches" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Add Ethiopian Branch</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddBranch} className="grid gap-3 md:grid-cols-5">
                <Input required placeholder="Code (e.g. ADD-PIAZZA)" value={branchCode} onChange={(e) => setBranchCode(e.target.value)} />
                <Input required placeholder="Branch Name" value={branchName} onChange={(e) => setBranchName(e.target.value)} />
                <Input placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
                <Input placeholder="Sub-City (e.g. Bole)" value={subCity} onChange={(e) => setSubCity(e.target.value)} />
                <Button type="submit">
                  <Plus className="mr-1.5 h-4 w-4" /> Add Branch
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Branch Name</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Type</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {org?.branches.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="font-mono text-xs">{b.code}</TableCell>
                      <TableCell className="font-medium">{b.name}</TableCell>
                      <TableCell>{[b.subCity, b.city].filter(Boolean).join(", ") || "-"}</TableCell>
                      <TableCell>
                        {b.isMainBranch ? <Badge>Main Branch</Badge> : <Badge variant="outline">Branch</Badge>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tax" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Add Configurable Tax Preset</CardTitle>
              <CardDescription>
                Never hardcoded—assignable per medicine/product category (e.g., VAT Exempt 0%, VAT 15%, TOT 2%).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddTax} className="grid gap-3 md:grid-cols-4">
                <Input required placeholder="Code (e.g. TOT_2)" value={taxCode} onChange={(e) => setTaxCode(e.target.value)} />
                <Input required placeholder="Display Name" value={taxName} onChange={(e) => setTaxName(e.target.value)} />
                <Input required type="number" step="0.01" min="0" max="100" placeholder="Rate %" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} />
                <Button type="submit">
                  <Plus className="mr-1.5 h-4 w-4" /> Add Tax Rule
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Rate (%)</TableHead>
                    <TableHead>Default</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {org?.taxConfigs.map((tc) => (
                    <TableRow key={tc.id}>
                      <TableCell className="font-mono text-xs">{tc.code}</TableCell>
                      <TableCell className="font-medium">{tc.name}</TableCell>
                      <TableCell>{Number(tc.ratePercent).toFixed(2)}%</TableCell>
                      <TableCell>{tc.isDefault ? <Badge>Default</Badge> : "-"}</TableCell>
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
