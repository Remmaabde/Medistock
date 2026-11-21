import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import * as request from 'supertest';
import { PERMISSIONS } from '@medistock/contracts';
import { AppModule } from '../src/app.module';
import { configureProcurementApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Procurement Multi-Tenant RLS Isolation', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenA: string;
  let tokenB: string;

  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const branchA = randomUUID();

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET =
      process.env.JWT_ACCESS_SECRET || 'dev_access_secret_change_in_prod_32_chars_min';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureProcurementApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    const jwt = new JwtService({ secret: process.env.JWT_ACCESS_SECRET });

    tokenA = await jwt.signAsync({
      sub: randomUUID(),
      email: 'buyer@a.et',
      tenantId: tenantA,
      role: 'ORG_OWNER',
      permissions: Object.values(PERMISSIONS),
      hasAllBranchAccess: true,
      allowedBranchIds: [],
      activeBranchId: branchA,
    });

    tokenB = await jwt.signAsync({
      sub: randomUUID(),
      email: 'buyer@b.et',
      tenantId: tenantB,
      role: 'ORG_OWNER',
      permissions: Object.values(PERMISSIONS),
      hasAllBranchAccess: true,
      allowedBranchIds: [],
      activeBranchId: randomUUID(),
    });
  });

  afterAll(async () => {
    await prisma.withTenantRls(tenantA, (tx) => tx.purchaseOrder.deleteMany({ where: { tenantId: tenantA } }));
    await prisma.withTenantRls(tenantA, (tx) => tx.supplier.deleteMany({ where: { tenantId: tenantA } }));
    await app.close();
  });

  it('isolates suppliers & POs strictly per tenant', async () => {
    const sup = await request(app.getHttpServer())
      .post('/api/v1/procurement/suppliers')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ code: 'EPSS-TEST', name: 'EPSS Addis' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/procurement/purchase-orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        branchId: branchA,
        supplierId: sup.body.id,
        items: [{ medicineId: randomUUID(), quantityOrdered: 25, unitCostEtb: 100 }],
      })
      .expect(201);

    const bSuppliers = await request(app.getHttpServer())
      .get('/api/v1/procurement/suppliers')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(bSuppliers.body).toHaveLength(0);

    const bPos = await request(app.getHttpServer())
      .get('/api/v1/procurement/purchase-orders')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(bPos.body).toHaveLength(0);
  });
});
