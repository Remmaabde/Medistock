"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BellRing, Plus, ScanBarcode, Stethoscope } from "lucide-react";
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
import { formatDateByMode, t } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface RxRecord {
  id: string;
  rxCode: string;
  patientName: string;
  patientPhone?: string | null;
  doctorName: string;
  doctorLicense?: string | null;
  dosageInstructions: string;
  refillReminderDate?: string | null;
  status: string;
  createdAt: string;
  items: Array<{ medicineId: string; medicineName: string; quantity: number; dosageSig: string }>;
}

interface MedicineOption {
  id: string;
  genericName: string;
  strength: string;
}

interface BranchOption {
  id: string;
  name: string;
}

export default function PrescriptionsPage() {
  const router = useRouter();
  const { accessToken, context, calendarMode, locale } = useSessionStore();
  const [rxList, setRxList] = useState<RxRecord[]>([]);
  const [medicines, setMedicines] = useState<MedicineOption[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [open, setOpen] = useState(false);

  const [branchId, setBranchId] = useState("");
  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("+2519");
  const [doctorName, setDoctorName] = useState("");
  const [doctorLicense, setDoctorLicense] = useState("");
  const [diagnosisNotes, setDiagnosisNotes] = useState("");
  const [dosageInstructions, setDosageInstructions] = useState("1 tablet every 8 hours for 7 days after meals");
  const [refillDate, setRefillDate] = useState("");
  const [medicineId, setMedicineId] = useState("");
  const [qty, setQty] = useState("1");

  const loadData = useCallback(async () => {
    if (!accessToken) return;
    try {
      const [rxRes, medRes, brRes] = await Promise.all([
        apiRequest<RxRecord[]>("/api/v1/sales/prescriptions"),
        apiRequest<{ data: MedicineOption[] }>("/api/v1/catalog/medicines?limit=100"),
        apiRequest<BranchOption[]>("/api/v1/tenants/branches"),
      ]);
      setRxList(rxRes);
      setMedicines(medRes.data);
      setBranches(brRes);
      const defBr = context?.activeBranchId || brRes[0]?.id || "";
      if (defBr && !branchId) setBranchId(defBr);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load prescriptions");
    }
  }, [accessToken, branchId, context?.activeBranchId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreateRx(e: React.FormEvent) {
    e.preventDefault();
    const med = medicines.find((m) => m.id === medicineId);
    if (!med || !branchId) {
      toast.error("Select branch and medicine");
      return;
    }

    try {
      const res = await apiRequest<RxRecord>("/api/v1/sales/prescriptions", {
        method: "POST",
        body: JSON.stringify({
          branchId,
          patientName,
          patientPhone: patientPhone.trim() || undefined,
          doctorName,
          doctorLicense: doctorLicense || undefined,
          diagnosisNotes: diagnosisNotes || undefined,
          dosageInstructions,
          refillReminderDate: refillDate || undefined,
          items: [
            {
              medicineId: med.id,
              medicineName: `${med.genericName} ${med.strength}`,
              quantity: Number(qty),
              dosageSig: dosageInstructions,
            },
          ],
        }),
      });
      toast.success(`e-Prescription ${res.rxCode} created & patient SMS queued!`);
      setOpen(false);
      setPatientName("");
      setDiagnosisNotes("");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create prescription");
    }
  }

  async function handleRefillReminder(id: string) {
    try {
      const res = await apiRequest<{ rxCode: string }>(
        `/api/v1/sales/prescriptions/${id}/send-refill-reminder`,
        { method: "POST" },
      );
      toast.success(`Refill SMS queued for ${res.rxCode}!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send reminder");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t(locale, "rxTitle")}</h1>
          <p className="text-sm text-muted-foreground">
            {t(locale, "rxSubtitle")}
          </p>
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button disabled={!accessToken}>
              <Plus className="mr-2 h-4 w-4" /> {t(locale, "newRx")}
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-xl">
            <form onSubmit={handleCreateRx}>
              <DialogHeader>
                <DialogTitle>Issue Digital Prescription (e-Rx)</DialogTitle>
                <DialogDescription>
                  Notifies the patient by SMS and prepares 1-click FEFO dispensing at the pharmacy counter.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 py-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Branch *</Label>
                  <Select value={branchId} onValueChange={(v) => v && setBranchId(v)}>
                    <SelectTrigger className="w-full"><SelectValue placeholder="Select branch" /></SelectTrigger>
                    <SelectContent>
                      {branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Patient Full Name *</Label>
                  <Input required value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder="Dawit Alemayehu" />
                </div>
                <div className="space-y-1.5">
                  <Label>Patient Phone (for SMS)</Label>
                  <Input value={patientPhone} onChange={(e) => setPatientPhone(e.target.value)} placeholder="+251911..." />
                </div>
                <div className="space-y-1.5">
                  <Label>Prescribing Doctor *</Label>
                  <Input required value={doctorName} onChange={(e) => setDoctorName(e.target.value)} placeholder="Dr. Hanna Bekele" />
                </div>
                <div className="space-y-1.5">
                  <Label>Doctor License #</Label>
                  <Input value={doctorLicense} onChange={(e) => setDoctorLicense(e.target.value)} placeholder="EFDA-MD-2026" />
                </div>
                <div className="space-y-1.5">
                  <Label>Next Refill Date (Chronic Meds)</Label>
                  <Input type="date" value={refillDate} onChange={(e) => setRefillDate(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Prescribed Medicine *</Label>
                  <Select value={medicineId} onValueChange={(v) => v && setMedicineId(v)}>
                    <SelectTrigger className="w-full"><SelectValue placeholder="Choose medicine..." /></SelectTrigger>
                    <SelectContent>
                      {medicines.map((m) => (
                        <SelectItem key={m.id} value={m.id}>{m.genericName} {m.strength}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Qty / Packs *</Label>
                  <Input type="number" min="1" required value={qty} onChange={(e) => setQty(e.target.value)} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Dosage & Counseling Instructions (Sig) *</Label>
                  <Input required value={dosageInstructions} onChange={(e) => setDosageInstructions(e.target.value)} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Clinical Notes (Optional)</Label>
                  <Input value={diagnosisNotes} onChange={(e) => setDiagnosisNotes(e.target.value)} placeholder="Check blood pressure at next refill" />
                </div>
              </div>
              <DialogFooter><Button type="submit">Save & Notify Patient</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Stethoscope className="h-4 w-4 text-emerald-600" />
            Digital Prescription Queue ({rxList.length})
          </CardTitle>
          <CardDescription>Click "{t(locale, "dispensePos")}" to auto-populate the POS checkout screen</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rx Code</TableHead>
                <TableHead>Patient</TableHead>
                <TableHead>Doctor</TableHead>
                <TableHead>Medicines & Dosage</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rxList.map((rx) => (
                <TableRow key={rx.id}>
                  <TableCell className="font-mono text-xs font-semibold">{rx.rxCode}</TableCell>
                  <TableCell>
                    <div className="font-medium">{rx.patientName}</div>
                    <div className="text-xs text-muted-foreground">{rx.patientPhone || "-"}</div>
                  </TableCell>
                  <TableCell className="text-xs">
                    <div>{rx.doctorName}</div>
                    <div className="text-muted-foreground">{formatDateByMode(rx.createdAt, calendarMode, locale)}</div>
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="font-medium">{rx.items.map((i) => `${i.medicineName} ×${i.quantity}`).join(", ")}</div>
                    <div className="text-muted-foreground">{rx.dosageInstructions}</div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={rx.status === "DISPENSED" ? "default" : "secondary"}>{rx.status}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      {rx.status === "PENDING" && (
                        <Button
                          size="sm"
                          onClick={() => router.push(`/dashboard/pos?rx=${encodeURIComponent(rx.rxCode)}`)}
                        >
                          <ScanBarcode className="mr-1.5 h-3.5 w-3.5" /> Dispense in POS
                        </Button>
                      )}
                      {rx.patientPhone && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRefillReminder(rx.id)}
                          title="Send Patient Refill SMS"
                        >
                          <BellRing className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
