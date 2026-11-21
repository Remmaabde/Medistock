import {
  Activity,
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
  Truck,
  Users,
} from "lucide-react";

export type NavBadge = "new" | "updated" | "soon";

export interface NavSubItem {
  id: string;
  title: string;
  url: string;
  icon?: LucideIcon;
  badge?: NavBadge;
  disabled?: boolean;
  newTab?: boolean;
}

interface NavItemBase {
  id: string;
  title: string;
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
  items: NavMainItem[];
}

export const sidebarItems: NavGroup[] = [
  {
    id: 1,
    label: "Pharmacy Operations",
    items: [
      {
        id: "pharmacy-home",
        title: "Command Center",
        url: "/dashboard/pharmacy",
        icon: LayoutDashboard,
      },
      {
        id: "pos-terminal",
        title: "POS Terminal",
        url: "/dashboard/pos",
        icon: ScanBarcode,
        badge: "new",
      },
      {
        id: "sales-history",
        title: "Sales & Returns",
        url: "/dashboard/sales",
        icon: ReceiptText,
      },
    ],
  },
  {
    id: 2,
    label: "Inventory & FEFO",
    items: [
      {
        id: "medicine-catalog",
        title: "Medicine Catalog",
        url: "/dashboard/catalog",
        icon: Pill,
      },
      {
        id: "batches-stock",
        title: "Batches & FEFO",
        url: "/dashboard/batches",
        icon: Package,
      },
      {
        id: "expiry-watch",
        title: "Expiry & Recalls",
        url: "/dashboard/expiry",
        icon: CalendarClock,
      },
    ],
  },
  {
    id: 3,
    label: "Procurement",
    items: [
      {
        id: "suppliers",
        title: "Suppliers",
        url: "/dashboard/suppliers",
        icon: Truck,
      },
      {
        id: "purchases",
        title: "POs & Receiving (GRN)",
        url: "/dashboard/purchases",
        icon: ClipboardList,
      },
    ],
  },
  {
    id: 4,
    label: "Compliance & Admin",
    items: [
      {
        id: "reports",
        title: "Financial & EFDA Reports",
        url: "/dashboard/reports",
        icon: ChartBar,
      },
      {
        id: "employees",
        title: "Employees & Roles",
        url: "/dashboard/employees",
        icon: Users,
      },
      {
        id: "settings",
        title: "Branches & Tax Settings",
        url: "/dashboard/settings",
        icon: Settings,
      },
      {
        id: "org-setup",
        title: "Switch / Register Pharmacy",
        url: "/signup",
        icon: Building2,
      },
      {
        id: "system-health",
        title: "Sign In",
        url: "/signin",
        icon: Activity,
      },
    ],
  },
];
