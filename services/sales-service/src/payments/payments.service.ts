import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, createSign, createVerify, randomUUID, timingSafeEqual } from 'node:crypto';
import { createServiceLogger } from '@medistock/observability';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedJwtUser } from '../auth/jwt-auth.guard';
import { InitiatePaymentDto } from './payments.dto';

function signTelebirrRsa(params: Record<string, unknown>, privateKeyPem: string): string {
  const excluded = new Set(['sign', 'sign_type', 'header', 'refund_info', 'openType', 'raw_request']);
  const flat: Record<string, string> = {};

  for (const [k, v] of Object.entries(params)) {
    if (excluded.has(k) || v === undefined || v === null) continue;
    if (k === 'biz_content' && typeof v === 'object') {
      for (const [bk, bv] of Object.entries(v as Record<string, unknown>)) {
        if (bv !== undefined && bv !== null) flat[bk] = String(bv);
      }
    } else {
      flat[k] = String(v);
    }
  }

  const canonical = Object.keys(flat)
    .sort()
    .map((k) => `${k}=${flat[k]}`)
    .join('&');

  const signer = createSign('RSA-SHA256');
  signer.update(canonical, 'utf8');
  signer.end();
  return signer.sign(privateKeyPem.replace(/\\n/g, '\n'), 'base64');
}

@Injectable()
export class PaymentsService {
  private readonly logger = createServiceLogger('sales-service');

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async initiatePayment(user: AuthenticatedJwtUser, dto: InitiatePaymentDto, correlationId: string) {
    if (!user.hasAllBranchAccess && !user.allowedBranchIds.includes(dto.branchId)) {
      throw new ForbiddenException('Not authorized for this branch');
    }

    const txRef = `MS-${dto.provider === 'CHAPA' ? 'CHP' : 'TLB'}-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const sandboxMode = this.config.get<string>('PAYMENT_SANDBOX_MODE', 'true') === 'true';
    const gatewayUrl = this.config.get<string>('PUBLIC_GATEWAY_URL', 'http://localhost:8080');
    const webAppUrl = this.config.get<string>('WEB_APP_URL', 'http://localhost:3000');

    let checkoutUrl: string;
    let mode: 'LIVE_GATEWAY' | 'SANDBOX_SIMULATED' = 'LIVE_GATEWAY';

    if (dto.provider === 'CHAPA') {
      const secretKey = this.config.get<string>('CHAPA_SECRET_KEY', '').trim();
      if (!secretKey) {
        if (!sandboxMode) {
          throw new ServiceUnavailableException('CHAPA_SECRET_KEY is not configured');
        }
        mode = 'SANDBOX_SIMULATED';
        checkoutUrl = `${webAppUrl}/dashboard/pos?sandboxPay=${txRef}`;
      } else {
        const chapaBase = this.config.get<string>('CHAPA_BASE_URL', 'https://api.chapa.co/v1');
        const [firstName, ...rest] = (dto.customerName || 'Walk-in Patient').trim().split(' ');
        const resp = await fetch(`${chapaBase}/transaction/initialize`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            'Content-Type': 'application/json',
          },
          signal: AbortSignal.timeout(8000),
          body: JSON.stringify({
            amount: dto.amountEtb.toFixed(2),
            currency: 'ETB',
            email: dto.customerEmail || user.email,
            first_name: firstName || 'Customer',
            last_name: rest.join(' ') || 'Pharmacy',
            phone_number: dto.customerPhone || undefined,
            tx_ref: txRef,
            callback_url: `${gatewayUrl}/api/v1/sales/payments/webhooks/chapa`,
            return_url: `${webAppUrl}/dashboard/pos?txRef=${txRef}`,
            customization: {
              title: 'MediStock POS',
              description: `POS Checkout ${txRef}`.replace(/[^a-zA-Z0-9\-_ .]/g, ' ').trim(),
            },
          }),
        });

        const data = (await resp.json()) as {
          status?: string;
          message?: string;
          data?: { checkout_url?: string };
        };
        if (!resp.ok || data.status !== 'success' || !data.data?.checkout_url) {
          throw new BadRequestException(data.message || 'Chapa initialization failed');
        }
        checkoutUrl = data.data.checkout_url;
      }
    } else {
      const fabricAppId = this.config.get<string>('TELEBIRR_FABRIC_APP_ID', '').trim();
      const appSecret = this.config.get<string>('TELEBIRR_APP_SECRET', '').trim();
      const merchAppId = this.config.get<string>('TELEBIRR_MERCHANT_APP_ID', '').trim();
      const shortCode = this.config.get<string>('TELEBIRR_SHORT_CODE', '').trim();
      const privateKey = this.config.get<string>('TELEBIRR_PRIVATE_KEY_PEM', '').trim();

      if (!fabricAppId || !appSecret || !merchAppId || !shortCode || !privateKey) {
        if (!sandboxMode) {
          throw new ServiceUnavailableException('Telebirr merchant credentials are not configured');
        }
        mode = 'SANDBOX_SIMULATED';
        checkoutUrl = `${webAppUrl}/dashboard/pos?sandboxPay=${txRef}`;
      } else {
        const baseUrl = this.config.get<string>('TELEBIRR_BASE_URL');
        // Step 1: Apply Fabric Token
        const tokenRes = await fetch(`${baseUrl}/payment/v1/token`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-APP-Key': fabricAppId,
          },
          signal: AbortSignal.timeout(8000),
          body: JSON.stringify({ appSecret }),
        });
        const tokenData = (await tokenRes.json()) as { token?: string };
        if (!tokenRes.ok || !tokenData.token) {
          throw new ServiceUnavailableException('Telebirr ApplyFabricToken failed');
        }

        // Step 2: Signed preOrder
        const reqObj: Record<string, unknown> = {
          timestamp: String(Math.floor(Date.now() / 1000)),
          nonce_str: randomUUID().replace(/-/g, ''),
          method: 'payment.preorder',
          version: '1.0',
          sign_type: 'SHA256WithRSA',
          biz_content: {
            notify_url: `${gatewayUrl}/api/v1/sales/payments/webhooks/telebirr`,
            appid: merchAppId,
            merch_code: shortCode,
            merch_order_id: txRef,
            trade_type: 'Checkout',
            title: `MediStock POS ${txRef}`,
            total_amount: dto.amountEtb.toFixed(2),
            trans_currency: 'ETB',
            timeout_express: '30m',
          },
        };
        reqObj.sign = signTelebirrRsa(reqObj, privateKey);

        const orderRes = await fetch(`${baseUrl}/payment/v1/merchant/preOrder`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-APP-Key': fabricAppId,
            Authorization: tokenData.token,
          },
          signal: AbortSignal.timeout(8000),
          body: JSON.stringify(reqObj),
        });
        const orderData = (await orderRes.json()) as {
          result?: string;
          msg?: string;
          biz_content?: { prepay_id?: string };
        };
        if (!orderRes.ok || orderData.result !== 'SUCCESS' || !orderData.biz_content?.prepay_id) {
          throw new BadRequestException(orderData.msg || 'Telebirr preOrder failed');
        }
        checkoutUrl = `telebirr://prepay/${orderData.biz_content.prepay_id}`;
      }
    }

    // Store route + RLS-protected intent
    await this.prisma.paymentWebhookRoute.create({
      data: { txRef, tenantId: user.tenantId, provider: dto.provider },
    });

    const intent = await this.prisma.withTenantRls(user.tenantId, async (tx) =>
      tx.paymentIntent.create({
        data: {
          tenantId: user.tenantId,
          branchId: dto.branchId,
          provider: dto.provider,
          txRef,
          amountEtb: dto.amountEtb,
          currency: 'ETB',
          status: 'PENDING',
          checkoutUrl,
        },
      }),
    );

    this.logger.info(`Initiated ${dto.provider} payment intent ${txRef}`, {
      tenantId: user.tenantId,
      branchId: dto.branchId,
      correlationId,
    });

    return {
      ...intent,
      amountEtb: Number(intent.amountEtb),
      mode,
    };
  }

  async verifyPayment(user: AuthenticatedJwtUser, txRef: string, sandboxApprove = false) {
    const intent = await this.prisma.withTenantRls(user.tenantId, async (tx) =>
      tx.paymentIntent.findFirst({ where: { txRef, tenantId: user.tenantId } }),
    );
    if (!intent) throw new NotFoundException('Payment intent not found');

    if (intent.status === 'PAID') {
      return { ...intent, amountEtb: Number(intent.amountEtb) };
    }

    const sandboxMode = this.config.get<string>('PAYMENT_SANDBOX_MODE', 'true') === 'true';

    if (intent.provider === 'CHAPA') {
      const secretKey = this.config.get<string>('CHAPA_SECRET_KEY', '').trim();
      if (!secretKey && sandboxMode && sandboxApprove) {
        return this.markPaid(user.tenantId, intent.id, `SANDBOX-CHP-${Date.now()}`, { sandbox: true });
      }
      if (!secretKey) {
        return { ...intent, amountEtb: Number(intent.amountEtb) };
      }

      const chapaBase = this.config.get<string>('CHAPA_BASE_URL', 'https://api.chapa.co/v1');
      const resp = await fetch(`${chapaBase}/transaction/verify/${encodeURIComponent(txRef)}`, {
        headers: { Authorization: `Bearer ${secretKey}` },
        signal: AbortSignal.timeout(8000),
      });
      const result = (await resp.json()) as {
        status?: string;
        data?: { status?: string; amount?: number | string; currency?: string; reference?: string };
      };

      if (
        resp.ok &&
        result.status === 'success' &&
        result.data?.status === 'success' &&
        result.data.currency === 'ETB' &&
        Number(result.data.amount) >= Number(intent.amountEtb)
      ) {
        return this.markPaid(
          user.tenantId,
          intent.id,
          result.data.reference || txRef,
          result as Record<string, unknown>,
        );
      }
      return { ...intent, amountEtb: Number(intent.amountEtb) };
    }

    // TELEBIRR_DIRECT sandbox or webhook-confirmed check
    const hasTelebirrKeys = !!this.config.get<string>('TELEBIRR_FABRIC_APP_ID', '').trim();
    if (!hasTelebirrKeys && sandboxMode && sandboxApprove) {
      return this.markPaid(user.tenantId, intent.id, `SANDBOX-TLB-${Date.now()}`, { sandbox: true });
    }

    return { ...intent, amountEtb: Number(intent.amountEtb) };
  }

  async handleChapaWebhook(rawBody: string, signature: string | undefined, payload: Record<string, unknown>) {
    const webhookSecret = this.config.get<string>('CHAPA_WEBHOOK_SECRET', '').trim();
    if (webhookSecret) {
      if (!signature) throw new ForbiddenException('Missing Chapa webhook signature');
      const expected = createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
      const sigBuf = Buffer.from(signature);
      const expBuf = Buffer.from(expected);
      if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
        throw new ForbiddenException('Invalid Chapa webhook signature');
      }
    }

    const txRef = String(payload.tx_ref || '');
    if (!txRef) return { received: true };

    const route = await this.prisma.paymentWebhookRoute.findUnique({ where: { txRef } });
    if (!route) return { received: true };

    if (String(payload.status).toLowerCase() === 'success') {
      await this.prisma.withTenantRls(route.tenantId, async (tx) => {
        const intent = await tx.paymentIntent.findFirst({ where: { txRef } });
        if (intent && intent.status !== 'PAID') {
          await tx.paymentIntent.update({
            where: { id: intent.id },
            data: {
              status: 'PAID',
              providerReference: String(payload.reference || txRef),
              rawPayload: payload as object,
              verifiedAt: new Date(),
            },
          });
        }
      });
    }
    return { received: true };
  }

  async handleTelebirrWebhook(payload: Record<string, unknown>) {
    const publicKey = this.config.get<string>('TELEBIRR_PUBLIC_KEY_PEM', '').trim();
    if (publicKey && typeof payload.sign === 'string') {
      const excluded = new Set(['sign', 'sign_type']);
      const canonical = Object.keys(payload)
        .filter((k) => !excluded.has(k) && payload[k] !== undefined && payload[k] !== null)
        .sort()
        .map((k) => `${k}=${String(payload[k])}`)
        .join('&');
      const verifier = createVerify('RSA-SHA256');
      verifier.update(canonical, 'utf8');
      verifier.end();
      const valid = verifier.verify(publicKey.replace(/\\n/g, '\n'), payload.sign, 'base64');
      if (!valid) throw new ForbiddenException('Invalid Telebirr RSA signature');
    }

    const txRef = String(payload.merch_order_id || '');
    if (!txRef) return { received: true };

    const route = await this.prisma.paymentWebhookRoute.findUnique({ where: { txRef } });
    if (!route) return { received: true };

    if (String(payload.trade_status) === 'Completed') {
      await this.prisma.withTenantRls(route.tenantId, async (tx) => {
        const intent = await tx.paymentIntent.findFirst({ where: { txRef } });
        if (intent && intent.status !== 'PAID') {
          await tx.paymentIntent.update({
            where: { id: intent.id },
            data: {
              status: 'PAID',
              providerReference: String(payload.payment_order_id || txRef),
              rawPayload: payload as object,
              verifiedAt: new Date(),
            },
          });
        }
      });
    }
    return { received: true };
  }

  private async markPaid(
    tenantId: string,
    intentId: string,
    providerReference: string,
    rawPayload: Record<string, unknown>,
  ) {
    const updated = await this.prisma.withTenantRls(tenantId, async (tx) =>
      tx.paymentIntent.update({
        where: { id: intentId },
        data: {
          status: 'PAID',
          providerReference,
          rawPayload: rawPayload as object,
          verifiedAt: new Date(),
        },
      }),
    );
    return { ...updated, amountEtb: Number(updated.amountEtb) };
  }
}
