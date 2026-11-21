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
    todaySales: "Today's Sales",
    expiringSoon: "Expiring ≤ 30 Days",
    lowStockItems: "Low Stock Alerts",
    activeBranches: "Active Branches",
  },
  am: {
    brandName: "ሜዲስቶክ",
    brandTagline: "የፋርማሲ አስተዳደር ሥርዓት",
    commandCenter: "ዋና መቆጣጠሪያ",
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
    todaySales: "የዛሬ ሽያጭ",
    expiringSoon: "≤ 30 ቀን የሚያልቅባቸው",
    lowStockItems: "አነስተኛ ክምችት",
    activeBranches: "ንቁ ቅርንጫፎች",
  },
} as const;

export type TranslationKey = keyof (typeof DICTIONARY)["en"];

export function t(locale: Locale, key: TranslationKey): string {
  return DICTIONARY[locale][key] ?? DICTIONARY.en[key];
}
