"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, Pill, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { ThemeToggle } from "@/components/medistock/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { apiRequest } from "@/lib/api-client";
import { type AvailableTenant, type SessionContext, type SessionUser, useSessionStore } from "@/stores/session-store";

export default function SignInPage() {
  const router = useRouter();
  const setSession = useSessionStore((s) => s.setSession);

  const [step, setStep] = useState<"login" | "first-password">("login");
  const [email, setEmail] = useState("abebe@selampharmacy.et");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await apiRequest<{
        accessToken: string;
        refreshToken: string;
        user: SessionUser;
        context: SessionContext;
        availableTenants: AvailableTenant[];
      }>("/api/v1/auth/login", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ email, password }),
      });

      setSession(data);

      if (data.user.mustChangePassword) {
        toast.info("First-time login: please set a personal password.");
        setStep("first-password");
        setLoading(false);
        return;
      }

      toast.success(`Welcome back, ${data.user.fullName}`);
      router.push("/dashboard/pharmacy");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleFirstPasswordChange(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmNewPassword) {
      toast.error("Passwords do not match");
      return;
    }
    setLoading(true);
    try {
      await apiRequest("/api/v1/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          currentPassword: password,
          newPassword,
        }),
      });
      toast.success("Personal password set! Entering workspace...");
      router.push("/dashboard/pharmacy");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Password update failed");
    } finally {
      setLoading(false);
    }
  }

  if (step === "first-password") {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="fixed right-4 top-4 z-50"><ThemeToggle /></div>
        <Card className="w-full max-w-md shadow-lg">
          <CardHeader className="space-y-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-600 text-white">
              <KeyRound className="h-6 w-6" />
            </div>
            <CardTitle className="text-xl">First-Time Login Security</CardTitle>
            <CardDescription>
              Replace your temporary invitation password with a private password before accessing pharmacy records.
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleFirstPasswordChange}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>New Password (min 8 chars)</Label>
                <PasswordInput required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Confirm New Password</Label>
                <PasswordInput required minLength={8} value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} />
              </div>
            </CardContent>
            <CardFooter>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Saving..." : "Save Password & Continue"}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="fixed right-4 top-4 z-50"><ThemeToggle /></div>
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <Pill className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl">Sign in to MediStock</CardTitle>
          <CardDescription>Multi-Tenant Ethiopian Pharmacy Management Platform</CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="pharmacist@pharmacy.et" />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link href="/forgot-password" className="text-xs font-medium text-emerald-600 hover:underline">
                  Forgot password?
                </Link>
              </div>
              <PasswordInput id="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            </div>
            <div className="flex items-center gap-2 rounded-md border bg-muted/40 p-2.5 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Protected by PostgreSQL Row-Level Security &amp; JWT Token Rotation</span>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-3">
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Signing in..." : "Sign In"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              New pharmacy organization?{" "}
              <Link href="/signup" className="font-medium text-emerald-600 hover:underline">
                Register your pharmacy
              </Link>
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
