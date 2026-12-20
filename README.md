# E-Commerce Microservices Communication via HTTP (NestJS)

Implementasi tugas **Modul Praktikum Backend Development (DT199) Pertemuan ke-9**: Komunikasi Antar Microservices via HTTP menggunakan NestJS `HttpModule` (`@nestjs/axios`).

## Daftar Layanan

| Service | Port | Deskripsi |
| --- | --- | --- |
| **User Service** (`user-service`) | `3001` | CRUD data pengguna (in-memory), `TransformInterceptor`, `ValidationPipe`, `GET /health` |
| **Product Service** (`product-service`) | `3002` | CRUD produk, validasi `createdBy` ke User Service (`POST /products`), pengayaan detail `creator` (`GET /products`, `GET /products/:id`), pengurangan stok (`PATCH /products/:id/stock`), retry 3x, cache fallback, `GET /health` |
| **Order Service** (`order-service`) | `3003` | Pembuatan dan daftar order, validasi produk & stok ke Product Service, pengurangan stok via HTTP `PATCH /products/:id/stock`, retry 3x, `GET /health` |

## Fitur Utama & Nilai Plus

1. **Product Service → User Service**
   - Validasi user sebelum membuat produk (`POST /products`).
   - Pengambilan detail user saat menampilkan produk (`GET /products`, `GET /products/:id`) dengan *unwrapping* response `TransformInterceptor`.
   - Error handling lengkap: `404` → `400 Bad Request` (user tidak valid saat create), `ECONNREFUSED` → `503 Service Unavailable`, timeout → `504 Gateway Timeout`, upstream 5xx/error lain → `502 Bad Gateway`.
2. **Order Service → Product Service**
   - Validasi keberadaan produk (`404 Not Found` jika tidak ada) dan kecukupan stok (`400 Bad Request` jika kurang).
   - Pengurangan stok produk via `PATCH /products/:id/stock`.
   - Error handling lengkap untuk `404`, `400`, `502`, `503`, `504`.
3. **Resilience & Observability (Nilai Plus)**
   - **Retry mechanism (3 percobaan)** dengan linear backoff (`300ms`, `600ms`) khusus untuk kegagalan transien (tidak me-retry error `4xx`).
   - **In-memory cache fallback** (TTL 5 menit) pada pembacaan detail user (`GET /products`, `GET /products/:id`) ketika User Service tidak tersedia.
   - **Health check terpadu** (`GET /health`) di ketiga service yang ikut memeriksa koneksi ke upstream dependency.
   - **Structured communication logging** (`[REQ]`, `[RES]`, `[RETRY]`, `[CACHE-FALLBACK]`, `[ERR]`, `[HEALTH]`) lengkap dengan URL, status HTTP, dan durasi eksekusi (ms).
   - **Dokumentasi perbandingan HTTP vs gRPC vs Kafka** di [`docs/comparison-http-grpc-kafka.md`](./docs/comparison-http-grpc-kafka.md).

## Menjalankan Ketiga Service

Jalankan di tiga terminal terpisah:

```bash
# Terminal 1 - User Service (port 3001)
cd user-service
npm install
npm run start:dev

# Terminal 2 - Product Service (port 3002)
cd product-service
npm install
npm run start:dev

# Terminal 3 - Order Service (port 3003)
cd order-service
npm install
npm run start:dev
```

## Contoh Pengujian dengan cURL

```bash
# 1. Buat user baru di User Service
curl -X POST http://localhost:3001/users \
  -H "Content-Type: application/json" \
  -d '{"name":"Andi Wijaya","email":"andi@example.com","password":"password123"}'

# 2. Buat produk dengan user valid (201 Created)
curl -X POST http://localhost:3002/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Keyboard","slug":"keyboard","price":500000,"stock":25,"createdBy":1}'

# 3. Lihat produk lengkap dengan detail creator dari User Service
curl http://localhost:3002/products/1

# 4. Buat produk dengan user tidak valid (400 Bad Request)
curl -X POST http://localhost:3002/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Mouse","slug":"mouse","price":150000,"stock":50,"createdBy":999}'

# 5. Buat order di Order Service (memvalidasi & mengurangi stok produk)
curl -X POST http://localhost:3003/orders \
  -H "Content-Type: application/json" \
  -d '{"productId":1,"quantity":2,"customerName":"Andi Wijaya"}'

# 6. Order dengan stok tidak mencukupi (400 Bad Request)
curl -X POST http://localhost:3003/orders \
  -H "Content-Type: application/json" \
  -d '{"productId":1,"quantity":999,"customerName":"Andi Wijaya"}'

# 7. Health check (memeriksa koneksi antar service)
curl http://localhost:3002/health
curl http://localhost:3003/health
```
