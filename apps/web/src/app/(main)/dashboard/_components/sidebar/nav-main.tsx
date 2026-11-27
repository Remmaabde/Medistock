"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { cn } from "cn";
import {
  Bell,
  Building2,
  CheckCheck,
  ChevronRight,
  ClipboardCheck,
  MailIcon,
  Pill,
  PlusCircleIcon,
  ScanBarcode,
  Truck,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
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
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { apiRequest } from "@/lib/api-client";
import { type Locale, t } from "@/lib/ethiopia";
import type {
  NavBadge,
  NavGroup,
  NavMainItem,
  NavMainLinkItem,
  NavMainParentItem,
} from "@/navigation/sidebar/sidebar-items";
import { useSessionStore } from "@/stores/session-store";

interface NavMainProps {
  readonly items: readonly NavGroup[];
}
interface NavItemProps {
  readonly item: NavMainItem;
  readonly isItemActive: (item: NavMainItem) => boolean;
  readonly isSubItemActive: (url: string) => boolean;
  readonly isSubmenuOpen: (item: NavMainParentItem) => boolean;
  readonly locale: Locale;
}
interface NavLinkItemProps {
  readonly item: NavMainLinkItem;
  readonly isActive: boolean;
  readonly showIconFallback: boolean;
  readonly locale: Locale;
}
interface NavLinkIconProps {
  readonly item: NavMainLinkItem;
  readonly showFallback: boolean;
}
interface NavDropdownItemProps {
  readonly locale: Locale;
  readonly item: NavMainParentItem;
  readonly isActive: boolean;
  readonly isSubItemActive: (url: string) => boolean;
}
interface NavCollapsibleItemProps {
  readonly locale: Locale;
  readonly item: NavMainParentItem;
  readonly isActive: boolean;
  readonly defaultOpen: boolean;
  readonly isSubItemActive: (url: string) => boolean;
}

interface PharmacyNotification {
  id: string;
  category: string;
  severity: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

function CollapsedIconFallback({ title }: { title: string }) {
  return (
    <span className="flex size-4 shrink-0 items-center justify-center rounded-xs text-[10px] font-medium outline">
      {title.slice(0, 1)}
    </span>
  );
}

function hasSubItems(item: NavMainItem): item is NavMainParentItem {
  return Boolean(item.subItems?.length);
}

export function NavMain({ items }: NavMainProps) {
  const path = usePathname();
  const router = useRouter();
  const accessToken = useSessionStore((s) => s.accessToken);
  const locale = useSessionStore((s) => s.locale);

  const [inboxOpen, setInboxOpen] = useState(false);
  const [notifications, setNotifications] = useState<PharmacyNotification[]>([]);

  const loadInbox = useCallback(async () => {
    if (!accessToken) {
      setNotifications([]);
      return;
    }
    try {
      const rows = await apiRequest<PharmacyNotification[]>("/api/v1/notifications");
      setNotifications(rows);
    } catch {
      // silent if notification-service is offline
    }
  }, [accessToken]);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  async function markRead(id: string) {
    try {
      await apiRequest(`/api/v1/notifications/${id}/read`, { method: "PATCH" });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not mark notification read");
    }
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const isItemActive = (item: NavMainItem) => {
    if (hasSubItems(item)) {
      return item.subItems.some((sub) => path.startsWith(sub.url));
    }
    return path === item.url;
  };

  const isSubItemActive = (url: string) => path === url;
  const isSubmenuOpen = (item: NavMainParentItem) => item.subItems.some((sub) => path.startsWith(sub.url));

  return (
    <>
      <SidebarGroup>
        <SidebarGroupContent className="flex flex-col gap-2">
          <SidebarMenu>
            <SidebarMenuItem className="flex items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    tooltip="Quick Create"
                    className="bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground min-w-8 duration-200 ease-linear"
                  >
                    <PlusCircleIcon />
                    <span>{t(locale, "quickCreate")}</span>
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="right" align="start" className="w-56">
                  <DropdownMenuLabel>Quick Pharmacy Actions</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem onClick={() => router.push("/dashboard/pos")}>
                      <ScanBarcode className="mr-2 h-4 w-4 text-emerald-600" />
                      New POS Sale
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push("/dashboard/purchases")}>
                      <ClipboardCheck className="mr-2 h-4 w-4 text-blue-600" />
                      Receive Goods (GRN) / PO
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push("/dashboard/catalog")}>
                      <Pill className="mr-2 h-4 w-4 text-purple-600" />
                      Add Medicine to Catalog
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push("/dashboard/suppliers")}>
                      <Truck className="mr-2 h-4 w-4 text-amber-600" />
                      Register Supplier
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push("/dashboard/employees")}>
                      <Users className="mr-2 h-4 w-4 text-sky-600" />
                      Invite Employee
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push("/dashboard/settings")}>
                      <Building2 className="mr-2 h-4 w-4 text-zinc-600" />
                      Add Branch / Tax Rule
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>

              <Button
                size="icon"
                className="relative h-9 w-9 shrink-0 group-data-[collapsible=icon]:opacity-0"
                variant="outline"
                onClick={() => {
                  void loadInbox();
                  setInboxOpen(true);
                }}
                title="Pharmacy Alerts & Notifications Inbox"
              >
                <MailIcon />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
                <span className="sr-only">Inbox</span>
              </Button>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>

      {items.map((group) => (
        <SidebarGroup key={group.id}>
          {group.label && (
            <SidebarGroupLabel className="group-data-[collapsible=icon]:pointer-events-none">
              {group.labelKey ? t(locale, group.labelKey) : group.label}
            </SidebarGroupLabel>
          )}
          <SidebarGroupContent>
            <SidebarMenu>
              {group.items.map((item) => (
                <NavItem
                  key={item.id}
                  item={item}
                  isItemActive={isItemActive}
                  isSubItemActive={isSubItemActive}
                  isSubmenuOpen={isSubmenuOpen}
                  locale={locale}
                />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}

      {/* Live Alerts & Notification Inbox Dialog */}
      <Dialog open={inboxOpen} onOpenChange={setInboxOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-emerald-600" />
              Pharmacy Alerts & Event Inbox ({notifications.length})
            </DialogTitle>
            <DialogDescription>
              Real-time alerts streamed via RabbitMQ (Recalls, POS receipts, GRNs, Staff invites).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2.5">
            {!accessToken ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Sign in to view your pharmacy alerts.
              </p>
            ) : notifications.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No alerts yet. Complete a POS sale, GRN, or recall to see real-time RabbitMQ alerts!
              </p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={cn(
                    "flex items-start justify-between gap-3 rounded-lg border p-3 text-sm",
                    !n.isRead && "border-emerald-500/40 bg-emerald-500/5",
                  )}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant={n.severity === "CRITICAL" ? "destructive" : "secondary"}>
                        {n.category}
                      </Badge>
                      <span className="font-semibold">{n.title}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{n.message}</p>
                  </div>
                  {!n.isRead && (
                    <Button size="sm" variant="ghost" onClick={() => markRead(n.id)} title="Mark as read">
                      <CheckCheck className="h-4 w-4 text-emerald-600" />
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function NavItem({ item, isItemActive, isSubItemActive, isSubmenuOpen, locale }: NavItemProps) {
  const { state, isMobile } = useSidebar();
  const isCollapsedDesktop = state === "collapsed" && !isMobile;

  if (!hasSubItems(item)) {
    return <NavLinkItem item={item} isActive={isItemActive(item)} showIconFallback={isCollapsedDesktop} locale={locale} />;
  }
  if (isCollapsedDesktop) {
    return <NavDropdownItem item={item} isActive={isItemActive(item)} isSubItemActive={isSubItemActive} locale={locale} />;
  }
  return (
    <NavCollapsibleItem
      locale={locale}
      item={item}
      isActive={isItemActive(item)}
      defaultOpen={isSubmenuOpen(item)}
      isSubItemActive={isSubItemActive}
    />
  );
}

function NavLinkItem({ item, isActive, showIconFallback, locale }: NavLinkItemProps) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild aria-disabled={item.disabled} tooltip={item.title} isActive={isActive}>
        <Link
          prefetch={false}
          href={item.url}
          target={item.newTab ? "_blank" : undefined}
          rel={item.newTab ? "noreferrer" : undefined}
        >
          <NavLinkIcon item={item} showFallback={showIconFallback} />
          <span>{item.titleKey ? t(locale, item.titleKey) : item.title}</span>
        </Link>
      </SidebarMenuButton>
      <NavItemBadge badge={item.badge} />
    </SidebarMenuItem>
  );
}

function NavLinkIcon({ item, showFallback }: NavLinkIconProps) {
  const Icon = item.icon;
  if (Icon) return <Icon />;
  if (showFallback) return <CollapsedIconFallback title={item.title} />;
  return null;
}

function NavDropdownItem({ item, isActive, isSubItemActive, locale }: NavDropdownItemProps) {
  const Icon = item.icon;
  return (
    <SidebarMenuItem>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <SidebarMenuButton tooltip={item.title} isActive={isActive} disabled={item.disabled}>
            {Icon ? <Icon /> : <CollapsedIconFallback title={item.title} />}
            <span>{item.titleKey ? t(locale, item.titleKey) : item.title}</span>
          </SidebarMenuButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" align="start" sideOffset={12} className="w-48">
          <DropdownMenuGroup>
            {item.subItems.map((subItem) => {
              const SubIcon = subItem.icon;
              return (
                <DropdownMenuItem key={subItem.id} asChild disabled={subItem.disabled}>
                  <Link
                    prefetch={false}
                    href={subItem.url}
                    target={subItem.newTab ? "_blank" : undefined}
                    rel={subItem.newTab ? "noreferrer" : undefined}
                    aria-current={isSubItemActive(subItem.url) ? "page" : undefined}
                    className="flex items-center gap-2"
                  >
                    {SubIcon && <SubIcon />}
                    <span>{subItem.title}</span>
                  </Link>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  );
}

function NavCollapsibleItem({ item, isActive, defaultOpen, isSubItemActive, locale }: NavCollapsibleItemProps) {
  const Icon = item.icon;
  return (
    <Collapsible asChild defaultOpen={defaultOpen} className="group/collapsible">
      <SidebarMenuItem>
        <CollapsibleTrigger asChild>
          <SidebarMenuButton tooltip={item.title} isActive={isActive} disabled={item.disabled}>
            {Icon && <Icon />}
            <span>{item.titleKey ? t(locale, item.titleKey) : item.title}</span>
            <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
          </SidebarMenuButton>
        </CollapsibleTrigger>
        <NavItemBadge badge={item.badge} />
        <CollapsibleContent>
          <SidebarMenuSub>
            {item.subItems.map((subItem) => {
              const SubIcon = subItem.icon;
              return (
                <SidebarMenuSubItem key={subItem.id}>
                  <SidebarMenuSubButton
                    asChild
                    aria-disabled={subItem.disabled}
                    isActive={isSubItemActive(subItem.url)}
                  >
                    <Link
                      prefetch={false}
                      href={subItem.url}
                      target={subItem.newTab ? "_blank" : undefined}
                      rel={subItem.newTab ? "noreferrer" : undefined}
                    >
                      {SubIcon && <SubIcon />}
                      <span>{subItem.title}</span>
                    </Link>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              );
            })}
          </SidebarMenuSub>
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  );
}

function NavItemBadge({ badge }: { badge?: NavBadge }) {
  if (!badge) return null;
  return (
    <SidebarMenuBadge
      className={cn(
        "rounded-sm border px-1.5 capitalize",
        badge === "new" &&
          "border-emerald-600/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
        badge === "soon" && "border-zinc-500/20 bg-zinc-500/10 text-zinc-600 dark:text-zinc-300",
        badge === "updated" && "border-blue-600/20 bg-blue-500/10 text-blue-700 dark:text-blue-300",
      )}
    >
      {badge}
    </SidebarMenuBadge>
  );
}
