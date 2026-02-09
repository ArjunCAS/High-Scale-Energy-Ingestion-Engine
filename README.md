# High-Scale Energy Ingestion Engine

A high-throughput telemetry ingestion system built with **NestJS** and **PostgreSQL** that processes real-time data from 10,000+ Smart Meters and EV Fleets, handling **14.4M+ records/day**.

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Quick Start](#quick-start)
- [API Endpoints](#api-endpoints)
- [Database Design](#database-design)
- [Data Correlation Strategy](#data-correlation-strategy)
- [Handling 14.4M Records/Day](#handling-144m-recordsday)
- [Project Structure](#project-structure)

---

## Architecture Overview

```
Smart Meters (10,000+)          EV Vehicles (10,000+)
      |                                |
      | 1-min heartbeat                | 1-min heartbeat
      v                                v
  POST /v1/ingest/meter          POST /v1/ingest/vehicle
      |                                |
      v                                v
  +-------------------------------------------+
  |          Polymorphic Ingestion Layer       |
  |   (Validates + routes by telemetry type)   |
  +-------------------------------------------+
      |                    |
      v                    v
  +----------+      +--------------+
  |  INSERT  |      |   UPSERT     |
  |  (Cold)  |      |   (Hot)      |
  +----------+      +--------------+
      |                    |
      v                    v
  History Tables      Live Status Tables
  (append-only,       (1 row per device,
   billions of rows)   latest state only)
      |                    |
      v                    v
  Analytics API        Dashboard queries
  (24h summaries)      ("Current SoC: 82%")
```

### Key Design Decisions

1. **Hot/Cold Data Separation**: Two table types serve two access patterns. Cold (history) tables store every reading for analytics. Hot (live) tables keep only the latest state per device for instant lookups.

2. **Dual-Write Pattern**: Every ingestion request writes to BOTH tables simultaneously using `Promise.all` for parallel execution.

3. **INSERT vs. UPSERT**:
   - **History tables** use `INSERT` (append-only) - every reading is preserved as an immutable audit trail
   - **Live tables** use `UPSERT` (INSERT ON CONFLICT UPDATE) - one row per device, always reflects the latest reading

4. **Composite Indexes**: The analytics query uses `(deviceId, timestamp)` composite indexes, enabling PostgreSQL to do an **index scan** instead of a full table scan when filtering by device + time range.

---

## Quick Start

### Prerequisites

- Node.js 18+
- Docker & Docker Compose

### Run with Docker Compose (recommended)

```bash
docker compose up --build
```

This starts both PostgreSQL and the NestJS application. The API will be available at `http://localhost:3000`.

### Run Locally (development)

```bash
# 1. Start PostgreSQL
docker compose up -d postgres

# 2. Install dependencies
npm install

# 3. Start the app in dev mode
npm run start:dev
```

### Seed Test Data

```bash
npx ts-node scripts/seed.ts
```

### Swagger API Docs

Visit `http://localhost:3000/api-docs` after starting the application.

---

## API Endpoints

### Ingestion

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/v1/ingest/meter` | Ingest a single smart meter reading |
| POST | `/v1/ingest/meter/batch` | Ingest a batch of smart meter readings |
| POST | `/v1/ingest/vehicle` | Ingest a single EV/vehicle reading |
| POST | `/v1/ingest/vehicle/batch` | Ingest a batch of EV/vehicle readings |

#### Meter Reading Payload

```json
{
  "meterId": "METER-0001",
  "kwhConsumedAc": 10.5,
  "voltage": 230.5,
  "timestamp": "2026-02-09T10:00:00Z"
}
```

#### Vehicle Reading Payload

```json
{
  "vehicleId": "VH-0001",
  "soc": 82.5,
  "kwhDeliveredDc": 9.1,
  "batteryTemp": 32.1,
  "timestamp": "2026-02-09T10:00:00Z",
  "meterId": "METER-0001"
}
```

### Analytics

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/v1/analytics/performance/:vehicleId` | 24-hour performance summary |

#### Example Response

```json
{
  "vehicleId": "VH-0001",
  "meterId": "METER-0001",
  "period": {
    "from": "2026-02-08T10:00:00.000Z",
    "to": "2026-02-09T10:00:00.000Z"
  },
  "energy": {
    "totalAcConsumedKwh": 91.2747,
    "totalDcDeliveredKwh": 85.544,
    "efficiencyRatio": 0.9372,
    "efficiencyPercent": 93.72
  },
  "battery": {
    "avgTemperatureCelsius": 32.06,
    "currentSoc": 82.5
  },
  "meta": {
    "vehicleReadings": 1440,
    "meterReadings": 1440,
    "alert": null
  }
}
```

When efficiency drops below 85%, the response includes:
```json
"alert": "LOW_EFFICIENCY: Below 85% threshold. Possible hardware fault or energy leakage."
```

---

## Database Design

### Schema: 4 Tables

```
+---------------------------+     +-----------------------------+
| meter_readings_history    |     | vehicle_readings_history    |
| (COLD - append-only)     |     | (COLD - append-only)        |
+---------------------------+     +-----------------------------+
| id (PK, auto-increment)  |     | id (PK, auto-increment)     |
| meterId                   |     | vehicleId                   |
| kwhConsumedAc             |     | soc                         |
| voltage                   |     | kwhDeliveredDc              |
| timestamp                 |     | batteryTemp                 |
| createdAt                 |     | timestamp                   |
+---------------------------+     | createdAt                   |
| INDEX: (meterId,timestamp)|     +-----------------------------+
+---------------------------+     | INDEX: (vehicleId,timestamp)|
                                  +-----------------------------+

+---------------------------+     +-----------------------------+
| meter_live_status         |     | vehicle_live_status         |
| (HOT - upsert)           |     | (HOT - upsert)             |
+---------------------------+     +-----------------------------+
| meterId (PK)             |     | vehicleId (PK)              |
| kwhConsumedAc             |     | meterId (FK to meter)       |
| voltage                   |     | soc                         |
| lastTimestamp             |     | kwhDeliveredDc              |
| updatedAt                 |     | batteryTemp                 |
+---------------------------+     | lastTimestamp               |
                                  | updatedAt                   |
                                  +-----------------------------+
```

### Why This Schema?

- **History tables** grow unbounded (billions of rows) but are only queried with indexed time-range filters
- **Live tables** have at most 10,000 rows (one per device) and serve instant O(1) lookups by primary key
- The composite index `(deviceId, timestamp)` on history tables allows the analytics query to efficiently scan only the relevant 24h window for a specific device

---

## Data Correlation Strategy

The analytics endpoint correlates AC energy (from the grid-side meter) with DC energy (from the vehicle-side charger) to calculate power conversion efficiency.

### How Correlation Works

1. Each vehicle reading optionally includes a `meterId` field, linking the vehicle to the smart meter it charges through
2. This `meterId` is stored in the `vehicle_live_status` table
3. When the analytics endpoint is called for a vehicle:
   - Look up the associated `meterId` from `vehicle_live_status` (instant PK lookup)
   - Query `vehicle_readings_history` for 24h DC stats (index scan)
   - Query `meter_readings_history` for 24h AC stats (index scan)
   - Calculate: `efficiency = totalDcDelivered / totalAcConsumed`

### Power Loss Thesis

```
AC from Grid  ──>  Charger  ──>  DC to Battery
   100 kWh    ──>  (loss)   ──>    ~90 kWh

Efficiency = DC / AC = 90 / 100 = 0.90 (90%)
```

- **Normal**: 85-95% efficiency (heat loss during AC-to-DC conversion)
- **Alert**: Below 85% indicates hardware fault or energy leakage

---

## Handling 14.4M Records/Day

### The Math

- 10,000 devices x 2 streams x 1 reading/min x 1,440 min/day = **28.8M total inserts/day**
- Per stream: 10,000 x 1,440 = **14.4M records/day**

### Strategies Employed

1. **Batch Ingestion**: The `/batch` endpoints accept arrays of readings, reducing HTTP overhead and enabling bulk INSERT operations

2. **Parallel Writes**: History INSERT and live UPSERT execute concurrently via `Promise.all`, halving the write latency

3. **Minimal Indexes on History Tables**: Only the composite `(deviceId, timestamp)` index is maintained - additional indexes would slow down the write-heavy ingestion

4. **Hot Table Size Control**: Live status tables never grow beyond the device count (~10,000 rows), ensuring dashboard queries remain O(1)

5. **Composite Index Design**: The `(deviceId, timestamp)` index serves the analytics query pattern perfectly - PostgreSQL can seek directly to the device's readings and scan only the 24h window

### Future Scaling Considerations

For production with billions of rows:

- **Table Partitioning**: Partition history tables by time range (e.g., monthly) to enable partition pruning during queries and efficient data archival
- **Connection Pooling**: Use PgBouncer for connection management at 10,000+ concurrent device connections
- **Write Buffering**: Buffer incoming readings in-memory or Redis, then flush to PostgreSQL in bulk at regular intervals
- **TimescaleDB**: A PostgreSQL extension purpose-built for time-series data with automatic partitioning and compression

---

## Project Structure

```
src/
  main.ts                          # Application entry point
  app.module.ts                    # Root module (wires everything together)
  ingestion/
    ingestion.module.ts            # Ingestion feature module
    ingestion.controller.ts        # HTTP route handlers
    ingestion.service.ts           # Business logic (dual-write)
    dto/
      meter-reading.dto.ts         # Meter payload validation
      vehicle-reading.dto.ts       # Vehicle payload validation
    entities/
      meter-reading-history.entity.ts   # Cold store: meter history
      vehicle-reading-history.entity.ts # Cold store: vehicle history
      meter-live-status.entity.ts       # Hot store: meter latest state
      vehicle-live-status.entity.ts     # Hot store: vehicle latest state
  analytics/
    analytics.module.ts            # Analytics feature module
    analytics.controller.ts        # Analytics route handler
    analytics.service.ts           # Analytics business logic
scripts/
  seed.ts                          # Quick test data seeder
  simulate.ts                     # Full-scale data simulator
docker-compose.yml                 # PostgreSQL + App containers
Dockerfile                         # Application container image
```

---

## Tech Stack

- **Runtime**: Node.js 20
- **Framework**: NestJS (TypeScript)
- **Database**: PostgreSQL 16
- **ORM**: TypeORM
- **Validation**: class-validator + class-transformer
- **API Docs**: Swagger (OpenAPI)
- **Containerization**: Docker + Docker Compose
