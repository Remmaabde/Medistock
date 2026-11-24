"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CircleUser, CreditCard, EllipsisVertical, LogOut, MessageSquareDot, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { apiRequest } from "@/lib/api-client";
import { formatEtb } from "@/lib/ethiopia";
import { getInitials } from "@/lib/utils";
import { useSessionStore } from "@/stores/session-store";

export function NavUser({
  user,
}: {
  readonly user: {
    readonly name: string;
    readonly email: string;
    readonly avatar: string;
  };
}) {
  const router = useRouter();
  const { isMobile } = useSidebar();
  const { context, refreshToken, clearSession } = useSessionStore();

  const [accountOpen, setAccountOpen] = useState(false);
  const [billingOpen, setBillingOpen] = useState(false);

  async function handleLogout() {
    try {
      if (refreshToken) {
        await apiRequest("/api/v1/auth/logout", {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({ refreshToken }),
        });
      }
    } catch {
      // ignore network failure
    } finally {
      clearSession();
      toast.success("Signed out safely");
      router.push("/signin");
    }
  }

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                size="lg"
                className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              >
                <Avatar className="h-8 w-8 rounded-lg grayscale">
                  <AvatarImage src={user.avatar || undefined} alt={user.name} />
                  <AvatarFallback className="rounded-lg">{getInitials(user.name)}</AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">{user.name}</span>
                  <span className="text-muted-foreground truncate text-xs">{user.email}</span>
                </div>
                <EllipsisVertical className="ml-auto size-4" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
              side={isMobile ? "bottom" : "right"}
              align="end"
              sideOffset={4}
            >
              <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                  <Avatar className="h-8 w-8 rounded-lg">
                    <AvatarImage src={user.avatar || undefined} alt={user.name} />
                    <AvatarFallback className="rounded-lg">{getInitials(user.name)}</AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{user.name}</span>
                    <span className="text-muted-foreground truncate text-xs">{user.email}</span>
                  </div>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => setAccountOpen(true)}>
                  <CircleUser />
                  Account & Permissions
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setBillingOpen(true)}>
                  <CreditCard />
                  SaaS Plan & Billing
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push("/dashboard/reports")}>
                  <MessageSquareDot />
                  Notifications & Logs
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout}>
                <LogOut />
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      {/* Account Context Modal */}
      <Dialog open={accountOpen} onOpenChange={setAccountOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              Account & Tenant Security Context
            </DialogTitle>
            <DialogDescription>Server-verified JWT claims active in your session.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="space-y-1.5 rounded-lg border bg-muted/30 p-3">
              <div><span className="text-muted-foreground">Operator:</span> <strong>{user.name}</strong></div>
              <div><span className="text-muted-foreground">Email:</span> {user.email}</div>
              <div><span className="text-muted-foreground">Role:</span> <Badge>{context?.role ?? "GUEST"}</Badge></div>
              <div className="font-mono text-xs text-muted-foreground">Tenant ID: {context?.tenantId ?? "-"}</div>
              <div className="font-mono text-xs text-muted-foreground">Active Branch: {context?.activeBranchId ?? "All / Default"}</div>
            </div>
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                Granted Permissions ({context?.permissions.length ?? 0})
              </p>
              <div className="flex max-h-32 flex-wrap gap-1 overflow-y-auto">
                {context?.permissions.map((p) => (
                  <Badge key={p} variant="outline" className="font-mono text-[10px]">{p}</Badge>
                ))}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* SaaS Billing Modal */}
      <Dialog open={billingOpen} onOpenChange={setBillingOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-emerald-600" />
              MediStock SaaS Plan & Billing
            </DialogTitle>
            <DialogDescription>Organization subscription & Ethiopian payment options.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div className="space-y-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Growth Multi-Branch Plan</span>
                <Badge className="bg-emerald-600">ACTIVE</Badge>
              </div>
              <div className="text-2xl font-bold">
                {formatEtb(4500)} <span className="text-xs font-normal text-muted-foreground">/ month</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Includes up to 3 branches, FEFO batch engine, PO/GRN procurement, Chapa/Telebirr POS, and AI Copilot.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => { setBillingOpen(false); router.push("/dashboard/settings"); }}>
                Manage Branches & Tax Settings
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
