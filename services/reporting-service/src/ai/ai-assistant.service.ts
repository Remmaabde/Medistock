import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedJwtUser } from '../auth/jwt-auth.guard';

export class AskAiDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  question!: string;

  @IsOptional()
  @IsIn(['en', 'am'])
  locale?: 'en' | 'am';
}

interface ExpiryPayload {
  expired?: Array<{ batchNumber: string; quantityAvailable: number; expiryDate: string }>;
  critical30Days?: Array<{ batchNumber: string; quantityAvailable: number; expiryDate: string }>;
  warning90Days?: Array<{ batchNumber: string; quantityAvailable: number; expiryDate: string }>;
  quarantinedOrRecalled?: Array<{ batchNumber: string; status: string }>;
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

    // 1. Gather strictly tenant-isolated operational metrics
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
        netSalesEtb: acc.netSalesEtb + Number(s.netSalesEtb),
        taxEtb: acc.taxEtb + Number(s.taxEtb),
        cashEtb: acc.cashEtb + Number(s.cashTotalEtb),
        telebirrEtb: acc.telebirrEtb + Number(s.telebirrEtb),
        refundsEtb: acc.refundsEtb + Number(s.refundTotalEtb),
      }),
      { orders: 0, netSalesEtb: 0, taxEtb: 0, cashEtb: 0, telebirrEtb: 0, refundsEtb: 0 },
    );

    const invUrl = this.config.get<string>('INVENTORY_SERVICE_URL', 'http://localhost:3004');
    let expiry: ExpiryPayload = {};
    try {
      const res = await fetch(`${invUrl}/api/v1/inventory/expiry-dashboard`, {
        headers: { Authorization: authHeader, 'x-correlation-id': correlationId },
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) expiry = (await res.json()) as ExpiryPayload;
    } catch {
      // graceful fallback if inventory is busy
    }

    const contextSnapshot = {
      salesLast14Days: salesMetrics,
      expiredBatchCount: expiry.expired?.length ?? 0,
      expiringWithin30DaysCount: expiry.critical30Days?.length ?? 0,
      expiringWithin90DaysCount: expiry.warning90Days?.length ?? 0,
      quarantinedOrRecalledCount: expiry.quarantinedOrRecalled?.length ?? 0,
      criticalBatchesSample: (expiry.critical30Days ?? []).slice(0, 5),
    };

    const provider = this.config.get<string>('AI_PROVIDER', 'fallback');
    const apiUrl = this.config.get<string>('AI_API_URL', '').trim();
    const apiKey = this.config.get<string>('AI_API_KEY', '').trim();
    const model = this.config.get<string>('AI_MODEL', 'llama3.2');

    const systemPrompt = [
      'You are MediStock Pharmacy AI Assistant for Ethiopian pharmacies.',
      'Use ONLY the verified JSON metrics provided. Never invent stock numbers or give clinical prescriptions.',
      locale === 'am' ? 'Respond clearly in Amharic (አማርኛ).' : 'Respond concisely in English with ETB amounts.',
      `Tenant Operational Snapshot: ${JSON.stringify(contextSnapshot)}`,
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
        // fall through to deterministic engine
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
          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const content = data.choices?.[0]?.message?.content;
          if (content) {
            return { provider: `llm:${model}`, answer: content, metrics: contextSnapshot };
          }
        }
      } catch {
        // fall through
      }
    }

    // Built-in Deterministic Pharmacy Intelligence (Zero API Key Required)
    return {
      provider: 'medistock-deterministic-engine',
      answer: this.buildDeterministicAnswer(dto.question, locale, contextSnapshot),
      metrics: contextSnapshot,
    };
  }

  private buildDeterministicAnswer(
    question: string,
    locale: 'en' | 'am',
    ctx: {
      salesLast14Days: {
        orders: number;
        netSalesEtb: number;
        taxEtb: number;
        cashEtb: number;
        telebirrEtb: number;
        refundsEtb: number;
      };
      expiredBatchCount: number;
      expiringWithin30DaysCount: number;
      expiringWithin90DaysCount: number;
      quarantinedOrRecalledCount: number;
    },
  ): string {
    const q = question.toLowerCase();
    const s = ctx.salesLast14Days;

    if (locale === 'am') {
      return [
        `የፋርማሲ ማጠቃለያ (ያለፉት 14 ቀናት):`,
        `• ጠቅላላ ሽያጭ: ETB ${s.netSalesEtb.toFixed(2)} (${s.orders} ደረሰኞች) | በጥሬ ገንዘብ: ETB ${s.cashEtb.toFixed(2)} | በቴሌብር: ETB ${s.telebirrEtb.toFixed(2)}`,
        `• የተሰበሰበ ታክስ: ETB ${s.taxEtb.toFixed(2)} | ተመላሽ: ETB ${s.refundsEtb.toFixed(2)}`,
        `• የመጠቀሚያ ጊዜ ማስጠንቀቂያ: ${ctx.expiredBatchCount} ጊዜያቸው ያለፈባቸው ባቾች (በPOS ታግደዋል)፣ ${ctx.expiringWithin30DaysCount} በ30 ቀን ውስጥ የሚያልቁ፣ ${ctx.expiringWithin90DaysCount} በ90 ቀን ውስጥ የሚያልቁ።`,
        `ምክር: በ30 ቀን ውስጥ የሚያልቁ መድኃኒቶችን FEFO ቅደም ተከተል በመጠቀም ወይም ወደ ሌላ ቅርንጫፍ በማዛወር ኪሳራን ይቀንሱ።`,
      ].join('\n');
    }

    if (q.includes('expir') || q.includes('recall') || q.includes('risk') || q.includes('loss')) {
      return [
        `Expiry & Recall Risk Brief:`,
        `- Expired batches (automatically blocked at POS): ${ctx.expiredBatchCount}`,
        `- Critical (<= 30 days): ${ctx.expiringWithin30DaysCount} batch(es)`,
        `- Warning (31-90 days): ${ctx.expiringWithin90DaysCount} batch(es)`,
        `- Quarantined / Recalled: ${ctx.quarantinedOrRecalledCount} batch(es)`,
        `Action: Prioritize dispensing <=30-day batches via FEFO or coordinate supplier return/branch transfer before expiry.`,
      ].join('\n');
    }

    return [
      `MediStock Operational Brief (Last 14 Days):`,
      `- Net Revenue: ETB ${s.netSalesEtb.toFixed(2)} across ${s.orders} order(s) (Cash: ETB ${s.cashEtb.toFixed(2)}, Telebirr: ETB ${s.telebirrEtb.toFixed(2)})`,
      `- Tax Collected: ETB ${s.taxEtb.toFixed(2)} | Refunds: ETB ${s.refundsEtb.toFixed(2)}`,
      `- Stock Risk: ${ctx.expiredBatchCount} expired (blocked), ${ctx.expiringWithin30DaysCount} critical <=30d, ${ctx.quarantinedOrRecalledCount} quarantined/recalled.`,
      `Tip: Connect local Ollama or Groq/OpenAI in reporting-service/.env (AI_PROVIDER) for natural-language forecasting.`,
    ].join('\n');
  }
}
