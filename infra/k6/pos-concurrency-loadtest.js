import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

export const options = {
  scenarios: {
    concurrent_cashiers: {
      executor: 'shared-iterations',
      vus: 25,
      iterations: 25,
      maxDuration: '30s',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<1500'],
    server_errors: ['count==0'],
  },
};

const serverErrors = new Counter('server_errors');
const soldCount = new Counter('sales_succeeded');
const conflictCount = new Counter('oversell_blocked');

const BASE_URL = __ENV.API_URL || 'http://localhost:8080';

export function setup() {
  const email = `loadtest-${Date.now()}@medistock.et`;
  const password = 'LoadTestPassword123!';

  const reg = http.post(
    `${BASE_URL}/api/v1/auth/register-owner`,
    JSON.stringify({ email, fullName: 'Load Test Owner', password }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  const auth = reg.json();
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${auth.accessToken}`,
  };

  const orgRes = http.post(
    `${BASE_URL}/api/v1/tenants/organizations/bootstrap`,
    JSON.stringify({ name: 'LoadTest Pharmacy PLC' }),
    { headers },
  );
  const branchId = orgRes.json().mainBranch.id;

  const medRes = http.get(`${BASE_URL}/api/v1/catalog/medicines?limit=1`, { headers });
  const medicineId = medRes.json().data[0].id;

  // Seed exactly 20 units into branch inventory
  http.post(
    `${BASE_URL}/api/v1/inventory/batches/receive`,
    JSON.stringify({
      branchId,
      medicineId,
      batchNumber: `K6-LOT-${Date.now()}`,
      expiryDate: '2028-12-31',
      quantity: 20,
      purchasePriceEtb: 50,
    }),
    { headers },
  );

  return { token: auth.accessToken, branchId, medicineId };
}

export default function (data) {
  const res = http.post(
    `${BASE_URL}/api/v1/sales/checkout`,
    JSON.stringify({
      branchId: data.branchId,
      items: [{ medicineId: data.medicineId, quantity: 3 }],
      paymentMethod: 'CASH',
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.token}`,
        'Idempotency-Key': `k6-${__VU}-${__ITER}-${Date.now()}`,
      },
    },
  );

  if (res.status >= 500) serverErrors.add(1);
  if (res.status === 201) soldCount.add(1);
  if (res.status === 409) conflictCount.add(1);

  check(res, {
    'status is 201 (sold) or 409 (blocked oversell)': (r) => r.status === 201 || r.status === 409,
  });
}
