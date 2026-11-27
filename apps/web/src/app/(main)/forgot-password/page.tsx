"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, KeyRound } from "lucide-react";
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

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<"request" | "reset">("request");
  const [identifier, setIdentifier] = useState("");
  const [channel, setChannel] = useState<"EMAIL" | "PHONE">("EMAIL");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [devOtpPreview, setDevOtpPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleRequestRecovery(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; devOtpPreview?: string }>(
        "/api/v1/auth/forgot-password",
        {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({ identifier, channel }),
        },
      );
      setDevOtpPreview(res.devOtpPreview ?? null);
      toast.success(res.message);
      setStep("reset");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send recovery code");
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }
    setLoading(true);
    try {
      await apiRequest("/api/v1/auth/reset-password", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ identifier, code, newPassword }),
      });
      toast.success("Password recovered! Please sign in with your new password.");
      router.push("/signin");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Recovery failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="fixed right-4 top-4 z-50"><ThemeToggle /></div>
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <KeyRound className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl">Recover Your MediStock Account</CardTitle>
          <CardDescription>
            {step === "request"
              ? "Enter your registered email or +251 phone number to receive a 6-digit recovery code."
              : "Enter the 6-digit recovery OTP and choose a new password."}
          </CardDescription>
          {devOtpPreview && (
            <Badge variant="secondary" className="mx-auto font-mono">
              DEV Recovery OTP: {devOtpPreview}
            </Badge>
          )}
        </CardHeader>

        {step === "request" ? (
          <form onSubmit={handleRequestRecovery}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Email or Phone (+251...)</Label>
                <Input
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="pharmacist@pharmacy.et or +251911223344"
                />
              </div>
              <div className="space-y-2">
                <Label>Send Recovery OTP Via</Label>
                <Select value={channel} onValueChange={(v) => v && setChannel(v as "EMAIL" | "PHONE")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EMAIL">Email OTP</SelectItem>
                    <SelectItem value="PHONE">Phone SMS OTP</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
            <CardFooter className="flex flex-col gap-3">
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Sending Code..." : "Send Recovery Code"}
              </Button>
              <Link href="/signin" className="text-xs text-muted-foreground hover:underline">
                Back to Sign In
              </Link>
            </CardFooter>
          </form>
        ) : (
          <form onSubmit={handleResetPassword}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>6-Digit Recovery Code</Label>
                <Input
                  required
                  minLength={6}
                  maxLength={6}
                  className="text-center font-mono text-lg tracking-widest"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="123456"
                />
              </div>
              <div className="space-y-2">
                <Label>New Password (min 8 chars)</Label>
                <PasswordInput required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Confirm New Password</Label>
                <PasswordInput required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              </div>
            </CardContent>
            <CardFooter className="flex flex-col gap-2">
              <Button type="submit" className="w-full gap-2" disabled={loading}>
                <CheckCircle2 className="h-4 w-4" />
                {loading ? "Resetting..." : "Reset Password & Sign In"}
              </Button>
              <Button type="button" variant="link" size="sm" onClick={() => setStep("request")}>
                Try a different email or phone
              </Button>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  );
}
