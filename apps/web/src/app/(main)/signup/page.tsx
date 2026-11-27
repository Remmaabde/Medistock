"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, CheckCircle2, Mail, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/medistock/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest } from "@/lib/api-client";
import { type SessionContext, type SessionUser, useSessionStore } from "@/stores/session-store";

export default function SignUpPharmacyPage() {
  const router = useRouter();
  const setSession = useSessionStore((s) => s.setSession);

  const [step, setStep] = useState<"register" | "otp">("register");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("+2519");
  const [password, setPassword] = useState("");
  const [otpChannel, setOtpChannel] = useState<"EMAIL" | "PHONE">("EMAIL");
  const [orgName, setOrgName] = useState("");
  const [tinNumber, setTinNumber] = useState("");
  const [efdaLicense, setEfdaLicense] = useState("");
  const [mainBranchName, setMainBranchName] = useState("Bole Main Branch");
  const [city, setCity] = useState("Addis Ababa");
  const [subCity, setSubCity] = useState("Bole");
  const [loading, setLoading] = useState(false);

  const [otpCode, setOtpCode] = useState("");
  const [maskedDest, setMaskedDest] = useState("");
  const [devOtpPreview, setDevOtpPreview] = useState<string | null>(null);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const authRes = await apiRequest<{
        accessToken: string;
        refreshToken: string;
        user: SessionUser;
        context: SessionContext;
        verification?: {
          channel: "EMAIL" | "PHONE";
          destination: string;
          devOtpPreview?: string;
        };
      }>("/api/v1/auth/register-owner", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ fullName, email, phone, password, otpChannel }),
      });

      setSession({
        ...authRes,
        availableTenants: [
          {
            tenantId: authRes.context.tenantId,
            role: authRes.context.role,
            hasAllBranchAccess: true,
            allowedBranchIds: [],
          },
        ],
      });

      await apiRequest("/api/v1/tenants/organizations/bootstrap", {
        method: "POST",
        body: JSON.stringify({
          name: orgName,
          tinNumber: tinNumber || undefined,
          efdaLicenseNumber: efdaLicense || undefined,
          phone: phone || undefined,
          email,
          mainBranchName,
          city,
          subCity,
        }),
      });

      setMaskedDest(authRes.verification?.destination ?? email);
      setDevOtpPreview(authRes.verification?.devOtpPreview ?? null);
      setStep("otp");
      toast.success(`OTP sent via ${otpChannel}!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await apiRequest("/api/v1/auth/verify-otp", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ email, code: otpCode }),
      });
      toast.success("Account verified! Entering MediStock Command Center...");
      router.push("/dashboard/pharmacy");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "OTP verification failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    try {
      const res = await apiRequest<{ destination: string; devOtpPreview?: string }>(
        "/api/v1/auth/resend-otp",
        {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({ email, channel: otpChannel }),
        },
      );
      setMaskedDest(res.destination);
      setDevOtpPreview(res.devOtpPreview ?? null);
      toast.success("A new OTP code has been sent");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not resend OTP");
    }
  }

  if (step === "otp") {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="fixed right-4 top-4 z-50"><ThemeToggle /></div>
        <Card className="w-full max-w-md shadow-lg">
          <CardHeader className="space-y-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white">
              {otpChannel === "PHONE" ? <Smartphone className="h-6 w-6" /> : <Mail className="h-6 w-6" />}
            </div>
            <CardTitle className="text-xl">Verify Your {otpChannel === "PHONE" ? "Phone" : "Email"}</CardTitle>
            <CardDescription>
              We sent a 6-digit verification code to <span className="font-medium text-foreground">{maskedDest}</span>
            </CardDescription>
            {devOtpPreview && (
              <Badge variant="secondary" className="mx-auto mt-1 font-mono">
                DEV OTP Preview: {devOtpPreview}
              </Badge>
            )}
          </CardHeader>
          <form onSubmit={handleVerifyOtp}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>6-Digit Verification Code</Label>
                <Input
                  required
                  maxLength={6}
                  minLength={6}
                  className="text-center font-mono text-lg tracking-widest"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                />
              </div>
            </CardContent>
            <CardFooter className="flex flex-col gap-2">
              <Button type="submit" className="w-full gap-2" disabled={loading}>
                <CheckCircle2 className="h-4 w-4" />
                {loading ? "Verifying..." : "Verify & Open Pharmacy Dashboard"}
              </Button>
              <div className="flex w-full justify-between text-xs">
                <Button type="button" variant="link" size="sm" className="px-0" onClick={handleResendOtp}>
                  Resend OTP
                </Button>
                <Button type="button" variant="link" size="sm" className="px-0 text-muted-foreground" onClick={() => router.push("/dashboard/pharmacy")}>
                  Verify later
                </Button>
              </div>
            </CardFooter>
          </form>
        </Card>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="fixed right-4 top-4 z-50"><ThemeToggle /></div>
      <Card className="w-full max-w-2xl shadow-lg">
        <CardHeader className="space-y-1">
          <div className="flex items-center gap-2 text-emerald-600">
            <Building2 className="h-5 w-5" />
            <span className="text-sm font-semibold">MediStock Ethiopia</span>
          </div>
          <CardTitle className="text-2xl">Register Your Pharmacy Organization</CardTitle>
          <CardDescription>
            Creates your isolated tenant workspace, owner account, main branch, and sends OTP verification.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleRegister}>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Owner Full Name</Label>
              <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Dr. Selamawit Tadesse" />
            </div>
            <div className="space-y-2">
              <Label>Owner Email</Label>
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="owner@pharmacy.et" />
            </div>
            <div className="space-y-2">
              <Label>Phone Number</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+251911223344" />
            </div>
            <div className="space-y-2">
              <Label>Password (min 8 chars)</Label>
              <PasswordInput minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>

            <div className="space-y-2">
              <Label>Send Verification OTP Via</Label>
              <Select value={otpChannel} onValueChange={(v) => v && setOtpChannel(v as "EMAIL" | "PHONE")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EMAIL">Email OTP</SelectItem>
                  <SelectItem value="PHONE">Phone SMS OTP</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Pharmacy Legal / Business Name</Label>
              <Input required value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Selam Pharmacy PLC" />
            </div>
            <div className="space-y-2">
              <Label>TIN Number (Optional)</Label>
              <Input value={tinNumber} onChange={(e) => setTinNumber(e.target.value)} placeholder="0012345678" />
            </div>
            <div className="space-y-2">
              <Label>EFDA License Ref (Optional)</Label>
              <Input value={efdaLicense} onChange={(e) => setEfdaLicense(e.target.value)} placeholder="EFDA-AA-2026-001" />
            </div>

            <div className="space-y-2">
              <Label>Main Branch Name</Label>
              <Input required value={mainBranchName} onChange={(e) => setMainBranchName(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2">
                <Label>City</Label>
                <Input value={city} onChange={(e) => setCity(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Sub-City</Label>
                <Input value={subCity} onChange={(e) => setSubCity(e.target.value)} />
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-3">
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Provisioning Workspace & Sending OTP..." : "Create Pharmacy Workspace"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Already registered?{" "}
              <Link href="/signin" className="font-medium text-emerald-600 hover:underline">
                Sign in here
              </Link>
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
