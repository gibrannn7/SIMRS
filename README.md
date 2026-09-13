# SIMRS IBUNDA

Sistem Informasi Manajemen Rumah Sakit (SIMRS) dan Rekam Medis Elektronik (RME) terintegrasi untuk pengelolaan operasional klinis fasyankes, pendaftaran pasien, antrean multimedia, farmasi, kasir, dan integrasi SATUSEHAT Kemenkes RI.

<p align="left">
  <img src="https://img.shields.io/badge/FastAPI-0.115.0+-009688?style=flat&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/Python-3.12+-3776AB?style=flat&logo=python&logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/Next.js-15.5.25-000000?style=flat&logo=nextdotjs&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/React-19.1.0-61DAFB?style=flat&logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4.0-06B6D4?style=flat&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/SQLAlchemy-2.0.32+-D71F00?style=flat&logo=sqlalchemy&logoColor=white" alt="SQLAlchemy" />
  <img src="https://img.shields.io/badge/MySQL-8.4-4479A1?style=flat&logo=mysql&logoColor=white" alt="MySQL" />
  <img src="https://img.shields.io/badge/Redis-7.x-DC382D?style=flat&logo=redis&logoColor=white" alt="Redis" />
</p>

---

## Deskripsi Proyek

SIMRS IBUNDA dirancang untuk mendigitalkan seluruh alur operasional fasilitas pelayanan kesehatan (fasyankes) secara terpadu. Sistem menangani pendaftaran pasien, pemanggilan antrean poliklinik secara realtime, pengisian rekam medis elektronik terstruktur (SOAP) dan partograf kebidanan, peracikan e-resep farmasi, pembayaran kasir, serta pelaporan audit trail medikolegal.

### Fitur Utama

- Autentikasi dan Otorisasi Berbasis Peran (RBAC): Pembatasan akses berbasis peran untuk Administrator, Petugas Pendaftaran, Perawat, Dokter, Farmasi, dan Kasir dengan otentikasi JWT (JSON Web Token).
- Manajemen Pasien dan Rekam Medis: Pencatatan identitas pasien dengan enkripsi tingkat kolom (AES-256-GCM) untuk NIK dan nomor BPJS, serta pencarian instan menggunakan Blind Indexing (HMAC-SHA256).
- Antrean Poliklinik Realtime: Pengelolaan nomor antrean loket dan poli menggunakan WebSockets dan Redis Pub/Sub, dilengkapi layar tampilan audio-visual pemanggilan antrean (Web Speech API).
- Rekam Medis Elektronik (RME): Pencatatan anamnesis terstruktur (Subjective, Objective, Assessment, Plan), integrasi diagnosis ICD-10 dan tindakan ICD-9-CM, pemantauan tanda vital (TTV), serta lembar partograf kebidanan.
- Modul Farmasi (E-Resep): Verifikasi resep elektronik, validasi keselamatan pasien (5 Benar), penyesuaian stok obat, dan pencetakan etiket dosis obat.
- Modul Kasir dan Billing: Kalkulasi rincian biaya registrasi, tindakan medis, jasa dokter, dan resep obat dengan penerbitan invoice pembayaran pasien (Umum maupun BPJS).
- Interoperabilitas SATUSEHAT: Sinkronisasi data pasien (FHIR Resource Patient) dan kunjungan rawat jalan (FHIR Resource Encounter) ke platform SATUSEHAT Kemenkes RI via standar HL7 FHIR R4.
- Audit Trail Kriptografis: Pencatatan mutasi data klinis dan finansial dengan verifikasi rantai hash SHA-256 untuk memastikan integritas catatan medikolegal.

---

## Tech Stack

| Komponen | Teknologi | Versi Eksak Dependensi |
| :--- | :--- | :--- |
| **Backend Framework** | FastAPI | `>= 0.115.0` |
| **Runtime Backend** | Python | `>= 3.12` |
| **ASGI Web Server** | Uvicorn (Standard) | `>= 0.30.0` |
| **ORM & Database Driver** | SQLAlchemy / Asyncmy / Aiomysql | SQLAlchemy `>= 2.0.32`, Asyncmy `>= 0.2.9`, Aiomysql `>= 0.2.0` |
| **Skema & Validasi** | Pydantic / Pydantic Settings | `>= 2.8.0` / `>= 2.4.0` |
| **Migrasi Basis Data** | Alembic | `>= 1.14.0` |
| **Kriptografi & Auth** | Cryptography / PyJWT / Bcrypt | Cryptography `>= 43.0.0`, PyJWT `>= 2.9.0`, Bcrypt `>= 4.2.0` |
| **Cache & Message Broker** | Redis / Redis-py | Redis `>= 5.0.8` |
| **HTTP Client** | HTTPX | `>= 0.27.0` |
| **Frontend Framework** | Next.js (App Router, Turbopack) | `15.5.25` |
| **UI Library** | React / React DOM | `19.1.0` |
| **Styling & Icons** | Tailwind CSS / Lucide React | Tailwind CSS `^4.0.0`, Lucide React `^1.40.0` |
| **Bahasa Frontend** | TypeScript | `^5.0.0` |
| **State & Data Fetching** | Zustand / TanStack React Query | Zustand `^5.0.15`, React Query `^5.102.8` |
| **HTTP Client Frontend** | Axios | `^1.20.0` |
| **Basis Data Utama** | MySQL Server (InnoDB) | `8.4` |

---

## Struktur Direktori

```text
SIMRS-IBUNDA/
├── backend/                        # Backend service engine (FastAPI)
│   ├── alembic/                    # Skrip migrasi schema database
│   │   └── versions/               # File versi migrasi Alembic
│   ├── app/                        # Sumber kode utama backend
│   │   ├── api/                    # Handler routing dan dependency injection
│   │   │   ├── deps.py             # Auth & DB session dependencies
│   │   │   └── v1/endpoints/       # Endpoint per modul (auth, pasien, antrean, dll)
│   │   ├── core/                   # Konfigurasi aplikasi, keamanan, dan DB engine
│   │   ├── db/                     # Script seeder data master
│   │   ├── models/                 # Definisi tabel SQLAlchemy ORM
│   │   ├── schemas/                # Skema validasi Pydantic v2
│   │   └── services/               # Business logic & integrasi SATUSEHAT
│   ├── tests/                      # Unit testing & integration testing (Pytest)
│   ├── alembic.ini                 # Konfigurasi migrasi basis data
│   └── requirements.txt            # Daftar dependensi Python
│
├── frontend/                       # Web application presentation layer (Next.js)
│   ├── public/                     # Aset statis dan logo instansi
│   ├── src/
│   │   ├── app/                    # Routing halaman Next.js 15 App Router
│   │   │   ├── (auth)/login/       # Halaman login portal
│   │   │   ├── (dashboard)/        # Layout dan modul pendaftaran, antrean, poli, farmasi, kasir
│   │   │   └── display-antrean/    # Tampilan audio-visual monitor antrean poli
│   │   ├── components/             # Reusable UI components dan context providers
│   │   ├── lib/                    # API client instance dan utilitas helper
│   │   └── stores/                 # Global state management (Zustand)
│   ├── package.json                # Dependensi dan scripts Node.js
│   ├── postcss.config.mjs          # Konfigurasi PostCSS Tailwind CSS v4
│   └── tsconfig.json               # Konfigurasi compiler TypeScript
│
└── .gitignore                      # Pola pengecualian Git repository
```

---

## Prasyarat & Environment

### Kebutuhan Sistem
- Python 3.12 atau versi lebih baru
- Node.js 20.x atau 22.x LTS dan npm
- MySQL Server 8.4 (InnoDB engine, character set `utf8mb4`)
- Redis Server 7.x

### Konfigurasi Backend (`backend/.env`)
Salin berkas `backend/.env.example` ke `backend/.env` dan sesuaikan nilainya:

```ini
# SERVER & APP CONFIG
APP_ENV=development
APP_NAME="SIMRS RSU Ibunda"
APP_PORT=8000
SECRET_KEY=masukkan_64_karakter_acak_hex_untuk_jwt
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=480

# DATABASE CONFIG (MySQL 8.4)
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=password_db_lokal
DB_NAME=simrs_ibunda

# CACHE & REALTIME (Redis 7)
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_PASSWORD=

# DATA ENCRYPTION (Column-Level Encryption - AES 256 GCM)
# Wajib tepat 32 karakter string ASCII
DATA_ENCRYPTION_KEY=kunci_rahasia_32_karakter_tepat!!

# INTEGRASI SATUSEHAT KEMENKES (SANDBOX)
SATUSEHAT_ENV=sandbox
SATUSEHAT_AUTH_URL=https://api-satusehat-stg.dto.kemkes.go.id/oauth2/v1
SATUSEHAT_FHIR_URL=https://api-satusehat-stg.dto.kemkes.go.id/fhir-r4/v1
SATUSEHAT_ORGANIZATION_ID=org_id_dari_kemkes
SATUSEHAT_CLIENT_ID=client_id_dari_kemkes
SATUSEHAT_CLIENT_SECRET=client_secret_dari_kemkes
```

### Konfigurasi Frontend (`frontend/.env.local`)
Buat berkas `frontend/.env.local` pada direktori frontend:

```ini
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_WS_URL=ws://localhost:8000/api/v1/antrean/ws
```

---

## Cara Menjalankan Proyek

### 1. Menyiapkan dan Menjalankan Backend

1. Buka terminal dan arahkan ke direktori `backend`:
   ```bash
   cd backend
   ```
2. Buat dan aktifkan virtual environment Python:
   ```bash
   python -m venv .venv
   # Windows (PowerShell):
   .venv\Scripts\Activate.ps1
   # Linux / macOS:
   source .venv/bin/activate
   ```
3. Instalasi dependensi:
   ```bash
   pip install -r requirements.txt
   ```
4. Eksekusi migrasi skema basis data:
   ```bash
   alembic upgrade head
   ```
5. Inisialisasi data master (Akun Pengguna, Poliklinik, dan Dokter):
   ```bash
   python -m app.db.seed
   ```
6. Jalankan server FastAPI:
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
   ```

Akses backend:
- Root Service: `http://localhost:8000`
- Swagger UI (OpenAPI Docs): `http://localhost:8000/docs`
- ReDoc Docs: `http://localhost:8000/redoc`

### 2. Menyiapkan dan Menjalankan Frontend

1. Buka terminal baru dan arahkan ke direktori `frontend`:
   ```bash
   cd frontend
   ```
2. Instalasi paket dependensi:
   ```bash
   npm install
   ```
3. Jalankan development server dengan Turbopack:
   ```bash
   npm run dev
   ```

Akses frontend:
- Portal Web SIMRS: `http://localhost:3000`
- Layar Monitor Antrean Poli: `http://localhost:3000/display-antrean`

---

## Dokumentasi API & Format Data

### Ringkasan Endpoint Utama (`/api/v1`)

| Modul | Method | Endpoint | Keterangan |
| :--- | :--- | :--- | :--- |
| **Auth** | `POST` | `/api/v1/auth/login` | Login staf untuk memperoleh Bearer JWT Token |
| **Auth** | `GET` | `/api/v1/auth/me` | Mengambil data profil dan role user yang sedang login |
| **Pasien** | `GET` | `/api/v1/pasien/` | Pencarian pasien berdasarkan NIK, No RM, atau Nama |
| **Pasien** | `POST` | `/api/v1/pasien/` | Pendaftaran pasien baru (dengan enkripsi kolom NIK/BPJS) |
| **Antrean** | `POST` | `/api/v1/antrean/tiket` | Penerbitan nomor antrean poliklinik baru |
| **Antrean** | `GET` | `/api/v1/antrean/display` | Data nomor antrean aktif untuk monitor display |
| **Antrean** | `POST` | `/api/v1/antrean/panggil` | Panggilan antrean dan broadcast suara via WebSocket |
| **Antrean** | `WS` | `/api/v1/antrean/ws` | Saluran WebSocket realtime event pemanggilan antrean |
| **Rekam Medis** | `POST` | `/api/v1/rekam-medis/asesmen` | Simpan data SOAP, diagnosa ICD-10, dan tindakan dokter |
| **Farmasi** | `GET` | `/api/v1/farmasi/antrean-resep` | Daftar antrean resep masuk untuk verifikasi farmasi |
| **Farmasi** | `POST` | `/api/v1/farmasi/selesaikan-resep/{id}` | Finalisasi racik obat dan validasi keselamatan pasien |
| **Kasir** | `GET` | `/api/v1/kasir/tagihan/{kunjungan_id}` | Kalkulasi total rincian tagihan tindakan dan obat |
| **Kasir** | `POST` | `/api/v1/kasir/bayar` | Proses pelunasan pembayaran kasir dan cetak kwitansi |
| **SATUSEHAT** | `POST` | `/api/v1/satusehat/sync-encounter/{kunjungan_id}` | Kirim resource encounter ke platform SATUSEHAT |

### Contoh Sampel Payload

#### 1. Pendaftaran Pasien Baru (`POST /api/v1/pasien/`)
**Request Body (JSON):**
```json
{
  "nama_pasien": "Siti Nurhaliza",
  "nik": "3673014508920001",
  "no_bpjs": "0001234567890",
  "jenis_kelamin": "P",
  "tanggal_lahir": "1992-08-15",
  "golongan_darah": "O",
  "no_telepon": "081234567890",
  "alamat_domisili": "Jl. Raya Serang Km. 4 No. 12, Serang, Banten"
}
```

**Response (JSON):**
```json
{
  "id": 101,
  "nomor_rm": "RM-2026-000101",
  "nama_pasien": "Siti Nurhaliza",
  "nik": "3673014508920001",
  "no_bpjs": "0001234567890",
  "jenis_kelamin": "P",
  "tanggal_lahir": "1992-08-15",
  "golongan_darah": "O",
  "no_telepon": "081234567890",
  "alamat_domisili": "Jl. Raya Serang Km. 4 No. 12, Serang, Banten",
  "ihs_number": "P00123456789",
  "created_at": "2026-09-13T06:55:00"
}
```

#### 2. Input Asesmen Medis SOAP & E-Resep (`POST /api/v1/rekam-medis/asesmen`)
**Request Body (JSON):**
```json
{
  "kunjungan_id": 205,
  "anamnesis_s": "Pasien mengeluh demam sejak 3 hari disertai batuk kering.",
  "pemeriksaan_o": "TD: 120/80 mmHg, Nadi: 82x/m, Suhu: 38.5 C, RR: 18x/m. Paru: vesikuler normal.",
  "diagnosis_a": "Demam Dengue tanpa komplikasi",
  "kode_icd10": "A90",
  "tindakan_p": "Edukasi hidrasi cairan, rawat jalan, monitoring tanda bahaya trombositopenia.",
  "kode_icd9": "89.07",
  "resep": [
    {
      "nama_obat": "Paracetamol 500mg Tab",
      "jumlah": 10,
      "satuan": "tablet",
      "aturan_pakai": "3 x 1 tablet sesudah makan (jika demam)"
    }
  ]
}
```
