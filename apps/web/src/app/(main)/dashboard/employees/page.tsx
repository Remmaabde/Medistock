"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Shield, UserCheck } from "lucide-react";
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
import { PasswordInput } from "@/components/ui/password-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiRequest } from "@/lib/api-client";
import { t } from "@/lib/ethiopia";
import { useSessionStore } from "@/stores/session-store";

interface EmployeeMembership {
  id: string;
  role: string;
  status: string;
  hasAllBranchAccess: boolean;
  allowedBranchIds: string[];
  user: {
    id: string;
    email: string;
    fullName: string;
    phone?: string | null;
  };
}

const ROLES = [
  "BRANCH_MANAGER",
  "PHARMACIST",
  "PHARMACY_TECHNICIAN",
  "CASHIER",
  "ACCOUNTANT",
];

export default function EmployeesPage() {
  const { accessToken, locale } = useSessionStore();
  const [employees, setEmployees] = useState<EmployeeMembership[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("+2519");
  const [role, setRole] = useState("PHARMACIST");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [hasAllBranchAccess, setHasAllBranchAccess] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadEmployees = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const data = await apiRequest<EmployeeMembership[]>("/api/v1/auth/employees");
      setEmployees(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load employees");
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadEmployees();
  }, [loadEmployees]);

  async function handleCreateEmployee(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest("/api/v1/auth/employees", {
        method: "POST",
        body: JSON.stringify({
          fullName,
          email,
          phone: phone || undefined,
          role,
          temporaryPassword,
          hasAllBranchAccess,
        }),
      });
      toast.success("Employee added to organization");
      setOpen(false);
      setFullName("");
      setEmail("");
      setTemporaryPassword("");
      await loadEmployees();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add employee");
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleStatus(emp: EmployeeMembership) {
    const nextStatus = emp.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    try {
      await apiRequest(`/api/v1/auth/employees/${emp.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      toast.success(`Employee marked ${nextStatus}`);
      await loadEmployees();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update employee");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t(locale, "employeesTitle")}</h1>
          <p className="text-sm text-muted-foreground">
            {t(locale, "employeesSubtitle")}
          </p>
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button disabled={!accessToken}>
              <Plus className="mr-2 h-4 w-4" />
              {t(locale, "addEmployee")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <form onSubmit={handleCreateEmployee}>
              <DialogHeader>
                <DialogTitle>Add Pharmacy Staff Member</DialogTitle>
                <DialogDescription>
                  Assign role-based permissions inside your active pharmacy organization.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="space-y-2">
                  <Label>Full Name</Label>
                  <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Tigist Haile" />
                </div>
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tigist@pharmacy.et" />
                </div>
                <div className="space-y-2">
                  <Label>Phone</Label>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Role</Label>
                  <Select value={role} onValueChange={(v) => v && setRole(v)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Temporary Password (min 8 chars)</Label>
                  <PasswordInput
                    required
                    minLength={8}
                    value={temporaryPassword}
                    onChange={(e) => setTemporaryPassword(e.target.value)}
                  />
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={hasAllBranchAccess}
                    onChange={(e) => setHasAllBranchAccess(e.target.checked)}
                  />
                  Grant access to all branches in this organization
                </label>
              </div>
              <DialogFooter>
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Saving..." : "Create Staff Account"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserCheck className="h-4 w-4 text-emerald-600" />
            Organization Members ({employees.length})
          </CardTitle>
          <CardDescription>Only employees belonging to your current tenant are visible.</CardDescription>
        </CardHeader>
        <CardContent>
          {!accessToken ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Please sign in to manage employees.</p>
          ) : loading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Loading staff directory...</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Branch Scope</TableHead>
                  <TableHead>{t(locale, "status")}</TableHead>
                  <TableHead className="text-right">{t(locale, "actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {employees.map((emp) => (
                  <TableRow key={emp.id}>
                    <TableCell className="font-medium">{emp.user.fullName}</TableCell>
                    <TableCell>{emp.user.email}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="gap-1">
                        <Shield className="h-3 w-3" />
                        {emp.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {emp.hasAllBranchAccess ? "All Branches" : `${emp.allowedBranchIds.length} Branch(es)`}
                    </TableCell>
                    <TableCell>
                      <Badge variant={emp.status === "ACTIVE" ? "default" : "destructive"}>
                        {emp.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {emp.role !== "ORG_OWNER" && (
                        <Button size="sm" variant="ghost" onClick={() => toggleStatus(emp)}>
                          {emp.status === "ACTIVE" ? "Suspend" : "Activate"}
                        </Button>
                      )}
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
