# Ticketizer Apache JMeter Load & Zero-Overselling Proof Guide

## Step 1: Start Infrastructure & Services
```powershell
docker compose up -d postgres redis zookeeper kafka eureka-server zipkin
./mvnw -pl src/booking-service spring-boot:run
./mvnw -pl src/api-gateway spring-boot:run
```

## Step 2: Generate Test Data (`guests.csv` & `seats.csv`)
```powershell
./load-tests/generate-data.ps1
```

## Step 3: Run 10,000-Request Single-Seat Contention Test (Zero Overselling)
Run JMeter in **non-GUI CLI mode** from the `load-tests` directory:
```powershell
cd load-tests
New-Item -ItemType Directory -Force -Path results/contention-report | Out-Null
jmeter -n -t ticketizer-contention-10k.jmx -Jthreads=1000 -Jloops=10 -JsyncGroup=1000 -JtargetSeat=E7 -l results/contention.jtl -e -o results/contention-report
```
**Expected Proof:**
- Open `load-tests/results/contention-report/index.html`.
- `POST Hold Single Seat`: **10,000 samples**, **0% Error rate** (asserting `200` or `409`), with **1 × `200 OK`** and **9,999 × `409 Conflict`**.

## Step 4: Run 10,000+ Burst & DB Availability Test
```powershell
New-Item -ItemType Directory -Force -Path results/burst-report | Out-Null
jmeter -n -t ticketizer-burst-10k.jmx -Jthreads=500 -Jloops=20 -l results/burst.jtl -e -o results/burst-report
```
**Expected Proof:**
- `GET Shows (DB Read Probe)` stays **100% `200 OK`** with low p95 latency while the 10,000-request write burst runs.

## Step 5: Capture Database, Kafka, Redis & Zipkin Proof
1. **PostgreSQL (0 duplicates)**:
   ```powershell
   Get-Content verify-zero-overselling.sql | docker exec -i ticketflow-postgres psql -U ticketflow -d ticketflow
   ```
2. **Kafka Consumer Group Drain**:
   ```powershell
   docker exec ticketflow-kafka kafka-consumer-groups --bootstrap-server localhost:9092 --describe --all-groups
   ```
3. **Redis Command Throughput**:
   ```powershell
   docker exec ticketflow-redis redis-cli INFO stats | findstr total_commands_processed
   ```
4. **Zipkin Trace Waterfall**: Open `http://localhost:9411` and screenshot traces matching the `.jtl` run timestamp.
