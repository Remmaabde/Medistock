import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { createServiceLogger } from '@medistock/observability';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ChannelDispatcherService {
  private readonly logger = createServiceLogger('notification-service');

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async sendEmail(params: { tenantId: string; to: string; subject: string; text: string }) {
    const host = this.config.get<string>('SMTP_HOST', '').trim();
    const user = this.config.get<string>('SMTP_USER', '').trim();
    const pass = this.config.get<string>('SMTP_PASS', '').trim();
    const port = Number(this.config.get<string>('SMTP_PORT', '587'));
    const from = this.config.get<string>('SMTP_FROM', 'MediStock <no-reply@medistock.et>');

    let status = 'DEV_LOGGED';
    let errorMessage: string | null = null;
    let provider = 'DEV_SMTP';

    if (host && user && pass) {
      provider = 'NODEMAILER_SMTP';
      try {
        const transporter = nodemailer.createTransport({
          host,
          port,
          secure: port === 465,
          auth: { user, pass },
        });
        await transporter.sendMail({
          from,
          to: params.to,
          subject: params.subject,
          text: params.text,
        });
        status = 'SENT';
      } catch (err) {
        status = 'FAILED';
        errorMessage = err instanceof Error ? err.message : String(err);
        this.logger.error(`SMTP email failed: ${errorMessage}`, { tenantId: params.tenantId });
      }
    } else {
      this.logger.info(`[DEV EMAIL] To=${params.to} Subject="${params.subject}" Body="${params.text}"`, {
        tenantId: params.tenantId,
      });
    }

    await this.prisma.withTenantRls(params.tenantId, (tx) =>
      tx.deliveryLog.create({
        data: {
          tenantId: params.tenantId,
          channel: 'EMAIL',
          recipient: params.to,
          subject: params.subject,
          provider,
          status,
          errorMessage,
        },
      }),
    );

    return { status, provider };
  }

  async sendEthiopianSms(params: { tenantId: string; to: string; message: string }) {
    const smsProvider = this.config.get<string>('SMS_PROVIDER', 'afromessage').trim();
    let status = 'DEV_LOGGED';
    let errorMessage: string | null = null;
    let provider = 'DEV_SMS';

    try {
      if (smsProvider === 'sim_gateway') {
        const gwUrl = this.config.get<string>('SIM_GATEWAY_URL', '').trim();
        const gwToken = this.config.get<string>('SIM_GATEWAY_TOKEN', '').trim();
        if (gwUrl) {
          provider = 'ETHIO_SIM_GATEWAY';
          const res = await fetch(gwUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(gwToken ? { Authorization: `Bearer ${gwToken}` } : {}),
            },
            signal: AbortSignal.timeout(8000),
            body: JSON.stringify({
              phoneNumbers: [params.to],
              to: params.to,
              message: params.message,
              text: params.message,
            }),
          });
          if (!res.ok) throw new Error(`SIM Gateway HTTP ${res.status}: ${await res.text()}`);
          status = 'SENT';
        }
      } else if (smsProvider === 'ethiotelecom_http') {
        const etUrl = this.config.get<string>('ETHIOTELECOM_SMS_URL', '').trim();
        const etUser = this.config.get<string>('ETHIOTELECOM_SMS_USER', '').trim();
        const etPass = this.config.get<string>('ETHIOTELECOM_SMS_PASS', '').trim();
        const senderId = this.config.get<string>('ETHIOTELECOM_SENDER_ID', 'MediStock').trim();
        if (etUrl && etUser && etPass) {
          provider = 'ETHIO_TELECOM_DIRECT';
          const basicAuth = Buffer.from(`${etUser}:${etPass}`).toString('base64');
          const res = await fetch(etUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Basic ${basicAuth}`,
            },
            signal: AbortSignal.timeout(8000),
            body: JSON.stringify({
              from: senderId,
              to: params.to,
              text: params.message,
            }),
          });
          if (!res.ok) throw new Error(`Ethio Telecom SMS HTTP ${res.status}: ${await res.text()}`);
          status = 'SENT';
        }
      } else {
        const apiKey = this.config.get<string>('AFROMESSAGE_API_KEY', '').trim();
        const sender = this.config.get<string>('AFROMESSAGE_SENDER_ID', 'MediStock').trim();
        if (apiKey) {
          provider = 'AFROMESSAGE_ET';
          const res = await fetch('https://api.afromessage.com/api/send', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            signal: AbortSignal.timeout(8000),
            body: JSON.stringify({ sender, to: params.to, message: params.message }),
          });
          if (!res.ok) throw new Error(`AfroMessage HTTP ${res.status}: ${await res.text()}`);
          status = 'SENT';
        }
      }

      if (status === 'DEV_LOGGED') {
        this.logger.info(`[DEV ET SMS (${smsProvider})] To=${params.to} Msg="${params.message}"`, {
          tenantId: params.tenantId,
        });
      }
    } catch (err) {
      status = 'FAILED';
      errorMessage = err instanceof Error ? err.message : String(err);
      this.logger.error(`SMS failed (${provider}): ${errorMessage}`, { tenantId: params.tenantId });
    }

    await this.prisma.withTenantRls(params.tenantId, (tx) =>
      tx.deliveryLog.create({
        data: {
          tenantId: params.tenantId,
          channel: 'SMS',
          recipient: params.to,
          provider,
          status,
          errorMessage,
        },
      }),
    );

    return { status, provider };
  }
}
