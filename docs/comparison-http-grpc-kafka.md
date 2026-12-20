# Perbandingan Mekanisme Komunikasi Antar Microservices: HTTP/REST vs gRPC vs Apache Kafka

Dokumen ini merupakan bagian dari fitur tambahan (**nilai plus**) tugas **MP-BED-09** untuk mendokumentasikan alasan pemilihan komunikasi HTTP/REST serta perbandingan trade-off dengan gRPC dan Message Queue (Apache Kafka).

## 1. Tabel Perbandingan Utama

| Aspek | HTTP/REST | gRPC | Message Queue (Apache Kafka) |
| --- | --- | --- | --- |
| **Protokol** | HTTP/1.1 atau HTTP/2 | HTTP/2 | Binary TCP |
| **Format Data** | JSON (text, human-readable) | Protocol Buffers / Protobuf (binary) | Binary / JSON / Avro |
| **Gaya Komunikasi** | Synchronous request-response | Synchronous (unary & bidirectional streaming) | Asynchronous publish-subscribe |
| **Latency** | Moderat (~2–5 ms lokal) | Rendah (~0,5–2 ms lokal) | Tinggi (eventual consistency) |
| **Throughput** | Moderat | Tinggi | Sangat tinggi (jutaan event/detik) |
| **Coupling** | Tight (caller mengetahui alamat & endpoint target) | Tight (kontrak skema `.proto`) | Loose (producer & consumer terpisah lewat topic) |
| **Durability & Replay** | Tidak bawaan (request hilang jika receiver down) | Tidak bawaan | Ya (log tersimpan di broker, bisa di-replay) |
| **Debugging & Tooling** | Sangat mudah (`curl`, Postman, browser) | Lebih sulit (`grpcurl`, Postman gRPC, refleksi `.proto`) | Kompleks (butuh Kafka UI / CLI consumer) |
| **Cocok untuk** | Validasi synchronous, integrasi umum, API gateway | Komunikasi internal berkinerja tinggi & streaming | Event-driven, notifikasi, audit log, pemrosesan real-time |

## 2. Alasan Pemilihan HTTP/REST pada Studi Kasus E-Commerce Ini

1. **Kebutuhan Synchronous Validation**: Saat `POST /products` memvalidasi `createdBy` ke User Service, atau `POST /orders` memvalidasi & mengurangi stok di Product Service, client membutuhkan keputusan langsung (`201 Created` vs `400 Bad Request`).
2. **Kesederhanaan & Observabilitas**: Format JSON dan tooling standar (`curl`, Postman, HTTP status code `404`/`502`/`503`/`504`) mempermudah pengujian, logging, dan debugging.
3. **Ekosistem NestJS**: `@nestjs/axios` (`HttpModule`) terintegrasi langsung dengan RxJS, timeout Axios, interceptor, dan exception filter NestJS.

## 3. Kapan Sebaiknya Beralih ke gRPC atau Apache Kafka?

- **Gunakan gRPC** apabila trafik internal antar service sangat tinggi (high-throughput), membutuhkan latency sub-milidetik, kontrak API ketat lintas bahasa pemrograman (misal NestJS ↔ Go/Rust), atau streaming data dua arah.
- **Gunakan Apache Kafka** apabila aksi lanjutan tidak perlu menghambat respons ke user (asynchronous), misalnya: mengirim email konfirmasi order, memperbarui analitik penjualan, mencatat audit log, atau sinkronisasi read-model ke banyak service sekaligus (*multiple consumer groups*).
