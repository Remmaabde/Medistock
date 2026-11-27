import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { AppSidebar } from "@/app/(main)/dashboard/_components/sidebar/app-sidebar";
import { AuthGate } from "@/components/medistock/auth-gate";
import { TenantBranchBar } from "@/components/medistock/tenant-branch-bar";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { getPreference } from "@/server/server-actions";
import { LayoutControls } from "./_components/header/layout-controls";
import { SearchDialog } from "./_components/header/search-dialog";
import { ThemeSwitcher } from "./_components/header/theme-switcher";

export default async function Layout({ children }: Readonly<{ children: ReactNode }>) {
  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get("sidebar_state")?.value !== "false";
  const [variant, collapsible] = await Promise.all([
    getPreference("sidebar_variant"),
    getPreference("sidebar_collapsible"),
  ]);

  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <AppSidebar variant={variant} collapsible={collapsible} />
      <SidebarInset
        className={cn(
          "medistock-dashboard-inset overflow-x-clip",
          "max-[113rem]:peer-data-[variant=inset]:mr-2! min-[101rem]:peer-data-[variant=inset]:peer-data-[state=collapsed]:mr-2!",
        )}
      >
        <header
          className={cn(
            "medistock-dashboard-header flex min-h-12 shrink-0 items-center gap-2 border-b py-1.5 transition-[width,height] ease-linear",
            "rounded-t-[inherit] bg-background/90 backdrop-blur-md",
          )}
        >
          <div className="flex w-full flex-wrap items-center justify-between gap-2 px-4 lg:px-6">
            <div className="flex items-center gap-1 lg:gap-2">
              <SidebarTrigger className="-ml-1" />
              <Separator orientation="vertical" className="mx-2 data-[orientation=vertical]:h-4" />
              <SearchDialog />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <TenantBranchBar />
              <LayoutControls />
              <ThemeSwitcher />
            </div>
          </div>
        </header>
        <div className="h-full p-4 md:p-6"><AuthGate>{children}</AuthGate></div>
      </SidebarInset>
    </SidebarProvider>
  );
}
