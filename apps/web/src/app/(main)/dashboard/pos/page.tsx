"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CheckCircle2, CreditCard, ExternalLink, Minus, Plus, Printer, Receipt, Repeat, ScanBarcode, Smartphone, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiRequest } from "@/lib/api-client";
import { formatDateByMode, formatEtb, formatMultiUnitStock, t } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

type UnitType = "BOX" | "STRIP" | "UNIT";

interface CatalogMedicine {
  id: string;
  genericName: string;
  brandName?: string | null;
  strength: string;
  barcode?: string | null;
  baseUnit: string;
  prescriptionClass: string;
  isControlledSubstance?: boolean;
  scheduleClass?: string;
  sellingPriceEtb: number;
  stripsPerBox?: number;
  unitsPerStrip?: number;
  allowLooseDispensing?: boolean;
  boxPriceEtb?: number | null;
  stripPriceEtb?: number | null;
  unitPriceEtb?: number | null;
  taxCode: string;
}

interface StockSummaryItem {
  medicineId: string;
  sellableQty: number;
}

interface TaxConfig {
  code: string;
  ratePercent: string | number;
}

interface BranchItem {
  id: string;
  name: string;
}

interface CartLine {
  medicine: CatalogMedicine;
  unitType: UnitType;
  quantity: number;
  taxRatePercent: number;
}

interface PaymentIntentResponse {
  txRef: string;
  provider: "CHAPA" | "TELEBIRR_DIRECT";
  status: string;
  amountEtb: number;
  checkoutUrl: string;
  mode?: "LIVE_GATEWAY" | "SANDBOX_SIMULATED";
}

interface ReceiptResult {
  id: string;
  receiptNumber: string;
  totalEtb: number;
  subtotalEtb: number;
  taxEtb: number;
  discountEtb: number;
  changeEtb: number;
  paymentMethod: string;
  customerName?: string | null;
  fiscalReceiptNumber?: string | null;
  createdAt: string;
  items: Array<{
    id: string;
    medicineName: string;
    strength: string;
    quantity: number;
    unitType?: string;
    baseQuantityDeducted?: number;
    lineTotalEtb: number;
    batchAllocations: Array<{ batchNumber: string; expiryDate: string; quantity: number }>;
  }>;
}

function getUomPriceAndFactor(med: CatalogMedicine, unitType: UnitType) {
  const stripsPerBox = med.stripsPerBox ?? 1;
  const unitsPerStrip = med.unitsPerStrip ?? 1;
  const factor = unitType === "BOX" ? stripsPerBox * unitsPerStrip : unitType === "STRIP" ? unitsPerStrip : 1;
  const price =
    unitType === "BOX"
      ? Number(med.boxPriceEtb ?? med.sellingPriceEtb * factor)
      : unitType === "STRIP"
        ? Number(med.stripPriceEtb ?? med.sellingPriceEtb * unitsPerStrip)
        : Number(med.unitPriceEtb ?? med.sellingPriceEtb);
  return { factor, price };
}

export default function PosTerminalPage() {
  const { accessToken, context, calendarMode, locale } = useSessionStore();
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [branchId, setBranchId] = useState("");
  const [medicines, setMedicines] = useState<CatalogMedicine[]>([]);
  const [stockMap, setStockMap] = useState<Map<string, StockSummaryItem>>(new Map());
  const [taxMap, setTaxMap] = useState<Map<string, number>>(new Map());

  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [paymentRef, setPaymentRef] = useState("");
  const [amountTendered, setAmountTendered] = useState("");
  const [prescriptionRef, setPrescriptionRef] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [patientNationalId, setPatientNationalId] = useState("");
  const [prescriberName, setPrescriberName] = useState("");
  const [prescriberLicense, setPrescriberLicense] = useState("");
  const [payerOrgName, setPayerOrgName] = useState("");
  const [memberInsuranceId, setMemberInsuranceId] = useState("");
  const [coveragePercent, setCoveragePercent] = useState("80");
  const [copayPaymentMethod, setCopayPaymentMethod] = useState("CASH");
  const [checkingOut, setCheckingOut] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptResult | null>(null);
  const [rxLoaded, setRxLoaded] = useState(false);

  const [gatewayProvider, setGatewayProvider] = useState<"CHAPA" | "TELEBIRR_DIRECT" | null>(null);
  const [paymentIntent, setPaymentIntent] = useState<PaymentIntentResponse | null>(null);
  const [interactions, setInteractions] = useState<Array<{ id: string; ingredientA: string; ingredientB: string; severity: string; warningMessage: string }>>([]);
  const [altTarget, setAltTarget] = useState<CatalogMedicine | null>(null);
  const [alternatives, setAlternatives] = useState<CatalogMedicine[]>([]);
  const [orgMeta, setOrgMeta] = useState<{ name: string; tinNumber?: string | null; receiptPaperWidth?: string }>({ name: 'MEDISTOCK PHARMACY', receiptPaperWidth: '80mm' });

  const loadPosData = useCallback(async () => {
    if (!accessToken) return;
    try {
      const [medRes, branchRes, taxRes] = await Promise.all([
        apiRequest<{ data: CatalogMedicine[] }>("/api/v1/catalog/medicines?limit=100"),
        apiRequest<BranchItem[]>("/api/v1/tenants/branches"),
        apiRequest<TaxConfig[]>("/api/v1/tenants/tax-configs"),
      ]);
      setMedicines(medRes.data);
      setBranches(branchRes);
      setTaxMap(new Map(taxRes.map((t) => [t.code, Number(t.ratePercent)])));

      const activeBr = branchId || context?.activeBranchId || branchRes[0]?.id || "";
      if (activeBr && !branchId) setBranchId(activeBr);

      if (activeBr) {
        const summary = await apiRequest<StockSummaryItem[]>(
          `/api/v1/inventory/stock/summary?branchId=${activeBr}`,
        );
        setStockMap(new Map(summary.map((s) => [s.medicineId, s])));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to initialize POS");
    }
  }, [accessToken, branchId, context?.activeBranchId]);

  useEffect(() => {
    void loadPosData();
  }, [loadPosData]);

  useEffect(() => {
    if (!accessToken || rxLoaded || medicines.length === 0 || typeof window === "undefined") return;
    const rxCode = new URLSearchParams(window.location.search).get("rx");
    if (!rxCode) return;
    setRxLoaded(true);
    apiRequest<{
      rxCode: string;
      patientName: string;
      patientPhone?: string | null;
      items: Array<{ medicineId: string; quantity: number }>;
    }>(`/api/v1/sales/prescriptions/code/${encodeURIComponent(rxCode)}`)
      .then((rx) => {
        setCustomerName(rx.patientName);
        if (rx.patientPhone) setCustomerPhone(rx.patientPhone);
        setPrescriptionRef(rx.rxCode);
        const loadedCart: CartLine[] = [];
        for (const item of rx.items) {
          const med = medicines.find((m) => m.id === item.medicineId);
          if (med) {
            const defaultUnit: UnitType = (med.unitsPerStrip ?? 1) > 1 ? "STRIP" : "UNIT";
            loadedCart.push({
              medicine: med,
              unitType: defaultUnit,
              quantity: item.quantity,
              taxRatePercent: taxMap.get(med.taxCode) ?? 0,
            });
          }
        }
        if (loadedCart.length > 0) setCart(loadedCart);
        toast.success(`Loaded prescription ${rx.rxCode} for ${rx.patientName}`);
      })
      .catch(() => undefined);
  }, [accessToken, medicines, rxLoaded, taxMap]);

  useEffect(() => {
    if (!accessToken) return;
    apiRequest<{ name: string; tinNumber?: string | null; receiptPaperWidth?: string }>("/api/v1/tenants/organizations/current")
      .then((o) => setOrgMeta({ name: o.name, tinNumber: o.tinNumber, receiptPaperWidth: o.receiptPaperWidth || "80mm" }))
      .catch(() => undefined);
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken || cart.length < 2) {
      setInteractions([]);
      return;
    }
    apiRequest<Array<{ id: string; ingredientA: string; ingredientB: string; severity: string; warningMessage: string }>>(
      "/api/v1/catalog/interactions/check",
      {
        method: "POST",
        body: JSON.stringify({ ingredients: cart.map((c) => c.medicine.genericName) }),
      },
    )
      .then(setInteractions)
      .catch(() => setInteractions([]));
  }, [accessToken, cart]);

  async function openAlternatives(med: CatalogMedicine) {
    setAltTarget(med);
    try {
      const alts = await apiRequest<CatalogMedicine[]>(`/api/v1/catalog/medicines/${med.id}/alternatives`);
      setAlternatives(alts);
    } catch {
      setAlternatives([]);
    }
  }

  function addToCart(med: CatalogMedicine) {
    const avail = stockMap.get(med.id)?.sellableQty ?? 0;
    const defaultUnit: UnitType =
      (med.unitsPerStrip ?? 1) > 1 ? "STRIP" : "UNIT";
    const { factor } = getUomPriceAndFactor(med, defaultUnit);

    if (avail < factor) {
      if (avail > 0 && med.allowLooseDispensing !== false) {
        setCart((prev) => [
          ...prev.filter((c) => c.medicine.id !== med.id),
          { medicine: med, unitType: "UNIT", quantity: 1, taxRatePercent: taxMap.get(med.taxCode) ?? 0 },
        ]);
        return;
      }
      toast.error(`Insufficient sellable stock for ${med.genericName} in this branch`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((c) => c.medicine.id === med.id);
      if (existing) {
        const f = getUomPriceAndFactor(med, existing.unitType).factor;
        if ((existing.quantity + 1) * f > avail) {
          toast.error(`Only ${avail} base unit(s) available`);
          return prev;
        }
        return prev.map((c) => (c.medicine.id === med.id ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [
        ...prev,
        { medicine: med, unitType: defaultUnit, quantity: 1, taxRatePercent: taxMap.get(med.taxCode) ?? 0 },
      ];
    });
  }

  function changeUnitType(medId: string, unitType: UnitType) {
    setCart((prev) =>
      prev.map((c) => (c.medicine.id === medId ? { ...c, unitType } : c)),
    );
  }

  async function handleBarcodeEnter(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter" || !query.trim()) return;
    e.preventDefault();
    const match = medicines.find((m) => m.barcode === query.trim());
    if (match) {
      addToCart(match);
      setQuery("");
      return;
    }
    try {
      const med = await apiRequest<CatalogMedicine>(
        `/api/v1/catalog/medicines/barcode/${encodeURIComponent(query.trim())}`,
      );
      addToCart(med);
      setQuery("");
    } catch {
      toast.error("No medicine matches scanned barcode");
    }
  }

  function updateQty(id: string, delta: number) {
    setCart((prev) =>
      prev
        .map((c) => (c.medicine.id === id ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0),
    );
  }

  const subtotal = cart.reduce((sum, l) => {
    const { price } = getUomPriceAndFactor(l.medicine, l.unitType);
    return sum + price * l.quantity;
  }, 0);
  const taxTotal = cart.reduce((sum, l) => {
    const { price } = getUomPriceAndFactor(l.medicine, l.unitType);
    return sum + (price * l.quantity * l.taxRatePercent) / 100;
  }, 0);
  const grandTotal = Number((subtotal + taxTotal).toFixed(2));
  const needsPrescription = cart.some(
    (l) =>
      l.medicine.isControlledSubstance ||
      l.medicine.scheduleClass === "NARCOTIC" ||
      l.medicine.scheduleClass === "PSYCHOTROPIC" ||
      l.medicine.prescriptionClass === "CONTROLLED_NARCOTIC" ||
      l.medicine.prescriptionClass === "PSYCHOTROPIC",
  );
  const isInsurance = paymentMethod === "CBHI" || paymentMethod === "CORPORATE_CREDIT";
  const insurerShare = isInsurance ? Number(((grandTotal * (Number(coveragePercent) || 0)) / 100).toFixed(2)) : 0;
  const patientDue = Number((grandTotal - insurerShare).toFixed(2));

  async function handleInitiateGateway(provider: "CHAPA" | "TELEBIRR_DIRECT") {
    if (!branchId || grandTotal <= 0) return;
    setGatewayProvider(provider);
    try {
      const res = await apiRequest<PaymentIntentResponse>("/api/v1/sales/payments/initiate", {
        method: "POST",
        body: JSON.stringify({
          branchId,
          provider,
          amountEtb: grandTotal,
          customerName: customerName || undefined,
          customerPhone: customerPhone || undefined,
        }),
      });
      setPaymentIntent(res);
      toast.success(`${provider} payment initialized (${res.txRef})`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not initiate payment");
    }
  }

  async function handleVerifyAndCheckout(sandboxApprove = false) {
    if (!paymentIntent) return;
    setCheckingOut(true);
    try {
      const verified = await apiRequest<PaymentIntentResponse>(
        `/api/v1/sales/payments/${encodeURIComponent(paymentIntent.txRef)}/verify?sandboxApprove=${sandboxApprove}`,
      );
      if (verified.status !== "PAID") {
        toast.error("Payment is still PENDING on gateway.");
        setCheckingOut(false);
        return;
      }

      const result = await apiRequest<ReceiptResult>("/api/v1/sales/checkout", {
        method: "POST",
        body: JSON.stringify({
          branchId,
          items: cart.map((l) => ({ medicineId: l.medicine.id, quantity: l.quantity, unitType: l.unitType })),
          paymentMethod: paymentIntent.provider === "TELEBIRR_DIRECT" ? "TELEBIRR" : "CARD",
          paymentReference: paymentIntent.txRef,
          paymentIntentTxRef: paymentIntent.txRef,
          customerName: customerName || undefined,
          customerPhone: customerPhone || undefined,
          patientNationalId: patientNationalId || undefined,
          prescriberName: prescriberName || undefined,
          prescriberLicense: prescriberLicense || undefined,
          prescriptionRef: prescriptionRef || undefined,
          payerOrgName: isInsurance ? payerOrgName : undefined,
          memberInsuranceId: isInsurance ? memberInsuranceId : undefined,
          coveragePercent: isInsurance ? Number(coveragePercent) : undefined,
          copayPaymentMethod: isInsurance ? copayPaymentMethod : undefined,
        }),
      });
      toast.success(`Digital payment verified & sale completed: ${result.receiptNumber}`);
      setReceipt(result);
      setPaymentIntent(null);
      setGatewayProvider(null);
      setCart([]);
      await loadPosData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Verification or checkout failed");
    } finally {
      setCheckingOut(false);
    }
  }

  async function handleManualCheckout() {
    if (!branchId || cart.length === 0) return;
    setCheckingOut(true);
    try {
      const result = await apiRequest<ReceiptResult>("/api/v1/sales/checkout", {
        method: "POST",
        body: JSON.stringify({
          branchId,
          items: cart.map((l) => ({ medicineId: l.medicine.id, quantity: l.quantity, unitType: l.unitType })),
          paymentMethod,
          paymentReference: paymentRef || undefined,
          amountTendered: amountTendered ? Number(amountTendered) : undefined,
          customerName: customerName || undefined,
          customerPhone: customerPhone || undefined,
          patientNationalId: patientNationalId || undefined,
          prescriberName: prescriberName || undefined,
          prescriberLicense: prescriberLicense || undefined,
          prescriptionRef: prescriptionRef || undefined,
          payerOrgName: isInsurance ? payerOrgName : undefined,
          memberInsuranceId: isInsurance ? memberInsuranceId : undefined,
          coveragePercent: isInsurance ? Number(coveragePercent) : undefined,
          copayPaymentMethod: isInsurance ? copayPaymentMethod : undefined,
        }),
      });
      toast.success(`Sale completed: ${result.receiptNumber}`);
      setReceipt(result);
      setCart([]);
      setPaymentRef("");
      setAmountTendered("");
      setPrescriptionRef("");
      await loadPosData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      setCheckingOut(false);
    }
  }

  const filtered = medicines.filter(
    (m) =>
      m.genericName.toLowerCase().includes(query.toLowerCase()) ||
      (m.brandName ?? "").toLowerCase().includes(query.toLowerCase()) ||
      (m.barcode ?? "").includes(query),
  );

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">
        <Card>
          <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ScanBarcode className="h-5 w-5 text-emerald-600" />
                {t(locale, "posTitle")}
              </CardTitle>
              <CardDescription>{t(locale, "posSubtitle")}</CardDescription>
            </div>
            {branches.length > 0 && (
              <Select value={branchId} onValueChange={(v) => v && setBranchId(v)}>
                <SelectTrigger className="w-48"><SelectValue placeholder="Branch" /></SelectTrigger>
                <SelectContent>
                  {branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              autoFocus
              placeholder="Scan barcode or search generic / brand name..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleBarcodeEnter}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              {filtered.map((med) => {
                const qty = stockMap.get(med.id)?.sellableQty ?? 0;
                return (
                  <button
                    key={med.id}
                    type="button"
                    disabled={qty <= 0}
                    onClick={() => addToCart(med)}
                    className="flex flex-col items-start rounded-lg border p-3 text-left transition hover:border-emerald-500 hover:bg-muted/40 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-medium">{med.genericName} {med.strength}</span>
                      <Badge variant="secondary">{formatEtb(med.stripPriceEtb ?? med.sellingPriceEtb)}</Badge>
                    </div>
                    <div className="mt-1 flex w-full items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span>{med.brandName || med.prescriptionClass}</span>
                      <div className="flex items-center gap-1">
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => { e.stopPropagation(); void openAlternatives(med); }}
                          onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); void openAlternatives(med); } }}
                          className="inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] hover:bg-background"
                          title="Find INN Generic Alternatives"
                        >
                          <Repeat className="mr-1 h-2.5 w-2.5" /> Alts
                        </span>
                        <Badge variant={qty > 0 ? "outline" : "destructive"}>
                          {formatMultiUnitStock(qty, med.stripsPerBox, med.unitsPerStrip, med.baseUnit)}
                        </Badge>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="lg:col-span-5">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t(locale, "activeCart")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {interactions.length > 0 && (
              <div className="space-y-1.5 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="h-4 w-4" /> Clinical Drug Interaction Warning
                </div>
                {interactions.map((w) => (
                  <div key={w.id}><strong>[{w.severity}] {w.ingredientA} + {w.ingredientB}:</strong> {w.warningMessage}</div>
                ))}
              </div>
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Medicine</TableHead>
                  <TableHead>Unit</TableHead>
                  <TableHead>Qty</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {cart.map((line) => {
                  const { price, factor } = getUomPriceAndFactor(line.medicine, line.unitType);
                  const allowLoose = line.medicine.allowLooseDispensing !== false || (line.medicine.unitsPerStrip ?? 1) === 1;
                  return (
                    <TableRow key={line.medicine.id}>
                      <TableCell>
                        <div className="text-xs font-medium">{line.medicine.genericName} {line.medicine.strength}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {formatEtb(price)} · -{line.quantity * factor} {line.medicine.baseUnit}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Select value={line.unitType} onValueChange={(v) => v && changeUnitType(line.medicine.id, v as UnitType)}>
                          <SelectTrigger className="h-7 w-20 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="BOX">BOX</SelectItem>
                            <SelectItem value="STRIP">STRIP</SelectItem>
                            {allowLoose && <SelectItem value="UNIT">UNIT</SelectItem>}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button size="icon" variant="outline" className="h-6 w-6" onClick={() => updateQty(line.medicine.id, -1)}>
                            <Minus className="h-3 w-3" />
                          </Button>
                          <span className="w-5 text-center text-xs">{line.quantity}</span>
                          <Button size="icon" variant="outline" className="h-6 w-6" onClick={() => updateQty(line.medicine.id, 1)}>
                            <Plus className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableCell>
                      <TableCell className="text-right text-xs font-medium">{formatEtb(price * line.quantity)}</TableCell>
                      <TableCell className="text-right">
                        <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => updateQty(line.medicine.id, -line.quantity)}>
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Customer Name</Label>
                <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Walk-in Patient" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Customer Phone</Label>
                <Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="+2519..." />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">National / Fayda ID {needsPrescription ? "*" : "(Opt.)"}</Label>
                <Input value={patientNationalId} onChange={(e) => setPatientNationalId(e.target.value)} placeholder="ET-FAYDA-..." />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Prescription Serial {needsPrescription ? "*" : "(Opt.)"}</Label>
                <Input required={needsPrescription} value={prescriptionRef} onChange={(e) => setPrescriptionRef(e.target.value)} placeholder="RX-2026-..." />
              </div>
              {needsPrescription && (
                <>
                  <div className="space-y-1">
                    <Label className="text-xs text-destructive">Prescriber Name *</Label>
                    <Input required value={prescriberName} onChange={(e) => setPrescriberName(e.target.value)} placeholder="Dr. Hanna Bekele" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-destructive">Prescriber License *</Label>
                    <Input required value={prescriberLicense} onChange={(e) => setPrescriberLicense(e.target.value)} placeholder="EFDA-MD-..." />
                  </div>
                </>
              )}
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Payment Method</Label>
                <Select value={paymentMethod} onValueChange={(v) => v && setPaymentMethod(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CASH">Cash (ETB)</SelectItem>
                    <SelectItem value="TELEBIRR">Telebirr (Manual / QR)</SelectItem>
                    <SelectItem value="CBE_BIRR">CBE Birr</SelectItem>
                    <SelectItem value="BANK_TRANSFER">Bank Transfer</SelectItem>
                    <SelectItem value="CARD">Chapa / POS Card</SelectItem>
                    <SelectItem value="CBHI">CBHI Health Insurance</SelectItem>
                    <SelectItem value="CORPORATE_CREDIT">Corporate Credit</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {paymentMethod === "CASH" ? (
                <div className="space-y-1">
                  <Label className="text-xs">Cash Tendered (ETB)</Label>
                  <Input type="number" min="0" value={amountTendered} onChange={(e) => setAmountTendered(e.target.value)} placeholder={grandTotal.toString()} />
                </div>
              ) : (
                <div className="space-y-1">
                  <Label className="text-xs">Transaction Reference</Label>
                  <Input value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} placeholder="TLB / CBE Ref #" />
                </div>
              )}
            </div>

            {isInsurance && (
              <div className="grid gap-2 rounded-lg border border-blue-500/30 bg-blue-500/5 p-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">CBHI / Corporate Payer *</Label>
                  <Input required value={payerOrgName} onChange={(e) => setPayerOrgName(e.target.value)} placeholder="Bole Woreda 03 CBHI" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Member Card ID *</Label>
                  <Input required value={memberInsuranceId} onChange={(e) => setMemberInsuranceId(e.target.value)} placeholder="CBHI-AA-00491" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Coverage %</Label>
                  <Input type="number" min="1" max="100" value={coveragePercent} onChange={(e) => setCoveragePercent(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Patient Co-pay Method</Label>
                  <Select value={copayPaymentMethod} onValueChange={(v) => v && setCopayPaymentMethod(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CASH">Cash</SelectItem>
                      <SelectItem value="TELEBIRR">Telebirr</SelectItem>
                      <SelectItem value="CBE_BIRR">CBE Birr</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="col-span-2 flex justify-between text-xs pt-1">
                  <span>Insurer Covers ({coveragePercent}%): <strong>{formatEtb(insurerShare)}</strong></span>
                  <span className="text-emerald-600">Patient Co-pay: <strong>{formatEtb(patientDue)}</strong></span>
                </div>
              </div>
            )}

            <div className="space-y-1.5 border-t pt-3 text-sm">
              <div className="flex justify-between text-muted-foreground"><span>{t(locale, "subtotal")}</span><span>{formatEtb(subtotal)}</span></div>
              <div className="flex justify-between text-muted-foreground"><span>{t(locale, "tax")}</span><span>{formatEtb(taxTotal)}</span></div>
              <div className="flex justify-between text-base font-bold"><span>{t(locale, "totalDue")}</span><span className="text-emerald-600">{formatEtb(grandTotal)}</span></div>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-2">
            <Button className="w-full" disabled={!accessToken || cart.length === 0 || checkingOut} onClick={handleManualCheckout}>
              <CreditCard className="mr-2 h-4 w-4" />
              {checkingOut ? "..." : `${t(locale, "completeSale")} (${formatEtb(grandTotal)})`}
            </Button>

            <div className="grid w-full grid-cols-2 gap-2">
              <Button type="button" variant="outline" size="sm" disabled={!accessToken || cart.length === 0} onClick={() => handleInitiateGateway("TELEBIRR_DIRECT")}>
                <Smartphone className="mr-1.5 h-3.5 w-3.5 text-sky-600" />
                {t(locale, "payTelebirr")}
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={!accessToken || cart.length === 0} onClick={() => handleInitiateGateway("CHAPA")}>
                <ExternalLink className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                {t(locale, "payChapa")}
              </Button>
            </div>
          </CardFooter>
        </Card>
      </div>

      {/* Digital Payment Gateway Verification Dialog */}
      <Dialog open={!!paymentIntent} onOpenChange={(v) => !v && setPaymentIntent(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{gatewayProvider === "CHAPA" ? "Chapa Ethiopia Checkout" : "Telebirr Merchant Checkout"}</DialogTitle>
          </DialogHeader>
          {paymentIntent && (
            <div className="space-y-4 text-sm">
              <div className="space-y-1 rounded-lg border bg-muted/30 p-3">
                <div className="flex justify-between"><span className="text-muted-foreground">Ref:</span><span className="font-mono text-xs">{paymentIntent.txRef}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Amount:</span><span className="font-bold text-emerald-600">{formatEtb(paymentIntent.amountEtb)}</span></div>
              </div>
              {paymentIntent.mode === "LIVE_GATEWAY" ? (
                <div className="space-y-2">
                  <Button asChild className="w-full" variant="outline">
                    <a href={paymentIntent.checkoutUrl} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" /> Open Checkout</a>
                  </Button>
                  <Button className="w-full" onClick={() => handleVerifyAndCheckout(false)} disabled={checkingOut}>
                    <CheckCircle2 className="mr-2 h-4 w-4" /> Verify Payment & Print Receipt
                  </Button>
                </div>
              ) : (
                <Button className="w-full" onClick={() => handleVerifyAndCheckout(true)} disabled={checkingOut}>
                  <CheckCircle2 className="mr-2 h-4 w-4" /> Simulate Paid & Complete Sale
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Receipt Preview Dialog */}
      <Dialog open={!!receipt} onOpenChange={(v) => !v && setReceipt(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="h-5 w-5 text-emerald-600" />
              Official POS Receipt — {receipt?.receiptNumber}
            </DialogTitle>
          </DialogHeader>
          {receipt && (
            <div className="space-y-3 text-xs">
              <div className="border-b pb-2 text-muted-foreground">
                <div>{formatDateByMode(receipt.createdAt, calendarMode, locale)} · {receipt.paymentMethod}</div>
              </div>
              <div className="space-y-2">
                {receipt.items.map((item) => (
                  <div key={item.id} className="border-b pb-1.5">
                    <div className="flex justify-between font-medium">
                      <span>{item.medicineName} {item.strength} × {item.quantity} {item.unitType ?? "UNIT"}</span>
                      <span>{formatEtb(item.lineTotalEtb)}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Batches: {item.batchAllocations.map((b) => `${b.batchNumber} (-${b.quantity} base)`).join(", ")}
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-1 pt-1">
                <div className="flex justify-between"><span>{t(locale, "subtotal")}</span><span>{formatEtb(receipt.subtotalEtb)}</span></div>
                <div className="flex justify-between"><span>{t(locale, "tax")}</span><span>{formatEtb(receipt.taxEtb)}</span></div>
                <div className="flex justify-between text-sm font-bold"><span>{t(locale, "totalDue")}</span><span>{formatEtb(receipt.totalEtb)}</span></div>
              </div>
              <Button className="w-full" variant="outline" onClick={() => window.print()}>
                <Printer className="mr-2 h-4 w-4" /> {t(locale, "printReceipt")}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* INN Generic Alternatives Modal */}
      <Dialog open={!!altTarget} onOpenChange={(v) => !v && setAltTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>INN Generic Equivalents for {altTarget?.genericName} {altTarget?.strength}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-sm">
            {alternatives.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">No alternative brands found for this generic + strength.</p>
            ) : (
              alternatives.map((alt) => {
                const avail = stockMap.get(alt.id)?.sellableQty ?? 0;
                return (
                  <div key={alt.id} className="flex items-center justify-between rounded-lg border p-3">
                    <div>
                      <div className="font-medium">{alt.genericName} ({alt.brandName || "Generic"}) {alt.strength}</div>
                      <div className="text-xs text-muted-foreground">Stock: {avail} · {formatEtb(alt.stripPriceEtb ?? alt.sellingPriceEtb)}</div>
                    </div>
                    <Button size="sm" disabled={avail <= 0} onClick={() => { addToCart(alt); setAltTarget(null); }}>
                      Substitute
                    </Button>
                  </div>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Ethiopian 58mm / 80mm Thermal Receipt Print Portal */}
      {receipt &&
        typeof document !== "undefined" &&
        createPortal(
          <div id="medistock-receipt-print-area" className="hidden">
            <style>{`
              @media print {
                @page { margin: 2mm; }
                body > *:not(#medistock-receipt-print-area) { display: none !important; }
                #medistock-receipt-print-area {
                  display: block !important;
                  background: #fff !important;
                  color: #000 !important;
                  font-family: ui-monospace, monospace;
                  width: ${orgMeta.receiptPaperWidth === "58mm" ? "58mm" : "80mm"};
                  padding: 8px;
                  margin: 0 auto;
                }
              }
            `}</style>
            <div style={{ textAlign: "center", borderBottom: "1px dashed #000", paddingBottom: 8, marginBottom: 8 }}>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{orgMeta.name}</div>
              {orgMeta.tinNumber && <div style={{ fontSize: 10 }}>TIN: {orgMeta.tinNumber}</div>}
              <div style={{ fontSize: 10 }}>Branch: {branches.find((b) => b.id === branchId)?.name || "Main Branch"}</div>
              <div style={{ fontSize: 11, marginTop: 3 }}>Invoice: {receipt.receiptNumber}</div>
              {receipt.fiscalReceiptNumber && <div style={{ fontSize: 11, fontWeight: 700 }}>FS #: {receipt.fiscalReceiptNumber}</div>}
              <div style={{ fontSize: 10 }}>{formatDateByMode(receipt.createdAt, "DUAL", locale)}</div>
              <div style={{ fontSize: 10 }}>Dispenser: {context?.email || "Pharmacist"}</div>
              {receipt.customerName && <div style={{ fontSize: 10 }}>Patient: {receipt.customerName}</div>}
            </div>
            <div style={{ borderBottom: "1px dashed #000", paddingBottom: 8, marginBottom: 8 }}>
              {receipt.items.map((item) => (
                <div key={item.id} style={{ marginBottom: 6, fontSize: 11 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600 }}>
                    <span>{item.medicineName} {item.strength} x{item.quantity} {item.unitType ?? "UNIT"}</span>
                    <span>{formatEtb(item.lineTotalEtb)}</span>
                  </div>
                  <div style={{ fontSize: 9 }}>
                    Batch: {item.batchAllocations.map((b) => `${b.batchNumber} (${b.expiryDate.slice(0, 10)})`).join(", ")}
                  </div>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 11 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}><span>Subtotal</span><span>{formatEtb(receipt.subtotalEtb)}</span></div>
              <div style={{ display: "flex", justifyContent: "space-between" }}><span>VAT / Tax</span><span>{formatEtb(receipt.taxEtb)}</span></div>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 13, marginTop: 4 }}>
                <span>TOTAL</span><span>{formatEtb(receipt.totalEtb)}</span>
              </div>
              <div style={{ fontSize: 10, marginTop: 4 }}>Paid via: {receipt.paymentMethod}</div>
            </div>
            <div style={{ textAlign: "center", fontSize: 9, marginTop: 10, borderTop: "1px dashed #000", paddingTop: 6 }}>
              Thank you · Get well soon!
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
