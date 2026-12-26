<div align="center">

<h1>Ticketizer</h1>

<p><em>High-concurrency distributed ticket booking engine built on Spring Cloud, Redis Lua, Kafka, PostgreSQL, and Next.js with an interactive 3D &amp; Photorealistic Theatre Seat Viewer.</em></p>

[![Java](https://img.shields.io/badge/Java_21-ED8B00?style=flat-square&logo=openjdk&logoColor=white)](https://openjdk.org/projects/jdk/21/)
[![Spring Boot](https://img.shields.io/badge/Spring_Boot_3.3-6DB33F?style=flat-square&logo=spring&logoColor=white)](https://spring.io/projects/spring-boot)
[![Spring Cloud](https://img.shields.io/badge/Spring_Cloud_2023-6DB33F?style=flat-square&logo=spring&logoColor=white)](https://spring.io/projects/spring-cloud)
[![Next.js](https://img.shields.io/badge/Next.js_16-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![Three.js](https://img.shields.io/badge/Three.js_R3F-000000?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL_16-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Redis](https://img.shields.io/badge/Redis_7-DC382D?style=flat-square&logo=redis&logoColor=white)](https://redis.io)
[![Kafka](https://img.shields.io/badge/Apache_Kafka-231F20?style=flat-square&logo=apachekafka&logoColor=white)](https://kafka.apache.org)
[![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)](LICENSE)

**[Live Demo](https://ticketizer-five.vercel.app)** · **[Interactive JMeter Reports](https://shvetgharework.github.io/Ticketizer/)** · **[Video Walkthrough](https://youtu.be/4TIaE3U9K-Q)** · **[Load Test Suite](load-tests/README.md)** · **[CI Workflows](.github/workflows/ci.yml)**

</div>

---

## Verified Load Test & Zero-Overselling Proofs (For Reviewers)

All concurrency, zero-overselling, and database availability claims are backed by **interactive Apache JMeter 5.6.3 HTML dashboards, PostgreSQL verification queries, and GitHub Actions workflows** in this repository.

> **Interactive JMeter HTML Dashboards:**
> - **[Open JMeter Reports Portal (GitHub Pages)](https://shvetgharework.github.io/Ticketizer/)**
> - **[10k Write Burst & DB Availability HTML Report](https://shvetgharework.github.io/Ticketizer/reports/burst-report/index.html)** (`docs/reports/burst-report/index.html`)
> - **[10k Single-Seat Contention HTML Report](https://shvetgharework.github.io/Ticketizer/reports/contention-report/index.html)** (`docs/reports/contention-report/index.html`)

### 1. Live Benchmark Results (JMeter CLI → API Gateway `:8080` → Booking Service `:8083` → Redis 7 + PostgreSQL 16)

| Test Scenario | Requests | Winners (`200 OK`) | Rejected (`409 Conflict`) | Error Rate | Outcome |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **10k Single-Seat Contention** ([`ticketizer-contention-10k.jmx`](load-tests/ticketizer-contention-10k.jmx), seat `E7`) | `10,000` | **`1`** | `9,128` *(+ initial spike `604` connect / `267` `500`)* | — | **Zero overselling** |
| **10k Write Burst** ([`ticketizer-burst-10k.jmx`](load-tests/ticketizer-burst-10k.jmx), all 150 seats) | `10,000` | **`149`** *(remaining seats)* | `9,851` | **`0.00%`** | **Zero overselling** |
| **DB Read Availability Probe** (`GET /api/v1/theatre/shows` during burst) | `500` | **`500`** | `0` | **`0.00%`** | **100% available** (`median 341.5 ms`, `min 23.0 ms`) |

### 2. PostgreSQL Integrity Proof ([`verify-zero-overselling.sql`](load-tests/verify-zero-overselling.sql))
Executed immediately after the 20,500-request JMeter runs:
- Duplicate `(show_id, seat_id)` in `theatre_booked_seats`: **`0 rows`**
- Duplicate `(show_id, seat_id)` in `bookings` (`CONFIRMED`): **`0 rows`**
- `pg_stat_activity` on `ticketflow` post-burst: **`1 active`**, **`10 idle`** connections

### 3. Automated & On-Demand CI Proof
- **Every Push / PR ([`.github/workflows/ci.yml`](.github/workflows/ci.yml))**: Runs JUnit 5 concurrency/expiry/idempotency/security tests (`TheatreBookingServiceTest` — 100 simultaneous threads on 1 seat) + frontend `tsc --noEmit` and `next build`.
- **On-Demand Public JMeter Run ([`.github/workflows/load-test.yml`](.github/workflows/load-test.yml))**: Spins up PostgreSQL 16 + Redis 7 in GitHub Actions, runs the 10k JMeter suite, verifies `0` duplicate rows in SQL, and uploads the full HTML dashboard report as a downloadable Actions artifact.

---

## How It Was Conquered (Engineering Breakdown)

1. **Atomic Redis Lua Locking ([`hold_seats_atomic.lua`](src/booking-service/src/main/resources/scripts/hold_seats_atomic.lua))**
   - Redis executes Lua scripts single-threadedly and atomically. Up to 6 seats are checked and locked with a 5-minute TTL (`EX 300`) in one atomic step—eliminating `SELECT FOR UPDATE` deadlocks and check-then-act races.
2. **PostgreSQL as Final Authority ([`V1__theatre_booking_schema.sql`](src/booking-service/src/main/resources/db/migration/V1__theatre_booking_schema.sql))**
   - `theatre_booked_seats` enforces `CONSTRAINT uq_theatre_booked_seat UNIQUE (show_id, seat_id)`. Even under concurrent settlement, PostgreSQL rejects any duplicate seat.
3. **Server-Side Pricing, Idempotency & Security ([`TheatreBookingService.java`](src/booking-service/src/main/java/com/example/Ticketizer/features/theatre/TheatreBookingService.java))**
   - Totals are calculated strictly on the server from `theatre_shows` category prices (client prices are never trusted).
   - Payments require an `Idempotency-Key` header (safe retries), enforce `X-Guest-Id` ownership (`403 Forbidden` on mismatch), and reject expired holds (`410 Gone`).
   - Explicit CORS allowlist (`APP_CORS_ALLOWED_ORIGINS`) replaces wildcard origins.
4. **Decoupled Event Pipeline (Spring Cloud Gateway + Eureka + Kafka)**
   - `api-gateway` routes requests via Eureka service discovery (`lb://booking-service`), while Kafka (`ticket-reservations`) buffers async reservation writes in the core booking flow so PostgreSQL connection pools stay healthy.
5. **Interactive 2D, 3D & Photorealistic Seat Preview (`frontend/`)**
   - **2D Map**: Keyboard-accessible (`Arrow` keys, `Home`/`End`, ARIA grid) and mobile-friendly.
   - **3D Hall** (lazy-loaded Three.js + React Three Fiber): Instanced velvet seating, proscenium stage, amber step/cove lighting, WebGL fallback, and **`1.15m` Seated Eye-Height Preview View** with drag look-around and seated heads in front.
   - **Pictorial View**: Photorealistic hall overview with clickable seat hotspots, 9-zone approximate seat preview, and screen poster overlay.

---

## Architecture Overview

```mermaid
graph TD
    Client[Next.js Frontend] -->|HTTP / JSON| Gateway[API Gateway :8080]

    subgraph Discovery & Tracing
        Eureka[Eureka Server :8761]
        Zipkin[Zipkin :9411]
    end

    subgraph Microservices
        Gateway --> Auth[Auth Service :8081]
        Gateway --> Inventory[Inventory Service :8082]
        Gateway --> Booking[Booking Service :8083]
        Gateway --> Payment[Payment Service :8084]
        Gateway --> Notification[Notification Service :8085]
    end

    subgraph Data & Messaging
        Postgres[(PostgreSQL 16 :5499)]
        Redis[(Redis 7 :6379)]
        Kafka[[Kafka :9092]]
    end

    Booking --> Postgres & Redis & Kafka
    Inventory --> Postgres & Redis
    Auth --> Postgres
    Notification --> Postgres & Redis & Kafka
```

---

## Quick Start & Demo Script

### Prerequisites
- Docker & Docker Compose, Java 21, Node.js 18+

### 1. Start Infrastructure & Backend
```bash
docker compose up -d postgres redis zookeeper kafka eureka-server zipkin
./mvnw -pl src/booking-service spring-boot:run
./mvnw -pl src/api-gateway spring-boot:run
```

### 2. Run Frontend
```bash
cd frontend
npm install
npm run dev
```

### 3. Run Tests & Demo Flow
```bash
# Unit & 100-thread concurrency tests
./mvnw -pl src/booking-service -am test
```
1. Open `http://localhost:3000/theatre` (or any show at `/events/{id}/shows/{showId}/seats`).
2. Select up to 6 seats on the **2D Map**, switch to **3D Hall** or **Pictorial**, and click **Preview View** to inspect the `1.15m` seated perspective.
3. Click **Hold Seats** (5-minute atomic Redis hold) and **Complete Demo Pay** (idempotent settlement).

---

<div align="center">

Built by [Shvet Ghare](https://shvet.vercel.app)

</div>
