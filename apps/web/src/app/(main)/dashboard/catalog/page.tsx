"use client";

import { useCallback, useEffect, useState } from "react";
import { Pill, Plus, Search, Snowflake } from "lucide-react";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiRequest } from "@/lib/api-client";
import { formatEtb } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface Medicine {
  id: string;
  genericName: string;
  brandName?: string | null;
  strength: string;
  dosageForm: string;
  manufacturer?: string | null;
  barcode?: string | null;
  prescriptionClass: string;
  storageCondition: string;
  efdaRegistrationRef?: string | null;
  baseUnit: string;
  packUnit?: string | null;
  unitsPerPack: number;
  sellingPriceEtb: number;
  taxCode: string;
  scope: "GLOBAL_BASELINE" | "ORGANIZATION";
  category?: { name: string } | null;
}

export default function MedicineCatalogPage() {
  const accessToken = useSessionStore((s) => s.accessToken);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [query, setQuery] = useState("");
  const [rxFilter, setRxFilter] = useState("ALL");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  // Add medicine form
  const [genericName, setGenericName] = useState("");
  const [brandName, setBrandName] = useState("");
  const [strength, setStrength] = useState("");
  const [dosageForm, setDosageForm] = useState("TABLET");
  const [barcode, setBarcode] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [prescriptionClass, setPrescriptionClass] = useState("PRESCRIPTION_ONLY");
  const [storageCondition, setStorageCondition] = useState("ROOM_TEMP_15_25");
  const [efdaRef, setEfdaRef] = useState("");
  const [sellingPriceEtb, setSellingPriceEtb] = useState("100");
  const [taxCode, setTaxCode] = useState("EXEMPT_0");

  const loadMedicines = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (rxFilter !== "ALL") params.set("prescriptionClass", rxFilter);
      const res = await apiRequest<{ data: Medicine[] }>(
        `/api/v1/catalog/medicines?${params.toString()}`,
      );
      setMedicines(res.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load catalog");
    } finally {
      setLoading(false);
    }
  }, [accessToken, query, rxFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadMedicines();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadMedicines]);

  async function handleAddMedicine(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/api/v1/catalog/medicines", {
        method: "POST",
        body: JSON.stringify({
          genericName,
          brandName: brandName || undefined,
          strength,
          dosageForm,
          manufacturer: manufacturer || undefined,
          barcode: barcode || undefined,
          prescriptionClass,
          storageCondition,
          efdaRegistrationRef: efdaRef || undefined,
          sellingPriceEtb: Number(sellingPriceEtb),
          taxCode,
        }),
      });
      toast.success("Medicine added to your organization catalog");
      setOpen(false);
      setGenericName("");
      setBrandName("");
      setStrength("");
      setBarcode("");
      await loadMedicines();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add medicine");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Medicine Catalog</h1>
          <p className="text-sm text-muted-foreground">
            Global Ethiopian baseline medicines + your tenant-isolated catalog (`catalog-service`).
          </p>
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button disabled={!accessToken}>
              <Plus className="mr-2 h-4 w-4" />
              Add Custom Medicine
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-xl">
            <form onSubmit={handleAddMedicine}>
              <DialogHeader>
                <DialogTitle>Add Organization Medicine</DialogTitle>
                <DialogDescription>
                  Stored exclusively in your pharmacy tenant via PostgreSQL RLS.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 py-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Generic Name *</Label>
                  <Input required value={genericName} onChange={(e) => setGenericName(e.target.value)} placeholder="Azithromycin" />
                </div>
                <div className="space-y-1.5">
                  <Label>Brand Name</Label>
                  <Input value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="Zithromax" />
                </div>
                <div className="space-y-1.5">
                  <Label>Strength *</Label>
                  <Input required value={strength} onChange={(e) => setStrength(e.target.value)} placeholder="500mg" />
                </div>
                <div className="space-y-1.5">
                  <Label>Dosage Form</Label>
                  <Select value={dosageForm} onValueChange={(v) => v && setDosageForm(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {["TABLET", "CAPSULE", "SYRUP", "INJECTION", "CREAM", "DROPS", "INHALER", "MEDICAL_DEVICE", "OTHER"].map((f) => (
                        <SelectItem key={f} value={f}>{f}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Barcode (EAN-13 / GTIN)</Label>
                  <Input value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="6291041500888" />
                </div>
                <div className="space-y-1.5">
                  <Label>Manufacturer</Label>
                  <Input value={manufacturer} onChange={(e) => setManufacturer(e.target.value)} placeholder="EPHARM Ethiopia" />
                </div>
                <div className="space-y-1.5">
                  <Label>Prescription Class</Label>
                  <Select value={prescriptionClass} onValueChange={(v) => v && setPrescriptionClass(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="OTC">OTC (Over the Counter)</SelectItem>
                      <SelectItem value="PRESCRIPTION_ONLY">Prescription Only (Rx)</SelectItem>
                      <SelectItem value="CONTROLLED_NARCOTIC">Controlled Narcotic</SelectItem>
                      <SelectItem value="PSYCHOTROPIC">Psychotropic</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Storage Condition</Label>
                  <Select value={storageCondition} onValueChange={(v) => v && setStorageCondition(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ROOM_TEMP_15_25">Room Temp (15-25°C)</SelectItem>
                      <SelectItem value="COOL_8_15">Cool (8-15°C)</SelectItem>
                      <SelectItem value="COLD_CHAIN_2_8">Cold Chain (2-8°C)</SelectItem>
                      <SelectItem value="PROTECT_FROM_LIGHT">Protect from Light</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Selling Price (ETB) *</Label>
                  <Input type="number" step="0.01" min="0" required value={sellingPriceEtb} onChange={(e) => setSellingPriceEtb(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>EFDA Registration Ref</Label>
                  <Input value={efdaRef} onChange={(e) => setEfdaRef(e.target.value)} placeholder="EFDA-REG-2026-01" />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label>Tax Rule Code</Label>
                  <Input value={taxCode} onChange={(e) => setTaxCode(e.target.value)} placeholder="EXEMPT_0 or VAT_15" />
                </div>
              </div>
              <DialogFooter>
                <Button type="submit">Save Medicine</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Pill className="h-4 w-4 text-emerald-600" />
              Active Pharmaceutical Products ({medicines.length})
            </CardTitle>
            <CardDescription>Search by generic name, brand, SKU, or barcode</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Search medicine or barcode..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <Select value={rxFilter} onValueChange={(v) => v && setRxFilter(v)}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Classes</SelectItem>
                <SelectItem value="OTC">OTC</SelectItem>
                <SelectItem value="PRESCRIPTION_ONLY">Rx Only</SelectItem>
                <SelectItem value="CONTROLLED_NARCOTIC">Controlled</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {!accessToken ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Please sign in to view your medicine catalog.</p>
          ) : loading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Loading catalog...</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Medicine</TableHead>
                  <TableHead>Form & Strength</TableHead>
                  <TableHead>Barcode</TableHead>
                  <TableHead>Class / Storage</TableHead>
                  <TableHead>Scope</TableHead>
                  <TableHead className="text-right">Price (ETB)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {medicines.map((med) => (
                  <TableRow key={med.id}>
                    <TableCell>
                      <div className="font-medium">{med.genericName}</div>
                      <div className="text-xs text-muted-foreground">
                        {med.brandName || "Generic"} {med.manufacturer ? `· ${med.manufacturer}` : ""}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">{med.strength}</div>
                      <div className="text-xs text-muted-foreground">{med.dosageForm}</div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{med.barcode || "-"}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={med.prescriptionClass === "OTC" ? "secondary" : "outline"}>
                          {med.prescriptionClass}
                        </Badge>
                        {med.storageCondition === "COLD_CHAIN_2_8" && (
                          <Badge className="gap-1 bg-sky-600">
                            <Snowflake className="h-3 w-3" /> 2-8°C
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={med.scope === "ORGANIZATION" ? "default" : "secondary"}>
                        {med.scope === "ORGANIZATION" ? "Custom" : "Baseline"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {formatEtb(med.sellingPriceEtb)}
                      <div className="text-[11px] text-muted-foreground">{med.taxCode}</div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
