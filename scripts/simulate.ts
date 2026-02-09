/**
 * Data Simulator - Generates realistic telemetry data for testing
 *
 * Usage: npx ts-node scripts/simulate.ts
 *
 * This simulates:
 * - Multiple smart meters and vehicles sending heartbeats
 * - Realistic power consumption values
 * - AC > DC (energy conversion loss)
 * - Battery charging progression
 */

const BASE_URL = process.env.API_URL || 'http://localhost:3000/v1';

// Configuration
const NUM_METERS = 50; // Number of smart meters
const NUM_VEHICLES = 50; // Number of vehicles (1 per meter)
const READINGS_PER_DEVICE = 1440; // 24 hours of 1-minute readings
const BATCH_SIZE = 100; // Send in batches for efficiency

interface MeterReading {
  meterId: string;
  kwhConsumedAc: number;
  voltage: number;
  timestamp: string;
}

interface VehicleReading {
  vehicleId: string;
  soc: number;
  kwhDeliveredDc: number;
  batteryTemp: number;
  timestamp: string;
  meterId: string;
}

function generateMeterReadings(
  meterId: string,
  count: number,
): MeterReading[] {
  const readings: MeterReading[] = [];
  const now = new Date();

  for (let i = 0; i < count; i++) {
    const timestamp = new Date(now.getTime() - (count - i) * 60 * 1000);
    readings.push({
      meterId,
      // Realistic AC consumption: 5-15 kWh per reading period (high-power EV charging)
      kwhConsumedAc: parseFloat((5 + Math.random() * 10).toFixed(4)),
      // Grid voltage fluctuates around 230V (+/- 10V)
      voltage: parseFloat((220 + Math.random() * 20).toFixed(2)),
      timestamp: timestamp.toISOString(),
    });
  }
  return readings;
}

function generateVehicleReadings(
  vehicleId: string,
  meterId: string,
  count: number,
): VehicleReading[] {
  const readings: VehicleReading[] = [];
  const now = new Date();
  let soc = 20 + Math.random() * 30; // Start with 20-50% battery

  for (let i = 0; i < count; i++) {
    const timestamp = new Date(now.getTime() - (count - i) * 60 * 1000);
    // DC delivered is ~88-93% of AC consumed (conversion efficiency)
    const kwhDeliveredDc = parseFloat(
      (4.4 + Math.random() * 8.3).toFixed(4),
    );
    // Battery charges up gradually
    soc = Math.min(100, soc + Math.random() * 0.08);
    readings.push({
      vehicleId,
      soc: parseFloat(soc.toFixed(2)),
      kwhDeliveredDc,
      // Battery temp: 25-45 Celsius during charging
      batteryTemp: parseFloat((25 + Math.random() * 20).toFixed(2)),
      timestamp: timestamp.toISOString(),
      meterId,
    });
  }
  return readings;
}

async function sendBatch(endpoint: string, data: unknown[]) {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`HTTP ${response.status}: ${text}`);
  }
  return response.json();
}

async function main() {
  console.log(`Simulating ${NUM_METERS} meters and ${NUM_VEHICLES} vehicles`);
  console.log(`Generating ${READINGS_PER_DEVICE} readings per device (24h)`);
  console.log(
    `Total records: ${(NUM_METERS + NUM_VEHICLES) * READINGS_PER_DEVICE}`,
  );
  console.log('---');

  for (let i = 1; i <= NUM_METERS; i++) {
    const meterId = `METER-${String(i).padStart(4, '0')}`;
    const vehicleId = `VH-${String(i).padStart(4, '0')}`;

    console.log(`Processing ${meterId} / ${vehicleId}...`);

    // Generate all readings for this meter/vehicle pair
    const meterReadings = generateMeterReadings(meterId, READINGS_PER_DEVICE);
    const vehicleReadings = generateVehicleReadings(
      vehicleId,
      meterId,
      READINGS_PER_DEVICE,
    );

    // Send in batches
    for (let j = 0; j < meterReadings.length; j += BATCH_SIZE) {
      const meterBatch = meterReadings.slice(j, j + BATCH_SIZE);
      const vehicleBatch = vehicleReadings.slice(j, j + BATCH_SIZE);

      await Promise.all([
        sendBatch('/ingest/meter/batch', meterBatch),
        sendBatch('/ingest/vehicle/batch', vehicleBatch),
      ]);
    }

    console.log(
      `  Done: ${READINGS_PER_DEVICE * 2} readings sent for pair #${i}`,
    );
  }

  console.log('\n--- Simulation Complete ---');
  console.log(
    `Total records inserted: ${(NUM_METERS + NUM_VEHICLES) * READINGS_PER_DEVICE}`,
  );
  console.log('\nTest the analytics endpoint:');
  console.log(`  curl ${BASE_URL}/analytics/performance/VH-0001`);
}

main().catch(console.error);
