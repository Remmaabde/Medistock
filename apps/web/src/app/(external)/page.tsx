import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  Globe,
  Lock,
  PackageCheck,
  Pill,
  ScanBarcode,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  TrendingUp,
} from "lucide-react";
import { ThemeToggle } from "@/components/medistock/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const HIGHLIGHTS = [
  {
    icon: ScanBarcode,
    title: "Fast Pharmacy POS & Local Payments",
    desc: "Barcode checkout with Box/Strip/Tablet splitting, Cash, Telebirr, CBE Birr, Chapa, and Community Health Insurance (CBHI) split billing.",
  },
  {
    icon: PackageCheck,
    title: "Automated FEFO Expiry Control",
    desc: "Always dispenses earliest-expiring stock first while physically blocking expired or recalled lots from counter sale.",
  },
  {
    icon: ClipboardCheck,
    title: "Supplier Credit & GRN Margin Guard",
    desc: "Track Net-30/60 supplier installments and automatically warn pharmacists if rising wholesale prices squeeze retail margins.",
  },
  {
    icon: ShieldAlert,
    title: "EFDA Controlled Register & Recalls",
    desc: "Enforces prescriber license, patient ID, and Rx serial on Narcotics & Psychotropics with one-click EFDA Register CSV/PDF export.",
  },
  {
    icon: FileSpreadsheet,
    title: "CBHI & Corporate Credit Claims",
    desc: "Track insurer coverage vs. patient co-pay at checkout, export monthly claim statements, and reconcile settlements cleanly.",
  },
  {
    icon: Globe,
    title: "English & አማርኛ + Dual Calendar",
    desc: "Full bilingual workspace, ETB currency, 58mm/80mm thermal receipts with Ethiopian dates, and SMS confirmations.",
  },
];

const IMPACT_PILLARS = [
  {
    icon: TrendingUp,
    title: "Eliminate Expiry Write-Offs",
    detail: "Real-time 30/60/90-day expiry watchlists, FEFO counter allocation, and instant branch-to-branch transfers move stock before it expires.",
  },
  {
    icon: ShieldCheck,
    title: "Prevent Counter Errors & Stock Loss",
    detail: "Drug interaction alerts, INN generic substitution, and an immutable stock ledger protect patients and eliminate silent inventory shrinkage.",
  },
  {
    icon: Building2,
    title: "Built for Single Shops to 20-Branch Chains",
    detail: "Manage one pharmacy or scale across Addis Ababa and regional branches with strict organization isolation and daily Z-reports.",
  },
];

export default function PublicLandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <Pill className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight">MediStock</span>
          </Link>

          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a href="#features" className="hover:text-foreground">System Capabilities</a>
            <a href="#impact" className="hover:text-foreground">Why MediStock</a>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm"><Link href="/signin">Sign In</Link></Button>
            <Button asChild size="sm">
              <Link href="/signup">Register Pharmacy <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Link>
            </Button>
          </div>
        </div>
      </header>

      <section className="border-b bg-muted/20 py-16 sm:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="space-y-6 lg:col-span-7">
            <Badge variant="outline" className="gap-1.5 border-emerald-600/30 bg-emerald-600/5 px-3 py-1 text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" /> Built for Ethiopian Pharmacies · ETB · FEFO · CBHI &amp; EFDA Ready
            </Badge>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
              Protect Patients. Stop Expiry Loss.{" "}
              <span className="text-emerald-600">Run Every Branch With Clarity.</span>
            </h1>
            <p className="max-w-2xl text-base text-muted-foreground sm:text-lg">
              MediStock helps pharmacies across Ethiopia manage multi-branch inventory, FEFO batch dispensing, supplier credit &amp; GRNs, Telebirr &amp; CBHI checkout, and EFDA controlled-drug registers—all in one secure workspace.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/signup"><Building2 className="mr-2 h-4 w-4" /> Register Your Pharmacy</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/signin">Sign In to Workspace</Link>
              </Button>
            </div>
            <div className="flex flex-wrap gap-6 pt-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Strictly Isolated Pharmacy Data</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> English &amp; አማርኛ</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> 58mm/80mm Thermal Receipts</span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <Card className="border-emerald-600/20 shadow-lg">
              <CardHeader className="border-b bg-muted/30">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Lock className="h-4 w-4 text-emerald-600" /> Why Pharmacies Trust MediStock
                </CardTitle>
                <CardDescription>Sign in to access your private branch dashboard &amp; POS.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-5 text-sm">
                <div className="flex items-start gap-3">
                  <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-semibold">Zero Expired Drugs Sold</p>
                    <p className="text-xs text-muted-foreground">Earliest-expiring batches are picked automatically while expired stock is blocked.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  <div>
                    <p className="font-semibold">Telebirr, Chapa &amp; CBHI Insurance</p>
                    <p className="text-xs text-muted-foreground">Split insurance coverage from patient co-pay and send instant SMS receipts.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-purple-600" />
                  <div>
                    <p className="font-semibold">Private Organization Isolation</p>
                    <p className="text-xs text-muted-foreground">Your prices, suppliers, patients, and sales are strictly isolated to your pharmacy.</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-10 max-w-2xl space-y-2">
          <Badge variant="secondary">Built for Daily Pharmacy Operations</Badge>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Everything Your Pharmacy Team Needs</h2>
        </div>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {HIGHLIGHTS.map((h) => {
            const Icon = h.icon;
            return (
              <Card key={h.title}>
                <CardHeader>
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-600/10 text-emerald-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <CardTitle className="text-base">{h.title}</CardTitle>
                </CardHeader>
                <CardContent><p className="text-sm text-muted-foreground">{h.desc}</p></CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <section id="impact" className="border-t bg-muted/20 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 space-y-2 text-center">
            <Badge variant="secondary">Operational Impact</Badge>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">How MediStock Protects Margin &amp; Patient Care</h2>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {IMPACT_PILLARS.map((p) => {
              const Icon = p.icon;
              return (
                <Card key={p.title}>
                  <CardHeader>
                    <Icon className="mb-2 h-6 w-6 text-emerald-600" />
                    <CardTitle className="text-base">{p.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">{p.detail}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
          <div className="mt-10 text-center">
            <Button asChild size="lg">
              <Link href="/signup">Onboard Your Pharmacy Today <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
          </div>
        </div>
      </section>

      <footer className="border-t py-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
          <div className="flex items-center gap-2"><Pill className="h-4 w-4 text-emerald-600" /> © {new Date().getFullYear()} MediStock Pharmacy Systems</div>
          <div className="flex gap-4">
            <Link href="/signin" className="hover:text-foreground">Sign In</Link>
            <Link href="/signup" className="hover:text-foreground">Register Pharmacy</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
