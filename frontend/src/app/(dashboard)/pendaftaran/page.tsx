"use client";

import React, { useEffect, useState, useTransition } from "react";
import {
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  IdCard,
  Loader2,
  Phone,
  Printer,
  Search,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { extractErrorMessage } from "@/lib/utils";

interface Pasien {
  id: number;
  nomor_rm: string;
  nik: string;
  no_bpjs?: string | null;
  nama_pasien: string;
  jenis_kelamin: "L" | "P";
  tanggal_lahir: string;
  golongan_darah?: string | null;
  no_telepon: string;
  alamat_domisili: string;
  ihs_number?: string | null;
  created_at: string;
}

interface PoliRef {
  id: number;
  kode_poli: string;
  nama_poli: string;
  lokasi_lantai: number;
  ihs_location_id: string;
}

interface DokterRef {
  id: number;
  kode_dokter: string;
  nama_dokter: string;
  spesialisasi: string;
  poli_id: number;
}

interface AntreanTicket {
  nomor_lengkap: string;
  kode_awalan: string;
  nomor_urut: number;
  nomor_registrasi: string;
  nama_pasien: string;
  nomor_rm: string;
  nama_poli: string;
  nama_dokter: string;
  penjamin: string;
  waktu_admisi: string;
}

export default function PendaftaranPage() {
  const [, startTransition] = useTransition();

  // Search State
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Pasien[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Form State
  const [nik, setNik] = useState("");
  const [noBpjs, setNoBpjs] = useState("");
  const [namaPasien, setNamaPasien] = useState("");
  const [jenisKelamin, setJenisKelamin] = useState<"L" | "P">("P");
  const [tanggalLahir, setTanggalLahir] = useState("");
  const [golDarah, setGolDarah] = useState("TIDAK_TAHU");
  const [noTelepon, setNoTelepon] = useState("");
  const [alamat, setAlamat] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // References State
  const [poliList, setPoliList] = useState<PoliRef[]>([]);
  const [dokterList, setDokterList] = useState<DokterRef[]>([]);

  // Admission Modal State
  const [selectedPasien, setSelectedPasien] = useState<Pasien | null>(null);
  const [selectedPoliId, setSelectedPoliId] = useState<number | "">("");
  const [selectedDokterId, setSelectedDokterId] = useState<number | "">("");
  const [penjamin, setPenjamin] = useState<"UMUM" | "BPJS">("UMUM");
  const [nomorSep, setNomorSep] = useState("");
  const [isAdmitting, setIsAdmitting] = useState(false);
  const [admisiError, setAdmisiError] = useState<string | null>(null);

  // Ticket Modal State
  const [ticketData, setTicketData] = useState<AntreanTicket | null>(null);

  // Fetch Master Data
  useEffect(() => {
    const fetchReferences = async () => {
      try {
        const res = await api.get("/pasien/referensi");
        setPoliList(res.data.poli || []);
        setDokterList(res.data.dokter || []);
      } catch {
        // Fallback default master poli if network latency
      }
    };
    fetchReferences();
  }, []);

  // Debounced Search Effect
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setHasSearched(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const isNumeric = /^\d+$/.test(searchQuery.trim());
        const param = isNumeric ? `nik=${searchQuery.trim()}` : `nama=${encodeURIComponent(searchQuery.trim())}`;
        const res = await api.get(`/pasien/search?${param}`);
        startTransition(() => {
          setSearchResults(res.data.data || []);
          setHasSearched(true);
        });
      } catch {
        setSearchResults([]);
        setHasSearched(true);
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Handle Registration Submit
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    // Validation
    if (!/^\d{16}$/.test(nik.trim())) {
      setFormError("NIK wajib terdiri dari 16 digit angka sesuai KTP.");
      return;
    }

    if (noBpjs.trim() && !/^\d{13}$/.test(noBpjs.trim())) {
      setFormError("Nomor Kartu BPJS harus terdiri dari 13 digit angka.");
      return;
    }

    if (!namaPasien.trim() || !tanggalLahir || !noTelepon.trim() || !alamat.trim()) {
      setFormError("Harap lengkapi seluruh field formulir pendaftaran wajib.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        nik: nik.trim(),
        no_bpjs: noBpjs.trim() || undefined,
        nama_pasien: namaPasien.trim(),
        jenis_kelamin: jenisKelamin,
        tanggal_lahir: tanggalLahir,
        golongan_darah: golDarah || "TIDAK_TAHU",
        no_telepon: noTelepon.trim() || undefined,
        alamat_domisili: alamat.trim(),
      };

      const res = await api.post("/pasien/register", payload);
      const newPatient: Pasien = res.data;

      setFormSuccess(
        `Pasien berhasil didaftarkan dengan No. RM: ${newPatient.nomor_rm}. Membuka formulir admisi poliklinik...`
      );

      // Reset form
      setNik("");
      setNoBpjs("");
      setNamaPasien("");
      setTanggalLahir("");
      setGolDarah("TIDAK_TAHU");
      setNoTelepon("");
      setAlamat("");

      // Open Admission Modal immediately
      setTimeout(() => {
        openAdmissionModal(newPatient);
      }, 700);
    } catch (err: unknown) {
      setFormError(extractErrorMessage(err, "Gagal mendaftarkan pasien."));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Admission Modal
  const openAdmissionModal = (pasien: Pasien) => {
    setSelectedPasien(pasien);
    setSelectedPoliId("");
    setSelectedDokterId("");
    setPenjamin(pasien.no_bpjs ? "BPJS" : "UMUM");
    setNomorSep("");
    setAdmisiError(null);
  };

  // Filtered Doctors based on selected Poli
  const availableDoctors = dokterList.filter(
    (d) => selectedPoliId === "" || d.poli_id === Number(selectedPoliId)
  );

  // Handle Admission Submit
  const handleAdmissionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPasien || !selectedPoliId || !selectedDokterId) {
      setAdmisiError("Pilih poliklinik tujuan dan dokter pemeriksa.");
      return;
    }

    if (penjamin === "BPJS" && !nomorSep.trim()) {
      setAdmisiError("Nomor SEP wajib diisi untuk penjamin BPJS Kesehatan.");
      return;
    }

    setIsAdmitting(true);
    setAdmisiError(null);

    try {
      const payload = {
        poli_id: Number(selectedPoliId),
        dokter_id: Number(selectedDokterId),
        penjamin,
        nomor_sep: penjamin === "BPJS" ? nomorSep.trim() : null,
      };

      const res = await api.post(`/pasien/${selectedPasien.id}/admisi`, payload);
      const data = res.data;

      const selectedPoli = poliList.find((p) => p.id === Number(selectedPoliId));
      const selectedDokter = dokterList.find((d) => d.id === Number(selectedDokterId));

      // Build Ticket Data
      setTicketData({
        nomor_lengkap: data.antrean?.nomor_lengkap || "A-000",
        kode_awalan: data.antrean?.kode_awalan || "A",
        nomor_urut: data.antrean?.nomor_urut || 1,
        nomor_registrasi: data.nomor_registrasi,
        nama_pasien: selectedPasien.nama_pasien,
        nomor_rm: selectedPasien.nomor_rm,
        nama_poli: selectedPoli?.nama_poli || "Poliklinik",
        nama_dokter: selectedDokter?.nama_dokter || "Dokter Pemeriksa",
        penjamin,
        waktu_admisi: new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      });

      // Close admission dialog
      setSelectedPasien(null);
    } catch (err: unknown) {
      setAdmisiError(extractErrorMessage(err, "Gagal memproses admisi."));
    } finally {
      setIsAdmitting(false);
    }
  };

  const handlePrintTicket = () => {
    window.print();
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      <div className="space-y-8 print:hidden">
        {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Pendaftaran Pasien &amp; Admisi Poliklinik
          </h1>
        </div>
      </div>

      {/* SECTION 1: Pencarian Pasien Instan */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Search className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              Pencarian Cepat Pasien Terdaftar
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Ketik 16 digit NIK atau Nama Pasien untuk memeriksa data rekam medis
            </p>
          </div>
          {isSearching && (
            <div className="flex items-center gap-1.5 text-xs text-teal-600 dark:text-teal-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Mencari...</span>
            </div>
          )}
        </div>

        {/* Search Input Bar */}
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Ketik NIK 16 digit (contoh: 3673...) atau Nama Pasien (contoh: Siti Aminah)..."
            className="w-full pl-10 pr-10 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Search Results Table */}
        {hasSearched && (
          <div className="mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
            {searchResults.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/40 text-zinc-500 dark:text-zinc-400">
                      <th className="py-2.5 px-3 font-medium">No. Rekam Medis</th>
                      <th className="py-2.5 px-3 font-medium">Nama Pasien</th>
                      <th className="py-2.5 px-3 font-medium">NIK</th>
                      <th className="py-2.5 px-3 font-medium">Tgl Lahir / Usia</th>
                      <th className="py-2.5 px-3 font-medium">Jenis Kelamin</th>
                      <th className="py-2.5 px-3 font-medium">IHS SATUSEHAT</th>
                      <th className="py-2.5 px-3 font-medium text-right">Aksi Admisi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                    {searchResults.map((pasien) => (
                      <tr
                        key={pasien.id}
                        className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40 transition-colors"
                      >
                        <td className="py-3 px-3 font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                          {pasien.nomor_rm}
                        </td>
                        <td className="py-3 px-3 font-medium text-zinc-900 dark:text-zinc-100">
                          {pasien.nama_pasien}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                          {pasien.nik}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                          {pasien.tanggal_lahir}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                              pasien.jenis_kelamin === "P"
                                ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                                : "bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800"
                            }`}
                          >
                            {pasien.jenis_kelamin === "P" ? "Perempuan" : "Laki-laki"}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          {pasien.ihs_number ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                              <CheckCircle2 className="w-3 h-3" />
                              {pasien.ihs_number}
                            </span>
                          ) : (
                            <span className="text-[10px] text-zinc-400 font-mono">
                              Belum Sinkron
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => openAdmissionModal(pasien)}
                            className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium text-xs shadow-xs transition-colors cursor-pointer"
                          >
                            Buka Admisi
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-zinc-500 dark:text-zinc-400 space-y-1">
                <p className="font-medium text-zinc-700 dark:text-zinc-300">
                  Data pasien tidak ditemukan dengan kata kunci &quot;{searchQuery}&quot;
                </p>
                <p>
                  Silakan periksa kembali nomor NIK atau lakukan pendaftaran pasien baru pada formulir di bawah.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECTION 2: Form Registrasi Pasien Baru */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="border-b border-zinc-100 dark:border-zinc-800 pb-3">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            Formulir Registrasi Pasien Baru
          </h2>
        </div>

        {/* Feedback Messages */}
        {formError && (
          <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
            <div className="flex-1">{formError}</div>
          </div>
        )}

        {formSuccess && (
          <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="flex-1">{formSuccess}</div>
          </div>
        )}

        <form onSubmit={handleRegister} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* NIK */}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                NIK KTP (16 Digit) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                  <IdCard className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  maxLength={16}
                  required
                  value={nik}
                  onChange={(e) => setNik(e.target.value.replace(/\D/g, ""))}
                  placeholder="3673xxxxxxxxxxxx"
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                />
              </div>
            </div>

            {/* No. BPJS */}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                No. Kartu BPJS (13 Digit Opsional)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                  <CreditCard className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  maxLength={13}
                  value={noBpjs}
                  onChange={(e) => setNoBpjs(e.target.value.replace(/\D/g, ""))}
                  placeholder="0001xxxxxxxx"
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                />
              </div>
            </div>

            {/* Nama Pasien */}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Nama Lengkap Pasien <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  required
                  value={namaPasien}
                  onChange={(e) => setNamaPasien(e.target.value)}
                  placeholder="Nama sesuai identitas resmi"
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                />
              </div>
            </div>

            {/* Jenis Kelamin */}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Jenis Kelamin <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <select
                  value={jenisKelamin}
                  onChange={(e) => setJenisKelamin(e.target.value as "L" | "P")}
                  className="w-full appearance-none pl-3 pr-9 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 cursor-pointer"
                >
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </select>
                <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-zinc-400">
                  <ChevronDown className="w-3.5 h-3.5" />
                </div>
              </div>
            </div>

            {/* Tanggal Lahir */}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Tanggal Lahir <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                  <Calendar className="w-4 h-4" />
                </div>
                <input
                  type="date"
                  required
                  value={tanggalLahir}
                  onChange={(e) => setTanggalLahir(e.target.value)}
                  onClick={(e) => {
                    try {
                      (e.target as HTMLInputElement).showPicker?.();
                    } catch {
                      // Fallback for older browsers
                    }
                  }}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 cursor-pointer"
                />
              </div>
            </div>

            {/* Golongan Darah */}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Golongan Darah
              </label>
              <div className="relative">
                <select
                  value={golDarah}
                  onChange={(e) => setGolDarah(e.target.value)}
                  className="w-full appearance-none pl-3 pr-9 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 cursor-pointer"
                >
                  <option value="TIDAK_TAHU">Tidak Diketahui (-)</option>
                  <option value="A">A</option>
                  <option value="B">B</option>
                  <option value="AB">AB</option>
                  <option value="O">O</option>
                </select>
                <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-zinc-400">
                  <ChevronDown className="w-3.5 h-3.5" />
                </div>
              </div>
            </div>

            {/* No. Telepon */}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Nomor Telepon / WhatsApp <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                  <Phone className="w-4 h-4" />
                </div>
                <input
                  type="tel"
                  required
                  value={noTelepon}
                  onChange={(e) => setNoTelepon(e.target.value)}
                  placeholder="08123456789"
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                />
              </div>
            </div>

            {/* Alamat Domisili */}
            <div className="sm:col-span-2 space-y-1">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Alamat Domisili Lengkap <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={alamat}
                onChange={(e) => setAlamat(e.target.value)}
                placeholder="Jl. Raya Serang Km 4, RT/RW 01/02, Kec. Cipocok Jaya, Kota Serang"
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium text-xs shadow-xs transition-colors duration-150 flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Mendaftarkan ke Database & SATUSEHAT...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Daftarkan Pasien & Buka Admisi</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* MODAL ADMISI POLIKLINIK */}
      {selectedPasien && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <div className="space-y-0.5">
                <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Admisi Kunjungan & Tiket Poli
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Alokasi poliklinik dan nomor antrean hari ini
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPasien(null)}
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Patient Header Tag */}
            <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div>
                <div className="font-semibold text-xs text-zinc-900 dark:text-zinc-100">
                  {selectedPasien.nama_pasien}
                </div>
                <div className="text-[11px] text-zinc-500 font-mono">
                  NIK: {selectedPasien.nik}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-zinc-500">No. Rekam Medis</div>
                <div className="font-mono font-bold text-xs text-teal-700 dark:text-teal-400 tabular-nums">
                  {selectedPasien.nomor_rm}
                </div>
              </div>
            </div>

            {/* Error Message */}
            {admisiError && (
              <div className="p-2.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{admisiError}</span>
              </div>
            )}

            {/* Admission Form */}
            <form onSubmit={handleAdmissionSubmit} className="space-y-4">
              {/* Select Poliklinik */}
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Poliklinik Tujuan <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <select
                    required
                    value={selectedPoliId}
                    onChange={(e) => {
                      const val = e.target.value ? Number(e.target.value) : "";
                      setSelectedPoliId(val);
                      setSelectedDokterId("");
                    }}
                    className="w-full appearance-none pl-3 pr-9 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 cursor-pointer"
                  >
                    <option value="">-- Pilih Poliklinik --</option>
                    {poliList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nama_poli} (Lantai {p.lokasi_lantai})
                      </option>
                    ))}
                  </select>
                  <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-zinc-400">
                    <ChevronDown className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>

              {/* Select Dokter */}
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Dokter Pemeriksa <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <select
                    required
                    disabled={selectedPoliId === ""}
                    value={selectedDokterId}
                    onChange={(e) => setSelectedDokterId(e.target.value ? Number(e.target.value) : "")}
                    className="w-full appearance-none pl-3 pr-9 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 disabled:opacity-50 cursor-pointer"
                  >
                    <option value="">-- Pilih Dokter Bertugas --</option>
                    {availableDoctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nama_dokter} ({d.spesialisasi})
                      </option>
                    ))}
                  </select>
                  <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-zinc-400">
                    <ChevronDown className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>

              {/* Penjamin */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Penjamin Biaya <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={penjamin}
                      onChange={(e) => setPenjamin(e.target.value as "UMUM" | "BPJS")}
                      className="w-full appearance-none pl-3 pr-9 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 cursor-pointer"
                    >
                      <option value="UMUM">UMUM / Mandiri</option>
                      <option value="BPJS">BPJS Kesehatan</option>
                    </select>
                    <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-zinc-400">
                      <ChevronDown className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </div>

                {penjamin === "BPJS" && (
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Nomor SEP BPJS <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={nomorSep}
                      onChange={(e) => setNomorSep(e.target.value)}
                      placeholder="SEP-2026-..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedPasien(null)}
                  className="px-3.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isAdmitting}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isAdmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Memproses Tiket...</span>
                    </>
                  ) : (
                    <span>Terbitkan Tiket Antrean</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>

      {/* STRUK TIKET ANTREAN DIGITAL DIALOG */}
      {ticketData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in print:static print:bg-transparent print:p-0 print:m-0 print:block">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl space-y-4 print:border-none print:shadow-none print:p-0 print:max-w-none print:w-[72mm] print:mx-auto">
            {/* Printable Ticket Area */}
            <div id="print-area" className="p-4 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/60 text-center space-y-3 print:border-solid print:border-black print:bg-white print:text-black print:p-3 print:rounded-none">
              <div className="border-b border-zinc-200 dark:border-zinc-800 pb-2 print:border-b-2 print:border-black">
                <div className="font-bold text-xs text-zinc-800 dark:text-zinc-200 tracking-wider print:text-black print:text-sm">
                  RSU IBUNDA SERANG
                </div>
                <div className="text-[10px] text-zinc-500 print:text-black font-mono">
                  Tiket Antrean Poliklinik
                </div>
              </div>

              <div className="space-y-0.5">
                <div className="text-[11px] text-zinc-500 font-medium print:text-black">Nomor Antrean Anda:</div>
                <div className="text-4xl font-extrabold font-mono text-teal-600 dark:text-teal-400 tracking-tight tabular-nums print:text-black print:text-5xl">
                  {ticketData.nomor_lengkap}
                </div>
              </div>

              <div className="text-left text-xs space-y-1 pt-2 border-t border-zinc-200 dark:border-zinc-800 print:border-t-2 print:border-black print:text-black">
                <div className="flex justify-between">
                  <span className="text-zinc-500 print:text-black">No. Reg:</span>
                  <span className="font-mono font-medium">{ticketData.nomor_registrasi}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500 print:text-black">Pasien:</span>
                  <span className="font-medium truncate max-w-[170px]">{ticketData.nama_pasien}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500 print:text-black">No. RM:</span>
                  <span className="font-mono font-medium">{ticketData.nomor_rm}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500 print:text-black">Tujuan:</span>
                  <span className="font-medium truncate max-w-[170px]">{ticketData.nama_poli}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500 print:text-black">Dokter:</span>
                  <span className="font-medium truncate max-w-[170px]">{ticketData.nama_dokter}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500 print:text-black">Waktu:</span>
                  <span className="font-mono">{ticketData.waktu_admisi} WIB</span>
                </div>
              </div>

              <div className="text-[10px] text-zinc-400 italic pt-2 border-t border-zinc-200 dark:border-zinc-800 print:border-t print:border-black print:text-black">
                Silakan menunggu panggilan pada layar Smart TV ruang tunggu.
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between gap-2 pt-1 print:hidden">
              <button
                type="button"
                onClick={() => setTicketData(null)}
                className="flex-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                Selesai / Tutup
              </button>
              <button
                type="button"
                onClick={handlePrintTicket}
                className="flex-1 px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium text-xs shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Tiket</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
