export type Locale = "en" | "am";
export type CalendarMode = "GREGORIAN" | "ETHIOPIAN" | "DUAL";

export function formatEtb(amount: number): string {
  return new Intl.NumberFormat("en-ET", {
    style: "currency",
    currency: "ETB",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDateByMode(
  dateInput: Date | string,
  mode: CalendarMode = "DUAL",
  locale: Locale = "en",
): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "-";

  const greg = new Intl.DateTimeFormat(locale === "am" ? "am-ET" : "en-GB", {
    timeZone: "Africa/Addis_Ababa",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);

  const eth = new Intl.DateTimeFormat(
    locale === "am" ? "am-ET-u-ca-ethiopic" : "en-US-u-ca-ethiopic",
    {
      timeZone: "Africa/Addis_Ababa",
      year: "numeric",
      month: "short",
      day: "numeric",
    },
  )
    .format(date)
    .replace("ERA1", "E.C.");

  if (mode === "GREGORIAN") return greg;
  if (mode === "ETHIOPIAN") return eth;
  return `${greg} (${eth})`;
}

const DICTIONARY = {
  en: {
    brandName: "MediStock",
    brandTagline: "Ethiopian Pharmacy SaaS",
    commandCenter: "Pharmacy Command Center",
    posTerminal: "POS Terminal",
    medicineCatalog: "Medicine Catalog",
    batchesFefo: "Batches & FEFO Stock",
    expiryWatch: "Expiry & Recall Watch",
    suppliers: "Suppliers",
    purchasesGrn: "Purchase Orders & GRN",
    salesReturns: "Sales & Returns",
    reportsAudit: "Reports & Audit Trail",
    employees: "Employees & Roles",
    settings: "Pharmacy & Tax Settings",
    signIn: "Sign In",
    signOut: "Sign Out",
    selectBranch: "Select Branch",
    allBranches: "All Branches",
    todaySales: "Net Revenue (14d)",
    expiringSoon: "Expiring ≤ 30 Days",
    expiredBlocked: "Expired (Blocked)",
    activeBranches: "Active Branches",
    aiTitle: "MediStock AI Pharmacy Copilot",
    aiSubtitle: "Ask about revenue, Telebirr vs Cash split, expiry risks, or reorder priorities.",
    aiPlaceholder: "Ask: What batches expire soon or summarize sales?",
    aiAskButton: "Ask AI Copilot",
    manageStaff: "Manage Staff",
    openSettings: "Open Settings",
    openPos: "Open POS",
    viewReports: "View Z-Reports",
  },
  am: {
    brandName: "ሜዲስቶክ",
    brandTagline: "የፋርማሲ አስተዳደር ሥርዓት",
    commandCenter: "የፋርማሲ ዋና መቆጣጠሪያ",
    posTerminal: "የሽያጭ መመዝገቢያ (POS)",
    medicineCatalog: "የመድኃኒት ዝርዝር",
    batchesFefo: "ባች እና FEFO ክምችት",
    expiryWatch: "የመጠቀሚያ ጊዜ ክትትል",
    suppliers: "አቅራቢዎች",
    purchasesGrn: "ግዥ እና ዕቃ መቀበያ",
    salesReturns: "ሽያጭ እና ተመላሽ",
    reportsAudit: "ሪፖርቶች እና ኦዲት",
    employees: "ሠራተኞች እና ሚናዎች",
    settings: "የፋርማሲ እና ታክስ ቅንብር",
    signIn: "ግባ",
    signOut: "ውጣ",
    selectBranch: "ቅርንጫፍ ይምረጡ",
    allBranches: "ሁሉም ቅርንጫፎች",
    todaySales: "ጠቅላላ ሽያጭ (14 ቀን)",
    expiringSoon: "≤ 30 ቀን የሚያልቅባቸው",
    expiredBlocked: "ጊዜያቸው ያለፈባቸው (ታግደዋል)",
    activeBranches: "ንቁ ቅርንጫፎች",
    aiTitle: "ሜዲስቶክ AI የፋርማሲ አማካሪ",
    aiSubtitle: "ስለ ሽያጭ፣ ቴሌብር/ጥሬ ገንዘብ ሪፖርት፣ እና ጊዜያቸው ስለሚያልቁ መድኃኒቶች ይጠይቁ።",
    aiPlaceholder: "ለምሳሌ፡ የሽያጭ እና የመጠቀሚያ ጊዜ ማጠቃለያ ስጠኝ",
    aiAskButton: "AI ጠይቅ",
    manageStaff: "ሠራተኞችን ያስተዳድሩ",
    openSettings: "ቅንብሮችን ክፈት",
    openPos: "POS ክፈት",
    viewReports: "ሪፖርቶችን ይመልከቱ",
  },
} as const;

export type TranslationKey = keyof (typeof DICTIONARY)["en"];

export function t(locale: Locale, key: TranslationKey): string {
  return DICTIONARY[locale][key] ?? DICTIONARY.en[key];
}
