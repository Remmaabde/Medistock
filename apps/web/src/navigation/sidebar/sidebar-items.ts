import {
  Activity,
  ArrowLeftRight,
  Building2,
  CalendarClock,
  ChartBar,
  ClipboardList,
  LayoutDashboard,
  type LucideIcon,
  Package,
  Pill,
  ReceiptText,
  ScanBarcode,
  Settings,
  Stethoscope,
  Truck,
  Users,
} from "lucide-react";
import type { TranslationKey } from "@/lib/ethiopia";

export type NavBadge = "new" | "updated" | "soon";

export interface NavSubItem {
  id: string;
  title: string;
  titleKey?: TranslationKey;
  url: string;
  icon?: LucideIcon;
  badge?: NavBadge;
  disabled?: boolean;
  newTab?: boolean;
}

interface NavItemBase {
  id: string;
  title: string;
  titleKey?: TranslationKey;
  icon?: LucideIcon;
  badge?: NavBadge;
  disabled?: boolean;
  newTab?: boolean;
}

export interface NavMainLinkItem extends NavItemBase {
  url: string;
  subItems?: never;
}

export interface NavMainParentItem extends NavItemBase {
  subItems: NavSubItem[];
}

export type NavMainItem = NavMainLinkItem | NavMainParentItem;

export interface NavGroup {
  id: number;
  label?: string;
  labelKey?: TranslationKey;
  items: NavMainItem[];
}

export const sidebarItems: NavGroup[] = [
  {
    id: 1,
    label: "Pharmacy Operations",
    labelKey: "grpOperations",
    items: [
      {
        id: "pharmacy-home",
        title: "Command Center",
        titleKey: "commandCenter",
        url: "/dashboard/pharmacy",
        icon: LayoutDashboard,
      },
      {
        id: "pos-terminal",
        title: "POS Terminal",
        titleKey: "posTerminal",
        url: "/dashboard/pos",
        icon: ScanBarcode,
        badge: "new",
      },
      {
        id: "prescriptions",
        title: "Doctor e-Prescriptions",
        titleKey: "prescriptions",
        url: "/dashboard/prescriptions",
        icon: Stethoscope,
        badge: "new",
      },
      {
        id: "sales-history",
        title: "Sales & Returns",
        titleKey: "salesReturns",
        url: "/dashboard/sales",
        icon: ReceiptText,
      },
    ],
  },
  {
    id: 2,
    label: "Inventory & FEFO",
    labelKey: "grpInventory",
    items: [
      {
        id: "medicine-catalog",
        title: "Medicine Catalog",
        titleKey: "medicineCatalog",
        url: "/dashboard/catalog",
        icon: Pill,
      },
      {
        id: "batches-stock",
        title: "Batches & FEFO",
        titleKey: "batchesFefo",
        url: "/dashboard/batches",
        icon: Package,
      },
      {
        id: "branch-transfers",
        title: "Branch Transfers",
        titleKey: "transfers",
        url: "/dashboard/transfers",
        icon: ArrowLeftRight,
        badge: "new",
      },
      {
        id: "stock-count",
        title: "Physical Stock Count",
        titleKey: "stockCount",
        url: "/dashboard/stock-count",
        icon: ClipboardList,
      },
      {
        id: "expiry-watch",
        title: "Expiry & Recalls",
        titleKey: "expiryWatch",
        url: "/dashboard/expiry",
        icon: CalendarClock,
      },
    ],
  },
  {
    id: 3,
    label: "Procurement",
    labelKey: "grpProcurement",
    items: [
      {
        id: "suppliers",
        title: "Suppliers",
        titleKey: "suppliers",
        url: "/dashboard/suppliers",
        icon: Truck,
      },
      {
        id: "purchases",
        title: "POs & Receiving (GRN)",
        titleKey: "purchasesGrn",
        url: "/dashboard/purchases",
        icon: ClipboardList,
      },
    ],
  },
  {
    id: 4,
    label: "Compliance & Admin",
    labelKey: "grpAdmin",
    items: [
      {
        id: "claims",
        title: "CBHI & Credit Claims",
        titleKey: "claims",
        url: "/dashboard/claims",
        icon: ReceiptText,
        badge: "new",
      },
      {
        id: "reports",
        title: "Financial & EFDA Reports",
        titleKey: "reportsAudit",
        url: "/dashboard/reports",
        icon: ChartBar,
      },
      {
        id: "employees",
        title: "Employees & Roles",
        titleKey: "employees",
        url: "/dashboard/employees",
        icon: Users,
      },
      {
        id: "settings",
        title: "Branches & Tax Settings",
        titleKey: "settings",
        url: "/dashboard/settings",
        icon: Settings,
      },
      {
        id: "org-setup",
        title: "Switch / Register Pharmacy",
        titleKey: "registerPharmacy",
        url: "/signup",
        icon: Building2,
      },
      {
        id: "system-health",
        title: "Sign In",
        titleKey: "signIn",
        url: "/signin",
        icon: Activity,
      },
    ],
  },
];
