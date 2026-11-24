import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Globe,
  Lock,
  PackageCheck,
  Pill,
  ReceiptText,
  ScanBarcode,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Truck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const CORE_CAPABILITIES = [
  {
    icon: ScanBarcode,
    title: "High-Speed POS & Ethiopian Payments",
    desc: "Barcode scanning, server-authoritative ETB pricing, configurable tax rules (0% Exempt / 15% VAT / TOT), Cash change math, Chapa & Telebirr Direct APIs, and crisp printable PDF receipts.",
  },
  {
    icon: PackageCheck,
    title: "FEFO Batch Engine & Oversell Lock",
    desc: "Allocates earliest-expiring stock first using pessimistic PostgreSQL row locks (SELECT ... FOR UPDATE). Expired, quarantined, and recalled batches are physically blocked from POS sale.",
  },
  {
    icon: ClipboardCheck,
    title: "Strict PO vs. Goods Receiving (GRN)",
    desc: "Purchase Orders never inflate inventory. Only confirmed multi-line Goods Received Notes with verified batch numbers, expiry dates, and unit costs create sellable stock atomically.",
  },
  {
    icon: ShieldAlert,
    title: "Instant Recalls & Immutable Ledger",
    desc: "Issue an organization-wide batch recall in one click across every branch. Every stock change writes an append-only audit movement—never silent manual overwrites.",
  },
  {
    icon: Globe,
    title: "Built for Ethiopia (ETB · EN/አማ · ዓ.ም)",
    desc: "Dual English and Amharic interface, Ethiopian Birr (ETB) currency formatting, Africa/Addis_Ababa time, dual Gregorian + Ethiopic dates, and AfroMessage SMS receipts & OTPs.",
  },
  {
    icon: ReceiptText,
    title: "CQRS Financial Z-Reports & Audit Trail",
    desc: "Asynchronous RabbitMQ projections power daily Cash vs. Telebirr Z-Reports, tax summaries, SMS/Email delivery logs, and end-to-end correlation-ID audit trails.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Onboard Pharmacy & Branches",
    detail: "Register your organization with OTP verification, configure VAT/Exempt presets, add Addis Ababa or regional branches, and assign branch-scoped staff roles.",
  },
  {
    step: "02",
    title: "Order & Receive Verified Batches",
    detail: "Manage EPSS and private importers, issue Purchase Orders, and confirm multi-line GRNs that atomically post batches and expiry dates into Inventory.",
  },
  {
    step: "03",
    title: "Dispense via FEFO POS + Digital Pay",
    detail: "Scan barcodes, enforce prescription references on controlled drugs, accept Cash, Telebirr, or Chapa, print thermal/PDF receipts, and send customer SMS confirmations.",
  },
  {
    step: "04",
    title: "Track Expiry, Recalls & Z-Reports",
    detail: "Monitor 30/60/90-day expiry buckets, quarantine recalled batches across branches, process controlled returns, and review daily financial summaries.",
  },
];

const MICROSERVICES = [
  { name: "Identity Service", port: "3001", db: "medistock_identity", role: "JWT Rotation, RBAC, OTP, Employees" },
  { name: "Tenant Service", port: "3002", db: "medistock_tenant", role: "Organizations, Branches, Tax Configs" },
  { name: "Catalog Service", port: "3003", db: "medistock_catalog", role: "Global + Custom Drugs, Cold Chain, Barcodes" },
  { name: "Inventory Service", port: "3004", db: "medistock_inventory", role: "FEFO Engine, Batches, Ledger, Recalls" },
  { name: "Procurement Service", port: "3005", db: "medistock_procurement", role: "Suppliers, POs, Atomic GRN Workbench" },
  { name: "Sales Service", port: "3006", db: "medistock_sales", role: "POS Saga, Chapa/Telebirr, Receipts, Returns" },
  { name: "Notification Service", port: "3007", db: "medistock_notification", role: "SMTP Email, AfroMessage SMS, Alerts" },
  { name: "Reporting Service", port: "3008", db: "medistock_reporting", role: "CQRS Z-Reports, Charts, Audit Trail" },
];

export default function MediStockHomePage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
              <Pill className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight">MediStock</span>
              <span className="ml-2 hidden rounded bg-emerald-600/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 sm:inline-block">
                Ethiopia SaaS
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a href="#features" className="hover:text-foreground">Capabilities</a>
            <a href="#workflow" className="hover:text-foreground">Pharmacy Workflow</a>
            <a href="#architecture" className="hover:text-foreground">Microservices & Security</a>
          </nav>

          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/signin">Sign In</Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
              <Link href="/dashboard/pharmacy">Dashboard</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/signup">
                Register Pharmacy <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="border-b bg-muted/20 py-14 sm:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="space-y-6 lg:col-span-7">
            <Badge variant="outline" className="gap-1.5 border-emerald-600/30 bg-emerald-600/5 px-3 py-1 text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Multi-Tenant Pharmacy ERP · FEFO · EFDA Audit Ready · ETB
            </Badge>

            <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
              Zero Expired Stock Sold.{" "}
              <span className="text-emerald-600">Total Multi-Branch Pharmacy Control.</span>
            </h1>

            <p className="max-w-2xl text-base text-muted-foreground sm:text-lg">
              MediStock is a real-world pharmacy management SaaS built for Ethiopian pharmacies and multi-branch chains.
              Unify Point of Sale, FEFO batch inventory, EPSS & importer procurement, Telebirr/Chapa payments, and strict database-level tenant isolation in one reliable platform.
            </p>

            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/signup">
                  <Building2 className="mr-2 h-4 w-4" />
                  Register Your Pharmacy
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/dashboard/pharmacy">
                  Open Command Center
                </Link>
              </Button>
              <Button asChild size="lg" variant="ghost">
                <Link href="/dashboard/pos">
                  <ScanBarcode className="mr-2 h-4 w-4" />
                  POS Terminal
                </Link>
              </Button>
            </div>

            <div className="flex flex-wrap gap-6 pt-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> PostgreSQL Row-Level Security</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Concurrent Oversell Protection</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> English & አማርኛ + ዓ.ም Dates</span>
            </div>
          </div>

          {/* System Guarantee Card */}
          <div className="lg:col-span-5">
            <Card className="border-emerald-600/20 shadow-lg">
              <CardHeader className="border-b bg-muted/30 pb-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Lock className="h-4 w-4 text-emerald-600" />
                  Production Pharmacy Invariants
                </CardTitle>
                <CardDescription>
                  Enforced inside backend transactions & PostgreSQL—not fragile UI checks.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-5 text-sm">
                <div className="flex items-start gap-3">
                  <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-semibold">Automated FEFO & Expiry Gate</p>
                    <p className="text-xs text-muted-foreground">
                      Batches are row-locked in Addis Ababa local date order; expired or recalled lots are impossible to dispense.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Truck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  <div>
                    <p className="font-semibold">Immutable Stock Movement Ledger</p>
                    <p className="text-xs text-muted-foreground">
                      Every GRN receipt, POS sale, return, damage write-off, and stock count leaves a permanent auditable trail.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-semibold">Ethiopian Digital Pay & SMS Receipts</p>
                    <p className="text-xs text-muted-foreground">
                      Native Chapa, Telebirr H5/Fabric RSA integration, AfroMessage SMS confirmations, and mobile-ready REST APIs.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-purple-600" />
                  <div>
                    <p className="font-semibold">Zero Cross-Tenant Data Leakage</p>
                    <p className="text-xs text-muted-foreground">
                      Every tenant resource carries server-derived JWT claims plus PostgreSQL FORCE ROW LEVEL SECURITY.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-10 max-w-2xl space-y-2">
          <Badge variant="secondary">Real-World Pharmacy Operations</Badge>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Everything a Single Pharmacy or Multi-Branch Chain Needs
          </h2>
          <p className="text-sm text-muted-foreground">
            Designed around clinical safety, financial accountability, and fast counter throughput.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {CORE_CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <Card key={cap.title} className="transition hover:border-emerald-500/40">
                <CardHeader>
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-600/10 text-emerald-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <CardTitle className="text-base">{cap.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{cap.desc}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Operational Workflow */}
      <section id="workflow" className="border-y bg-muted/20 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 space-y-2">
            <Badge variant="secondary">End-to-End Lifecycle</Badge>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">How MediStock Runs Your Daily Pharmacy Flow</h2>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item) => (
              <div key={item.step} className="rounded-xl border bg-card p-5">
                <span className="font-mono text-2xl font-bold text-emerald-600">{item.step}</span>
                <h3 className="mt-2 font-semibold">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Microservices & Architecture */}
      <section id="architecture" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <Badge variant="secondary">Domain-Driven Microservices</Badge>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              8 Independent Services. 8 Isolated PostgreSQL Databases.
            </h2>
            <p className="max-w-2xl text-sm text-muted-foreground">
              Communicates over versioned REST APIs and RabbitMQ Transactional Outbox events with Dead-Letter Queues—if Reporting pauses, POS checkout never stops.
            </p>
          </div>
          <Button asChild variant="outline">
            <Link href="/dashboard/reports">Inspect Live Audit & Reports</Link>
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MICROSERVICES.map((svc) => (
            <div key={svc.name} className="rounded-lg border bg-card p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">{svc.name}</span>
                <Badge variant="outline" className="font-mono text-[11px]">:{svc.port}</Badge>
              </div>
              <div className="mt-1 font-mono text-[11px] text-emerald-600">{svc.db}</div>
              <p className="mt-2 text-xs text-muted-foreground">{svc.role}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t bg-muted/30 py-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <Pill className="h-4 w-4 text-emerald-600" />
            <span>© {new Date().getFullYear()} MediStock Pharmacy SaaS Platform</span>
          </div>
          <div className="flex flex-wrap gap-4">
            <Link href="/signin" className="hover:text-foreground">Sign In</Link>
            <Link href="/signup" className="hover:text-foreground">Register Pharmacy</Link>
            <Link href="/dashboard/pharmacy" className="hover:text-foreground">Command Center</Link>
            <Link href="/dashboard/catalog" className="hover:text-foreground">Medicine Catalog</Link>
            <Link href="/dashboard/pos" className="hover:text-foreground">POS Terminal</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
