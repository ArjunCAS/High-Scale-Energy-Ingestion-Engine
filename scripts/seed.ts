/**
 * Quick Seed Script - Sends a few test readings to verify the API works
 *
 * Usage: npx ts-node scripts/seed.ts
 */

const BASE_URL = process.env.API_URL || 'http://localhost:3000/v1';

async function post(endpoint: string, data: unknown) {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const body = await response.json();
  console.log(`POST ${endpoint} -> ${response.status}`, body);
  return body;
}

async function get(endpoint: string) {
  const response = await fetch(`${BASE_URL}${endpoint}`);
  const body = await response.json();
  console.log(`GET ${endpoint} -> ${response.status}`, JSON.stringify(body, null, 2));
  return body;
}

async function main() {
  const now = new Date();

  console.log('=== Seeding Meter Readings ===');
  // Send 10 meter readings over the last 10 minutes
  for (let i = 10; i >= 1; i--) {
    const timestamp = new Date(now.getTime() - i * 60 * 1000);
    await post('/ingest/meter', {
      meterId: 'METER-0001',
      kwhConsumedAc: 7.5 + Math.random() * 5,
      voltage: 228 + Math.random() * 4,
      timestamp: timestamp.toISOString(),
    });
  }

  console.log('\n=== Seeding Vehicle Readings ===');
  // Send 10 vehicle readings (linked to METER-0001)
  for (let i = 10; i >= 1; i--) {
    const timestamp = new Date(now.getTime() - i * 60 * 1000);
    await post('/ingest/vehicle', {
      vehicleId: 'VH-0001',
      soc: 50 + i * 2,
      kwhDeliveredDc: 6.5 + Math.random() * 4, // DC < AC (conversion loss)
      batteryTemp: 30 + Math.random() * 5,
      timestamp: timestamp.toISOString(),
      meterId: 'METER-0001',
    });
  }

  console.log('\n=== Testing Analytics Endpoint ===');
  await get('/analytics/performance/VH-0001');

  console.log('\n=== Testing Batch Ingestion ===');
  await post('/ingest/meter/batch', [
    { meterId: 'METER-0002', kwhConsumedAc: 10.5, voltage: 230, timestamp: now.toISOString() },
    { meterId: 'METER-0003', kwhConsumedAc: 8.2, voltage: 229, timestamp: now.toISOString() },
  ]);

  await post('/ingest/vehicle/batch', [
    { vehicleId: 'VH-0002', soc: 65, kwhDeliveredDc: 9.1, batteryTemp: 33, timestamp: now.toISOString(), meterId: 'METER-0002' },
    { vehicleId: 'VH-0003', soc: 40, kwhDeliveredDc: 7.0, batteryTemp: 28, timestamp: now.toISOString(), meterId: 'METER-0003' },
  ]);

  console.log('\nDone! API is working correctly.');
}

main().catch(console.error);
