import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { PERMISSIONS } from '@medistock/contracts';
import { AppModule } from '../src/app.module';
import { configureInventoryApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Inventory FEFO, Expiry Block, Recall & Concurrency Protection', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenA: string;
  let tokenB: string;

  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const branchA = randomUUID();
  const medicineId = randomUUID();

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET =
      process.env.JWT_ACCESS_SECRET || 'dev_access_secret_change_in_prod_32_chars_min';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureInventoryApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    const jwt = new JwtService({ secret: process.env.JWT_ACCESS_SECRET });

    tokenA = await jwt.signAsync({
      sub: randomUUID(),
      email: 'pharmacist@a.et',
      tenantId: tenantA,
      role: 'PHARMACIST',
      permissions: Object.values(PERMISSIONS),
      hasAllBranchAccess: true,
      allowedBranchIds: [],
      activeBranchId: branchA,
    });

    tokenB = await jwt.signAsync({
      sub: randomUUID(),
      email: 'pharmacist@b.et',
      tenantId: tenantB,
      role: 'PHARMACIST',
      permissions: Object.values(PERMISSIONS),
      hasAllBranchAccess: true,
      allowedBranchIds: [],
      activeBranchId: randomUUID(),
    });
  });

  afterAll(async () => {
    await prisma.withTenantRls(tenantA, (tx) => tx.batch.deleteMany({ where: { tenantId: tenantA } }));
    await prisma.withTenantRls(tenantA, (tx) => tx.medicineRecall.deleteMany({ where: { tenantId: tenantA } }));
    await prisma.withTenantRls(tenantB, (tx) => tx.batch.deleteMany({ where: { tenantId: tenantB } }));
    await app.close();
  });

  it('allocates earliest-expiring batch first (FEFO) and blocks expired stock', async () => {
    // 1. Expired batch (yesterday) -> MUST BE BLOCKED
    await request(app.getHttpServer())
      .post('/api/v1/inventory/batches/receive')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        branchId: branchA,
        medicineId,
        batchNumber: 'LOT-EXPIRED',
        expiryDate: '2020-01-01',
        quantity: 50,
        purchasePriceEtb: 10,
      })
      .expect(201);

    // 2. Later expiry (2028-12-31)
    await request(app.getHttpServer())
      .post('/api/v1/inventory/batches/receive')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        branchId: branchA,
        medicineId,
        batchNumber: 'LOT-LATER-2028',
        expiryDate: '2028-12-31',
        quantity: 5,
        purchasePriceEtb: 12,
      })
      .expect(201);

    // 3. Earlier expiry (2027-06-30) -> MUST BE PICKED FIRST
    await request(app.getHttpServer())
      .post('/api/v1/inventory/batches/receive')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        branchId: branchA,
        medicineId,
        batchNumber: 'LOT-EARLIER-2027',
        expiryDate: '2027-06-30',
        quantity: 2,
        purchasePriceEtb: 11,
      })
      .expect(201);

    // Reserve 4 units: should take all 2 from LOT-EARLIER-2027 + 2 from LOT-LATER-2028, ignoring LOT-EXPIRED
    const res = await request(app.getHttpServer())
      .post('/api/v1/inventory/stock/reserve')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        branchId: branchA,
        reservationRef: 'sale-fefo-test-1',
        items: [{ medicineId, quantity: 4 }],
      })
      .expect(201);

    expect(res.body.allocations).toHaveLength(2);
    expect(res.body.allocations[0].batchNumber).toBe('LOT-EARLIER-2027');
    expect(res.body.allocations[0].quantity).toBe(2);
    expect(res.body.allocations[1].batchNumber).toBe('LOT-LATER-2028');
    expect(res.body.allocations[1].quantity).toBe(2);

    // Commit reservation
    await request(app.getHttpServer())
      .post('/api/v1/inventory/stock/commit')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ branchId: branchA, reservationRef: 'sale-fefo-test-1' })
      .expect(201);
  });

  it('prevents overselling under concurrent checkout requests', async () => {
    const concurrentMed = randomUUID();
    await request(app.getHttpServer())
      .post('/api/v1/inventory/batches/receive')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        branchId: branchA,
        medicineId: concurrentMed,
        batchNumber: 'LOT-CONCURRENT',
        expiryDate: '2028-05-01',
        quantity: 7,
        purchasePriceEtb: 20,
      })
      .expect(201);

    // 5 parallel cashiers each try to reserve 3 units (total demand = 15, stock = 7)
    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((i) =>
        request(app.getHttpServer())
          .post('/api/v1/inventory/stock/reserve')
          .set('Authorization', `Bearer ${tokenA}`)
          .send({
            branchId: branchA,
            reservationRef: `concurrent-sale-${i}`,
            items: [{ medicineId: concurrentMed, quantity: 3 }],
          }),
      ),
    );

    const successes = results.filter((r: any) => r.status === 201);
    const conflicts = results.filter((r: any) => r.status === 409);

    expect(successes).toHaveLength(2); // 2 * 3 = 6 reserved
    expect(conflicts).toHaveLength(3); // remaining 1 unit cannot satisfy 3
  });

  it('immediately blocks recalled batches and isolates tenants via RLS', async () => {
    const recallMed = randomUUID();
    await request(app.getHttpServer())
      .post('/api/v1/inventory/batches/receive')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        branchId: branchA,
        medicineId: recallMed,
        batchNumber: 'LOT-RECALL-99',
        expiryDate: '2028-09-01',
        quantity: 10,
        purchasePriceEtb: 30,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/inventory/recalls')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        batchNumber: 'LOT-RECALL-99',
        medicineId: recallMed,
        efdaReference: 'EFDA-ALERT-2026',
        reason: 'Manufacturer voluntary recall',
      })
      .expect(201);

    // Attempting to reserve recalled stock must fail with 409
    await request(app.getHttpServer())
      .post('/api/v1/inventory/stock/reserve')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        branchId: branchA,
        reservationRef: 'sale-after-recall',
        items: [{ medicineId: recallMed, quantity: 1 }],
      })
      .expect(409);

    // Tenant B sees zero batches from Tenant A
    const tenantBBatches = await request(app.getHttpServer())
      .get('/api/v1/inventory/batches')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(tenantBBatches.body).toHaveLength(0);
  });
});
