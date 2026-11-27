"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Truck } from "lucide-react";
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
import { t } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface Supplier {
  id: string;
  code: string;
  name: string;
  tinNumber?: string | null;
  efdaLicenseNumber?: string | null;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  city?: string | null;
  paymentTerms: string;
}

export default function SuppliersPage() {
  const { accessToken, locale } = useSessionStore();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [open, setOpen] = useState(false);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [tinNumber, setTinNumber] = useState("");
  const [efdaLicenseNumber, setEfdaLicenseNumber] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("+251");
  const [city, setCity] = useState("Addis Ababa");
  const [paymentTerms, setPaymentTerms] = useState("NET_30");

  const loadSuppliers = useCallback(async () => {
    if (!accessToken) return;
    try {
      const data = await apiRequest<Supplier[]>("/api/v1/procurement/suppliers");
      setSuppliers(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load suppliers");
    }
  }, [accessToken]);

  useEffect(() => {
    void loadSuppliers();
  }, [loadSuppliers]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest("/api/v1/procurement/suppliers", {
        method: "POST",
        body: JSON.stringify({
          code,
          name,
          tinNumber: tinNumber || undefined,
          efdaLicenseNumber: efdaLicenseNumber || undefined,
          contactPerson: contactPerson || undefined,
          phone: phone || undefined,
          city: city || undefined,
          paymentTerms,
        }),
      });
      toast.success("Supplier added");
      setOpen(false);
      setCode("");
      setName("");
      setTinNumber("");
      setEfdaLicenseNumber("");
      setContactPerson("");
      await loadSuppliers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create supplier");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t(locale, "suppliersTitle")}</h1>
          <p className="text-sm text-muted-foreground">
            {t(locale, "suppliersSubtitle")}
          </p>
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button disabled={!accessToken}>
              <Plus className="mr-2 h-4 w-4" /> {t(locale, "addSupplier")}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <form onSubmit={handleCreate}>
              <DialogHeader>
                <DialogTitle>Register Pharmaceutical Supplier</DialogTitle>
                <DialogDescription>
                  Strictly isolated to your pharmacy organization.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 py-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Supplier Code *</Label>
                  <Input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="SUP-EPSS-01" />
                </div>
                <div className="space-y-1.5">
                  <Label>Payment Terms</Label>
                  <Select value={paymentTerms} onValueChange={(v) => v && setPaymentTerms(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CASH_ON_DELIVERY">Cash on Delivery</SelectItem>
                      <SelectItem value="NET_15">Net 15 Days</SelectItem>
                      <SelectItem value="NET_30">Net 30 Days</SelectItem>
                      <SelectItem value="NET_60">Net 60 Days</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label>Supplier Name *</Label>
                  <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ethiopian Pharmaceutical Supply Service" />
                </div>
                <div className="space-y-1.5">
                  <Label>TIN Number</Label>
                  <Input value={tinNumber} onChange={(e) => setTinNumber(e.target.value)} placeholder="0004567891" />
                </div>
                <div className="space-y-1.5">
                  <Label>EFDA Importer License</Label>
                  <Input value={efdaLicenseNumber} onChange={(e) => setEfdaLicenseNumber(e.target.value)} placeholder="EFDA-IMP-2026" />
                </div>
                <div className="space-y-1.5">
                  <Label>Contact Person</Label>
                  <Input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} placeholder="Dawit Bekele" />
                </div>
                <div className="space-y-1.5">
                  <Label>Phone</Label>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label>City</Label>
                  <Input value={city} onChange={(e) => setCity(e.target.value)} />
                </div>
              </div>
              <DialogFooter>
                <Button type="submit">Save Supplier</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Truck className="h-4 w-4 text-emerald-600" />
            Verified Suppliers ({suppliers.length})
          </CardTitle>
          <CardDescription>Used when issuing Purchase Orders and Goods Received Notes (GRN)</CardDescription>
        </CardHeader>
        <CardContent>
          {!accessToken ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Please sign in to manage suppliers.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>TIN / EFDA License</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Terms</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {suppliers.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-mono text-xs">{s.code}</TableCell>
                    <TableCell>
                      <div className="font-medium">{s.name}</div>
                      <div className="text-xs text-muted-foreground">{s.city || "-"}</div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div>TIN: {s.tinNumber || "-"}</div>
                      <div className="text-muted-foreground">EFDA: {s.efdaLicenseNumber || "-"}</div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div>{s.contactPerson || "-"}</div>
                      <div className="text-muted-foreground">{s.phone || "-"}</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{s.paymentTerms}</Badge>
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
