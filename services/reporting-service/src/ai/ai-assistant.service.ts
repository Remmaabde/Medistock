import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedJwtUser } from '../auth/jwt-auth.guard';

export class AskAiDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  question!: string;

  @IsOptional()
  @IsIn(['en', 'am'])
  locale?: 'en' | 'am';
}

interface BatchRecord {
  medicineId: string;
  batchNumber: string;
  expiryDate: string;
  quantityAvailable: number;
  purchasePriceEtb: number;
  status: string;
}

interface ExpiryPayload {
  expired?: BatchRecord[];
  critical30Days?: BatchRecord[];
  warning90Days?: BatchRecord[];
  quarantinedOrRecalled?: BatchRecord[];
}

interface CatalogMed {
  id: string;
  genericName: string;
  strength: string;
  reorderLevel: number;
  sellingPriceEtb: number;
}

@Injectable()
export class AiAssistantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async ask(
    user: AuthenticatedJwtUser,
    dto: AskAiDto,
    authHeader: string,
    correlationId: string,
  ) {
    const locale = dto.locale ?? 'en';

    const summaries = await this.prisma.withTenantRls(user.tenantId, (tx) =>
      tx.dailySalesSummary.findMany({
        where: { tenantId: user.tenantId },
        orderBy: { summaryDate: 'desc' },
        take: 14,
      }),
    );

    const salesMetrics = summaries.reduce(
      (acc, s) => ({
        orders: acc.orders + s.orderCount,
        grossSalesEtb: acc.grossSalesEtb + Number(s.grossSalesEtb),
        netSalesEtb: acc.netSalesEtb + Number(s.netSalesEtb),
        taxEtb: acc.taxEtb + Number(s.taxEtb),
        cashEtb: acc.cashEtb + Number(s.cashTotalEtb),
        telebirrEtb: acc.telebirrEtb + Number(s.telebirrEtb),
        otherDigitalEtb: acc.otherDigitalEtb + Number(s.otherDigitalEtb),
        refundsEtb: acc.refundsEtb + Number(s.refundTotalEtb),
      }),
      {
        orders: 0,
        grossSalesEtb: 0,
        netSalesEtb: 0,
        taxEtb: 0,
        cashEtb: 0,
        telebirrEtb: 0,
        otherDigitalEtb: 0,
        refundsEtb: 0,
      },
    );

    const invUrl = this.config.get<string>('INVENTORY_SERVICE_URL', 'http://localhost:3004');
    const catUrl = this.config.get<string>('CATALOG_SERVICE_URL', 'http://localhost:3003');

    let expiry: ExpiryPayload = {};
    let batches: BatchRecord[] = [];
    let catalog: CatalogMed[] = [];

    try {
      const [expRes, batchRes, catRes] = await Promise.all([
        fetch(`${invUrl}/api/v1/inventory/expiry-dashboard`, {
          headers: { Authorization: authHeader, 'x-correlation-id': correlationId },
          signal: AbortSignal.timeout(3000),
        }),
        fetch(`${invUrl}/api/v1/inventory/batches`, {
          headers: { Authorization: authHeader, 'x-correlation-id': correlationId },
          signal: AbortSignal.timeout(3000),
        }),
        fetch(`${catUrl}/api/v1/catalog/medicines?limit=100`, {
          headers: { Authorization: authHeader, 'x-correlation-id': correlationId },
          signal: AbortSignal.timeout(3000),
        }),
      ]);
      if (expRes.ok) expiry = (await expRes.json()) as ExpiryPayload;
      if (batchRes.ok) batches = (await batchRes.json()) as BatchRecord[];
      if (catRes.ok) catalog = ((await catRes.json()) as { data: CatalogMed[] }).data ?? [];
    } catch {
      // graceful fallback
    }

    const medMap = new Map(catalog.map((m) => [m.id, m]));
    const stockByMed = new Map<string, number>();
    for (const b of batches) {
      if (b.status === 'ACTIVE') {
        stockByMed.set(b.medicineId, (stockByMed.get(b.medicineId) ?? 0) + b.quantityAvailable);
      }
    }

    const lowStockMeds = catalog
      .map((m) => ({
        name: `${m.genericName} ${m.strength}`,
        currentQty: stockByMed.get(m.id) ?? 0,
        reorderLevel: m.reorderLevel,
      }))
      .filter((x) => x.currentQty <= x.reorderLevel)
      .slice(0, 8);

    const calcRiskValue = (list?: BatchRecord[]) =>
      (list ?? []).reduce((sum, b) => sum + b.quantityAvailable * Number(b.purchasePriceEtb || 0), 0);

    const contextSnapshot = {
      salesLast14Days: salesMetrics,
      avgOrderValueEtb:
        salesMetrics.orders > 0
          ? Number((salesMetrics.netSalesEtb / salesMetrics.orders).toFixed(2))
          : 0,
      expiredBatchCount: expiry.expired?.length ?? 0,
      expiredLossEtb: calcRiskValue(expiry.expired),
      expiringWithin30DaysCount: expiry.critical30Days?.length ?? 0,
      critical30RiskEtb: calcRiskValue(expiry.critical30Days),
      expiringWithin90DaysCount: expiry.warning90Days?.length ?? 0,
      warning90RiskEtb: calcRiskValue(expiry.warning90Days),
      quarantinedOrRecalledCount: expiry.quarantinedOrRecalled?.length ?? 0,
      criticalBatchesDetailed: (expiry.critical30Days ?? []).slice(0, 5).map((b) => ({
        medicine: medMap.get(b.medicineId)?.genericName ?? b.batchNumber,
        batchNumber: b.batchNumber,
        qty: b.quantityAvailable,
        expiryDate: b.expiryDate,
        atRiskEtb: b.quantityAvailable * Number(b.purchasePriceEtb || 0),
      })),
      lowStockMedicines: lowStockMeds,
    };

    const provider = this.config.get<string>('AI_PROVIDER', 'fallback');
    const apiUrl = this.config.get<string>('AI_API_URL', '').trim();
    const apiKey = this.config.get<string>('AI_API_KEY', '').trim();
    const model = this.config.get<string>('AI_MODEL', 'llama3.2');

    const systemPrompt = [
      'You are MediStock Pharmacy AI Copilot for Ethiopian pharmacies.',
      'Answer the user question directly and conversationally first; only give a full multi-section report if asked.',
      'Use ONLY the verified tenant JSON below for numbers. Never fabricate stock or prescribe drugs.',
      locale === 'am' ? 'Respond in clear Amharic (አማርኛ).' : 'Respond in clear English.',
      `Verified Tenant Snapshot: ${JSON.stringify(contextSnapshot)}`,
    ].join(' ');

    if (provider === 'ollama' && apiUrl) {
      try {
        const res = await fetch(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({
            model,
            stream: false,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: dto.question },
            ],
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { message?: { content?: string } };
          if (data.message?.content) {
            return { provider: `ollama:${model}`, answer: data.message.content, metrics: contextSnapshot };
          }
        }
      } catch {
        // fall through
      }
    }

    if (provider === 'openai_compatible' && apiUrl && apiKey) {
      try {
        const res = await fetch(apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: dto.question },
            ],
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
          const content = data.choices?.[0]?.message?.content;
          if (content) return { provider: `llm:${model}`, answer: content, metrics: contextSnapshot };
        }
      } catch {
        // fall through
      }
    }

    if (provider === 'gemini' && apiKey) {
      try {
        const geminiModel = model || 'gemini-2.0-flash';
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(15000),
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\nUser: ${dto.question}` }] }],
            }),
          },
        );
        if (res.ok) {
          const data = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) return { provider: `gemini:${geminiModel}`, answer: text, metrics: contextSnapshot };
        }
      } catch {
        // fall through
      }
    }

    return {
      provider: 'medistock-intent-copilot',
      answer: this.routeIntentAnswer(dto.question, locale, contextSnapshot),
      metrics: contextSnapshot,
    };
  }

  private routeIntentAnswer(
    question: string,
    locale: 'en' | 'am',
    ctx: {
      salesLast14Days: {
        orders: number;
        netSalesEtb: number;
        taxEtb: number;
        cashEtb: number;
        telebirrEtb: number;
        otherDigitalEtb: number;
        refundsEtb: number;
      };
      avgOrderValueEtb: number;
      expiredBatchCount: number;
      expiredLossEtb: number;
      expiringWithin30DaysCount: number;
      critical30RiskEtb: number;
      expiringWithin90DaysCount: number;
      warning90RiskEtb: number;
      quarantinedOrRecalledCount: number;
      criticalBatchesDetailed: Array<{
        medicine: string;
        batchNumber: string;
        qty: number;
        expiryDate: string;
        atRiskEtb: number;
      }>;
      lowStockMedicines: Array<{ name: string; currentQty: number; reorderLevel: number }>;
    },
  ): string {
    const q = question.trim().toLowerCase();
    const s = ctx.salesLast14Days;
    const digitalTotal = s.telebirrEtb + s.otherDigitalEtb;
    const digitalShare = s.netSalesEtb > 0 ? ((digitalTotal / s.netSalesEtb) * 100).toFixed(1) : '0.0';

    // 1. Conversational Greetings
    if (/^(hi|hey|hello|helo|yo|selam|salam|good morning|good afternoon|ሰላም|ታዲያስ)/.test(q)) {
      if (locale === 'am') {
        return [
          `ሰላም! እኔ የሜዲስቶክ AI የፋርማሲ አማካሪ ነኝ።`,
          `ባለፉት 14 ቀናት ፋርማሲዎ ETB ${s.netSalesEtb.toFixed(2)} (${s.orders} ደረሰኞች) ሽጧል።`,
          ``,
          `እነዚህን መጠየቅ ይችላሉ፡`,
          `• "የቴሌብር እና የጥሬ ገንዘብ ሽያጭ አሳየኝ"`,
          `• "በ30 ቀን ውስጥ የሚያልቁ መድኃኒቶች የትኞቹ ናቸው?"`,
          `• "መታዘዝ ያለባቸው መድኃኒቶች ምንድን ናቸው?"`,
          `• "ሙሉ ሪፖርት ስጠኝ"`,
        ].join('\n');
      }
      return [
        `Hey there! I'm your MediStock Pharmacy Copilot.`,
        `Quick live pulse: your pharmacy has recorded ETB ${s.netSalesEtb.toFixed(2)} across ${s.orders} sale(s) in the last 14 days, with ${ctx.expiringWithin30DaysCount} batch(es) expiring within 30 days.`,
        ``,
        `Try asking me something specific:`,
        `• "Break down our Cash vs Telebirr revenue and tax"`,
        `• "Which batches are expiring soon and how much ETB is at risk?"`,
        `• "What low-stock medicines should we reorder from suppliers?"`,
        `• "Give me a full executive pharmacy brief"`,
      ].join('\n');
    }

    // 2. Full Report / Executive Brief
    if (/(full|brief|summary|overview|everything|report|all|ሙሉ|ማጠቃለያ)/.test(q)) {
      return this.buildFullReport(locale, ctx, digitalShare);
    }

    // 3. Revenue / Sales / Cash / Telebirr / Tax
    if (/(revenue|sale|cash|telebirr|chapa|tax|vat|money|profit|payment|refund|ሽያጭ|ገንዘብ|ቴሌብር|ታክስ)/.test(q)) {
      if (locale === 'am') {
        return [
          `የፋይናንስ እና የክፍያ ዝርዝር (ያለፉት 14 ቀናት):`,
          `• ጠቅላላ የተጣራ ሽያጭ: ETB ${s.netSalesEtb.toFixed(2)} (${s.orders} ደረሰኞች)`,
          `• አማካይ የአንድ ደረሰኝ ዋጋ: ETB ${ctx.avgOrderValueEtb.toFixed(2)}`,
          `• ጥሬ ገንዘብ (Cash): ETB ${s.cashEtb.toFixed(2)}`,
          `• ቴሌብር (Telebirr): ETB ${s.telebirrEtb.toFixed(2)} | ሌላ ዲጂታል: ETB ${s.otherDigitalEtb.toFixed(2)} (${digitalShare}%)`,
          `• የተሰበሰበ ታክስ: ETB ${s.taxEtb.toFixed(2)} | ተመላሽ: ETB ${s.refundsEtb.toFixed(2)}`,
        ].join('\n');
      }
      return [
        `Financial & Payment Mix Breakdown (Last 14 Days):`,
        `• Net Sales: ETB ${s.netSalesEtb.toFixed(2)} across ${s.orders} receipt(s) (Avg Basket: ETB ${ctx.avgOrderValueEtb.toFixed(2)})`,
        `• Cash: ETB ${s.cashEtb.toFixed(2)} | Telebirr: ETB ${s.telebirrEtb.toFixed(2)} | Other Digital: ETB ${s.otherDigitalEtb.toFixed(2)}`,
        `• Digital Payment Adoption: ${digitalShare}%`,
        `• Tax Collected: ETB ${s.taxEtb.toFixed(2)} | Refunds Issued: ETB ${s.refundsEtb.toFixed(2)}`,
      ].join('\n');
    }

    // 4. Expiry / Recall / Capital at Risk
    if (/(expir|batch|recall|quarantine|loss|risk|waste|መጠቀሚያ|ባች|እግድ)/.test(q)) {
      const critLines =
        ctx.criticalBatchesDetailed.length > 0
          ? ctx.criticalBatchesDetailed
              .map((b) => `  - ${b.medicine} (${b.batchNumber}): ${b.qty} units exp ${b.expiryDate.slice(0, 10)} (ETB ${b.atRiskEtb.toFixed(2)})`)
              .join('\n')
          : '  - No batches expiring in the next 30 days.';
      return [
        `Expiry & Recall Risk Breakdown:`,
        `• Expired (Blocked from POS): ${ctx.expiredBatchCount} batch(es) — Cost value: ETB ${ctx.expiredLossEtb.toFixed(2)}`,
        `• Critical <= 30 Days: ${ctx.expiringWithin30DaysCount} batch(es) — ETB ${ctx.critical30RiskEtb.toFixed(2)} at risk`,
        `• Warning 31–90 Days: ${ctx.expiringWithin90DaysCount} batch(es) — ETB ${ctx.warning90RiskEtb.toFixed(2)}`,
        `• Quarantined / Recalled: ${ctx.quarantinedOrRecalledCount} batch(es)`,
        critLines,
      ].join('\n');
    }

    // 5. Reorder / Low Stock / Purchase
    if (/(reorder|low|stock|order|buy|supplier|epss|shortage|ክምችት|ግዥ|እጥረት)/.test(q)) {
      const lowLines =
        ctx.lowStockMedicines.length > 0
          ? ctx.lowStockMedicines
              .map((m) => `  - ${m.name}: ${m.currentQty} base unit(s) left (Threshold: ${m.reorderLevel})`)
              .join('\n')
          : '  - All monitored medicines are currently above reorder thresholds.';
      return [
        `Low-Stock & Reorder Recommendations:`,
        lowLines,
        ``,
        `Next Step: Open /dashboard/purchases -> "New Purchase Order" to request these from your suppliers.`,
      ].join('\n');
    }

    // 6. General / Open-Ended Question Fallback
    return [
      `You asked: "${question}"`,
      ``,
      `Right now I'm running in local deterministic rule mode (AI_PROVIDER=fallback), which handles live pharmacy numbers, sales splits, expiry risk, and reorder alerts—not open-ended general chat.`,
      `To enable full natural-language AI conversation:`,
      `• Free Local Private LLM: Install Ollama + set AI_PROVIDER=ollama in services/reporting-service/.env`,
      `• Cloud LLM: Set AI_PROVIDER=gemini (or openai_compatible) + AI_API_KEY in services/reporting-service/.env`,
      ``,
      `Meanwhile, ask me about "Telebirr vs Cash sales", "expiring batches", "what to reorder", or "full report"!`,
    ].join('\n');
  }

  private buildFullReport(
    locale: 'en' | 'am',
    ctx: {
      salesLast14Days: {
        orders: number;
        netSalesEtb: number;
        taxEtb: number;
        cashEtb: number;
        telebirrEtb: number;
        otherDigitalEtb: number;
        refundsEtb: number;
      };
      avgOrderValueEtb: number;
      expiredBatchCount: number;
      expiredLossEtb: number;
      expiringWithin30DaysCount: number;
      critical30RiskEtb: number;
      expiringWithin90DaysCount: number;
      warning90RiskEtb: number;
      quarantinedOrRecalledCount: number;
      lowStockMedicines: Array<{ name: string; currentQty: number; reorderLevel: number }>;
    },
    digitalShare: string,
  ): string {
    const s = ctx.salesLast14Days;
    if (locale === 'am') {
      return [
        `1) ሽያጭ እና ክፍያ (14 ቀናት): ETB ${s.netSalesEtb.toFixed(2)} (${s.orders} ደረሰኞች) | ጥሬ ገንዘብ: ETB ${s.cashEtb.toFixed(2)} | ቴሌብር: ETB ${s.telebirrEtb.toFixed(2)} (${digitalShare}% ዲጂታል)`,
        `2) የመጠቀሚያ ጊዜ: ${ctx.expiredBatchCount} ጊዜያቸው ያለፈባቸው፣ ${ctx.expiringWithin30DaysCount} በ30 ቀን የሚያልቁ (ETB ${ctx.critical30RiskEtb.toFixed(2)})`,
        `3) አነስተኛ ክምችት ያላቸው መድኃኒቶች: ${ctx.lowStockMedicines.length} ዓይነቶች`,
      ].join('\n');
    }
    return [
      `1. FINANCIAL SUMMARY (14d): Net ETB ${s.netSalesEtb.toFixed(2)} (${s.orders} receipts, avg ETB ${ctx.avgOrderValueEtb.toFixed(2)}) | Cash ETB ${s.cashEtb.toFixed(2)} | Telebirr ETB ${s.telebirrEtb.toFixed(2)} (${digitalShare}% digital)`,
      `2. EXPIRY RISK: ${ctx.expiredBatchCount} expired (ETB ${ctx.expiredLossEtb.toFixed(2)}), ${ctx.expiringWithin30DaysCount} <=30d (ETB ${ctx.critical30RiskEtb.toFixed(2)}), ${ctx.expiringWithin90DaysCount} <=90d`,
      `3. REORDER WATCH: ${ctx.lowStockMedicines.length} catalog item(s) at or below reorder threshold.`,
    ].join('\n');
  }
}
