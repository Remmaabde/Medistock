"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, CreditCard, ExternalLink, Minus, Plus, Printer, Receipt, ScanBarcode, Smartphone, Trash2 } from "lucide-react";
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
import { formatDateByMode, formatEtb } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface CatalogMedicine {
  id: string;
  genericName: string;
  brandName?: string | null;
  strength: string;
  barcode?: string | null;
  prescriptionClass: string;
  sellingPriceEtb: number;
  taxCode: string;
}

interface StockSummaryItem {
  medicineId: string;
  sellableQty: number;
  earliestExpiry?: string | null;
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
  createdAt: string;
  items: Array<{
    id: string;
    medicineName: string;
    strength: string;
    quantity: number;
    lineTotalEtb: number;
    batchAllocations: Array<{ batchNumber: string; expiryDate: string; quantity: number }>;
  }>;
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
  const [checkingOut, setCheckingOut] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptResult | null>(null);

  // Digital Gateway (Chapa / Telebirr Direct)
  const [gatewayProvider, setGatewayProvider] = useState<"CHAPA" | "TELEBIRR_DIRECT" | null>(null);
  const [paymentIntent, setPaymentIntent] = useState<PaymentIntentResponse | null>(null);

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

  function addToCart(med: CatalogMedicine) {
    const avail = stockMap.get(med.id)?.sellableQty ?? 0;
    if (avail <= 0) {
      toast.error(`No sellable non-expired stock for ${med.genericName} in this branch`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((c) => c.medicine.id === med.id);
      if (existing) {
        if (existing.quantity + 1 > avail) {
          toast.error(`Only ${avail} unit(s) available`);
          return prev;
        }
        return prev.map((c) => (c.medicine.id === med.id ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { medicine: med, quantity: 1, taxRatePercent: taxMap.get(med.taxCode) ?? 0 }];
    });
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

  const subtotal = cart.reduce((sum, l) => sum + l.medicine.sellingPriceEtb * l.quantity, 0);
  const taxTotal = cart.reduce(
    (sum, l) => sum + (l.medicine.sellingPriceEtb * l.quantity * l.taxRatePercent) / 100,
    0,
  );
  const grandTotal = Number((subtotal + taxTotal).toFixed(2));
  const needsPrescription = cart.some(
    (l) =>
      l.medicine.prescriptionClass === "CONTROLLED_NARCOTIC" ||
      l.medicine.prescriptionClass === "PSYCHOTROPIC",
  );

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
        toast.error("Payment is still PENDING on gateway. Complete payment first.");
        setCheckingOut(false);
        return;
      }

      const result = await apiRequest<ReceiptResult>("/api/v1/sales/checkout", {
        method: "POST",
        body: JSON.stringify({
          branchId,
          items: cart.map((l) => ({ medicineId: l.medicine.id, quantity: l.quantity })),
          paymentMethod: paymentIntent.provider === "TELEBIRR_DIRECT" ? "TELEBIRR" : "CARD",
          paymentReference: paymentIntent.txRef,
          paymentIntentTxRef: paymentIntent.txRef,
          customerName: customerName || undefined,
          customerPhone: customerPhone || undefined,
          prescriptionRef: prescriptionRef || undefined,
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
          items: cart.map((l) => ({ medicineId: l.medicine.id, quantity: l.quantity })),
          paymentMethod,
          paymentReference: paymentRef || undefined,
          amountTendered: amountTendered ? Number(amountTendered) : undefined,
          customerName: customerName || undefined,
          customerPhone: customerPhone || undefined,
          prescriptionRef: prescriptionRef || undefined,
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
                POS Terminal (Live FEFO)
              </CardTitle>
              <CardDescription>
                Scan barcode + press Enter, or tap a medicine in stock.
              </CardDescription>
            </div>
            {branches.length > 0 && (
              <Select value={branchId} onValueChange={(v) => v && setBranchId(v)}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Branch" />
                </SelectTrigger>
                <SelectContent>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                  ))}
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
                const stock = stockMap.get(med.id);
                const qty = stock?.sellableQty ?? 0;
                return (
                  <button
                    key={med.id}
                    type="button"
                    disabled={qty <= 0}
                    onClick={() => addToCart(med)}
                    className="flex flex-col items-start rounded-lg border p-3 text-left transition hover:border-emerald-500 hover:bg-muted/40 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-medium">
                        {med.genericName} {med.strength}
                      </span>
                      <Badge variant="secondary">{formatEtb(med.sellingPriceEtb)}</Badge>
                    </div>
                    <div className="mt-1 flex w-full items-center justify-between text-xs text-muted-foreground">
                      <span>{med.brandName || med.prescriptionClass}</span>
                      <Badge variant={qty > 0 ? "outline" : "destructive"}>
                        Stock: {qty}
                      </Badge>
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
            <CardTitle className="text-base">Active Checkout Cart</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Medicine</TableHead>
                  <TableHead>Qty</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {cart.map((line) => (
                  <TableRow key={line.medicine.id}>
                    <TableCell>
                      <div className="text-xs font-medium">
                        {line.medicine.genericName} {line.medicine.strength}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {formatEtb(line.medicine.sellingPriceEtb)} · Tax {line.taxRatePercent}%
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button size="icon" variant="outline" className="h-6 w-6" onClick={() => updateQty(line.medicine.id, -1)}>
                          <Minus className="h-3 w-3" />
                        </Button>
                        <span className="w-6 text-center text-xs">{line.quantity}</span>
                        <Button size="icon" variant="outline" className="h-6 w-6" onClick={() => updateQty(line.medicine.id, 1)}>
                          <Plus className="h-3 w-3" />
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell className="text-right text-xs font-medium">
                      {formatEtb(line.medicine.sellingPriceEtb * line.quantity)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => updateQty(line.medicine.id, -line.quantity)}>
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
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
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">
                  Prescription Ref {needsPrescription ? "*" : "(Optional)"}
                </Label>
                <Input
                  required={needsPrescription}
                  value={prescriptionRef}
                  onChange={(e) => setPrescriptionRef(e.target.value)}
                  placeholder="RX-2026-..."
                />
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Payment Method</Label>
                <Select value={paymentMethod} onValueChange={(v) => v && setPaymentMethod(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CASH">Cash (ETB)</SelectItem>
                    <SelectItem value="TELEBIRR">Telebirr (Manual / Direct API)</SelectItem>
                    <SelectItem value="CBE_BIRR">CBE Birr</SelectItem>
                    <SelectItem value="BANK_TRANSFER">Bank Transfer</SelectItem>
                    <SelectItem value="CARD">Chapa / POS Card</SelectItem>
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
                  <Label className="text-xs">Manual Ref (if paid externally)</Label>
                  <Input value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} placeholder="TLB / CBE Ref #" />
                </div>
              )}
            </div>

            <div className="space-y-1.5 border-t pt-3 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span>{formatEtb(subtotal)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Tax</span>
                <span>{formatEtb(taxTotal)}</span>
              </div>
              <div className="flex justify-between text-base font-bold">
                <span>Total Due</span>
                <span className="text-emerald-600">{formatEtb(grandTotal)}</span>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-2">
            <Button className="w-full" disabled={!accessToken || cart.length === 0 || checkingOut} onClick={handleManualCheckout}>
              <CreditCard className="mr-2 h-4 w-4" />
              {checkingOut ? "Allocating FEFO & Charging..." : `Complete Sale (${formatEtb(grandTotal)})`}
            </Button>

            <div className="grid w-full grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!accessToken || cart.length === 0}
                onClick={() => handleInitiateGateway("TELEBIRR_DIRECT")}
              >
                <Smartphone className="mr-1.5 h-3.5 w-3.5 text-sky-600" />
                Pay via Telebirr API
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!accessToken || cart.length === 0}
                onClick={() => handleInitiateGateway("CHAPA")}
              >
                <ExternalLink className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                Pay via Chapa ET
              </Button>
            </div>
          </CardFooter>
        </Card>
      </div>

      {/* Ethiopian Digital Payment Gateway Verification Dialog */}
      <Dialog open={!!paymentIntent} onOpenChange={(v) => !v && setPaymentIntent(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{gatewayProvider === "CHAPA" ? "Chapa Ethiopia Checkout" : "Telebirr Merchant Checkout"}</DialogTitle>
          </DialogHeader>
          {paymentIntent && (
            <div className="space-y-4 text-sm">
              <div className="rounded-lg border bg-muted/30 p-3 space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Reference:</span>
                  <span className="font-mono text-xs font-semibold">{paymentIntent.txRef}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Amount:</span>
                  <span className="font-bold text-emerald-600">{formatEtb(paymentIntent.amountEtb)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Mode:</span>
                  <Badge variant="outline">{paymentIntent.mode || "LIVE"}</Badge>
                </div>
              </div>

              {paymentIntent.mode === "LIVE_GATEWAY" ? (
                <div className="space-y-2">
                  <Button asChild className="w-full" variant="outline">
                    <a href={paymentIntent.checkoutUrl} target="_blank" rel="noreferrer">
                      <ExternalLink className="mr-2 h-4 w-4" /> Open Provider Checkout Page
                    </a>
                  </Button>
                  <Button className="w-full" onClick={() => handleVerifyAndCheckout(false)} disabled={checkingOut}>
                    <CheckCircle2 className="mr-2 h-4 w-4" /> Verify Payment & Print Receipt
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    Sandbox mode active (add CHAPA_SECRET_KEY or TELEBIRR_* keys in sales-service .env for live requests).
                  </p>
                  <Button className="w-full" onClick={() => handleVerifyAndCheckout(true)} disabled={checkingOut}>
                    <CheckCircle2 className="mr-2 h-4 w-4" /> Simulate Customer Paid & Verify
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Printable ETB Receipt Dialog */}
      <Dialog open={!!receipt} onOpenChange={(v) => !v && setReceipt(null)}>
        <DialogContent className="max-w-md print:shadow-none">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="h-5 w-5 text-emerald-600" />
              Official POS Receipt — {receipt?.receiptNumber}
            </DialogTitle>
          </DialogHeader>
          {receipt && (
            <div className="space-y-3 text-xs">
              <div className="border-b pb-2 text-muted-foreground">
                <div>Date: {formatDateByMode(receipt.createdAt, calendarMode, locale)}</div>
                <div>Payment: {receipt.paymentMethod}</div>
              </div>
              <div className="space-y-2">
                {receipt.items.map((item) => (
                  <div key={item.id} className="border-b pb-1.5">
                    <div className="flex justify-between font-medium">
                      <span>{item.medicineName} {item.strength} × {item.quantity}</span>
                      <span>{formatEtb(item.lineTotalEtb)}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Batches: {item.batchAllocations.map((b) => `${b.batchNumber} (${b.quantity})`).join(", ")}
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-1 pt-1">
                <div className="flex justify-between"><span>Subtotal</span><span>{formatEtb(receipt.subtotalEtb)}</span></div>
                <div className="flex justify-between"><span>Tax</span><span>{formatEtb(receipt.taxEtb)}</span></div>
                <div className="flex justify-between text-sm font-bold"><span>Total Paid</span><span>{formatEtb(receipt.totalEtb)}</span></div>
                {receipt.changeEtb > 0 && (
                  <div className="flex justify-between text-emerald-600"><span>Change</span><span>{formatEtb(receipt.changeEtb)}</span></div>
                )}
              </div>
              <Button className="w-full print:hidden" variant="outline" onClick={() => window.print()}>
                <Printer className="mr-2 h-4 w-4" /> Print Receipt
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {/* Printable Black-on-White Receipt Portal (Prevents blank PDF from Dialog portals) */}
      {receipt &&
        typeof document !== "undefined" &&
        createPortal(
          <div id="medistock-receipt-print-area" className="hidden">
            <style>{`
              @media print {
                body > *:not(#medistock-receipt-print-area) {
                  display: none !important;
                }
                #medistock-receipt-print-area {
                  display: block !important;
                  background: #ffffff !important;
                  color: #000000 !important;
                  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
                  padding: 24px;
                  max-width: 380px;
                  margin: 0 auto;
                }
              }
            `}</style>
            <div style={{ textAlign: "center", borderBottom: "1px dashed #000", paddingBottom: 12, marginBottom: 12 }}>
              <div style={{ fontSize: 18, fontWeight: 700 }}>MEDISTOCK PHARMACY</div>
              <div style={{ fontSize: 12 }}>Official POS Receipt</div>
              <div style={{ fontSize: 12, marginTop: 4 }}>Receipt #: {receipt.receiptNumber}</div>
              <div style={{ fontSize: 11 }}>{formatDateByMode(receipt.createdAt, calendarMode, locale)}</div>
              <div style={{ fontSize: 11 }}>Payment: {receipt.paymentMethod}</div>
            </div>
            <div style={{ borderBottom: "1px dashed #000", paddingBottom: 10, marginBottom: 10 }}>
              {receipt.items.map((item) => (
                <div key={item.id} style={{ marginBottom: 8, fontSize: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600 }}>
                    <span>{item.medicineName} {item.strength} x{item.quantity}</span>
                    <span>{formatEtb(item.lineTotalEtb)}</span>
                  </div>
                  <div style={{ fontSize: 10 }}>
                    FEFO Batches: {item.batchAllocations.map((b) => `${b.batchNumber} (${b.quantity})`).join(", ")}
                  </div>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}><span>Subtotal</span><span>{formatEtb(receipt.subtotalEtb)}</span></div>
              <div style={{ display: "flex", justifyContent: "space-between" }}><span>Tax</span><span>{formatEtb(receipt.taxEtb)}</span></div>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 14, marginTop: 6 }}>
                <span>TOTAL PAID</span><span>{formatEtb(receipt.totalEtb)}</span>
              </div>
              {receipt.changeEtb > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}><span>Change</span><span>{formatEtb(receipt.changeEtb)}</span></div>
              )}
            </div>
            <div style={{ textAlign: "center", fontSize: 11, marginTop: 16, borderTop: "1px dashed #000", paddingTop: 10 }}>
              Thank you for choosing MediStock Pharmacy
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
