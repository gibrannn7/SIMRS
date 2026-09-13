"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  FileCheck,
  FileSpreadsheet,
  Loader2,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { extractErrorMessage } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";

interface BillingItem {
  kategori: string;
  deskripsi: string;
  jumlah: number;
  tarif_satuan: number;
  total_biaya: number;
}

interface BillingData {
  kunjungan_id: number;
  nomor_registrasi: string;
  pasien_id: number;
  nama_pasien: string;
  nomor_rm: string;
  nama_poli: string;
  nama_dokter: string;
  penjamin: "UMUM" | "BPJS" | "ASURANSI_SWASTA";
  nomor_sep?: string | null;
  status_kunjungan: string;
  created_at: string;
  items: BillingItem[];
  total_tagihan: number;
  ditanggung_bpjs: number;
  sisa_harus_dibayar: number;
}

interface PembayaranSuccessData {
  kunjungan_id: number;
  nomor_registrasi: string;
  status_kunjungan: string;
  nomor_kwitansi: string;
  waktu_bayar: string;
  metode_pembayaran: string;
  total_tagihan: number;
  total_dibayar: number;
  kembalian: number;
  kasir_nama: string;
  catatan?: string | null;
}

type TabKasirFilter = "SEMUA" | "BPJS" | "UMUM" | "SELESAI";

export default function KasirPage() {
  const { user } = useAuthStore();

  const [kunjungans, setKunjungans] = useState<BillingData[]>([]);
  const [selectedBilling, setSelectedBilling] = useState<BillingData | null>(null);
  const [activeFilter, setActiveFilter] = useState<TabKasirFilter>("SEMUA");
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Form Pembayaran
  const [metodePembayaran, setMetodePembayaran] = useState<"TUNAI" | "DEBIT" | "QRIS" | "KLAIM_BPJS">("TUNAI");
  const [nominalBayar, setNominalBayar] = useState<number | "">("");
  const [catatanBayar, setCatatanBayar] = useState("");

  // Modal Kwitansi Resmi
  const [kwitansiData, setKwitansiData] = useState<PembayaranSuccessData | null>(null);
  const [kwitansiItems, setKwitansiItems] = useState<BillingItem[]>([]);
  const [kwitansiPatient, setKwitansiPatient] = useState<{
    nama: string;
    no_rm: string;
    poli: string;
    dokter: string;
    penjamin: string;
  } | null>(null);
  const [showKwitansiModal, setShowKwitansiModal] = useState(false);

  const fetchKasirQueue = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      let url = "/kasir/antrean";
      if (activeFilter === "SELESAI") {
        url += "?status=SELESAI";
      }

      const res = await api.get<BillingData[]>(url);
      setKunjungans(res.data);
      setLastRefreshed(new Date());

      // Update selected billing if present
      if (selectedBilling) {
        const found = res.data.find((b) => b.kunjungan_id === selectedBilling.kunjungan_id);
        if (found) {
          setSelectedBilling(found);
        }
      } else if (res.data.length > 0) {
        setSelectedBilling(res.data[0]);
      }
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Gagal memuat antrean billing kasir";
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  }, [activeFilter, selectedBilling]);

  useEffect(() => {
    fetchKasirQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFilter]);

  // Auto-refresh interval (10 seconds)
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchKasirQueue();
    }, 10000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchKasirQueue]);

  // Adjust payment defaults when selected billing changes
  useEffect(() => {
    if (selectedBilling) {
      if (selectedBilling.penjamin === "BPJS") {
        setMetodePembayaran("KLAIM_BPJS");
        setNominalBayar(0);
      } else {
        setMetodePembayaran("TUNAI");
        setNominalBayar(selectedBilling.sisa_harus_dibayar);
      }
      setCatatanBayar("");
    }
  }, [selectedBilling]);

  // Submit payment
  const handleProsesPembayaran = async () => {
    if (!selectedBilling) return;

    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      setSuccessMessage(null);

      const payAmount =
        selectedBilling.penjamin === "BPJS" ? 0 : typeof nominalBayar === "number" ? nominalBayar : 0;

      if (selectedBilling.penjamin === "UMUM" && payAmount < selectedBilling.sisa_harus_dibayar) {
        setErrorMessage("Nominal uang yang diserahkan kurang dari total tagihan.");
        setIsSubmitting(false);
        return;
      }

      const res = await api.post<PembayaranSuccessData>(
        `/kasir/${selectedBilling.kunjungan_id}/bayar`,
        {
          metode_pembayaran: metodePembayaran,
          jumlah_bayar: payAmount,
          catatan: catatanBayar || undefined,
        }
      );

      setSuccessMessage(
        `Pembayaran berhasil diproses. Nomor Kwitansi: ${res.data.nomor_kwitansi}. Kunjungan telah selesai.`
      );

      // Save for Receipt Modal
      setKwitansiData(res.data);
      setKwitansiItems(selectedBilling.items);
      setKwitansiPatient({
        nama: selectedBilling.nama_pasien,
        no_rm: selectedBilling.nomor_rm,
        poli: selectedBilling.nama_poli,
        dokter: selectedBilling.nama_dokter,
        penjamin: selectedBilling.penjamin,
      });
      setShowKwitansiModal(true);

      // Refresh queue
      await fetchKasirQueue();
    } catch (err: unknown) {
      setErrorMessage(extractErrorMessage(err, "Gagal memproses pembayaran kasir"));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered billing queue
  const filteredQueue = kunjungans.filter((k) => {
    // Tab filter
    if (activeFilter === "BPJS" && k.penjamin !== "BPJS") return false;
    if (activeFilter === "UMUM" && k.penjamin !== "UMUM") return false;

    // Search filter
    const q = searchQuery.toLowerCase();
    const noReg = k.nomor_registrasi.toLowerCase();
    const nama = k.nama_pasien.toLowerCase();
    const rm = k.nomor_rm.toLowerCase();
    return noReg.includes(q) || nama.includes(q) || rm.includes(q);
  });

  // Calculate metrics
  const countTotalAktif = kunjungans.filter((k) => k.status_kunjungan === "KASIR").length;
  const countBpjs = kunjungans.filter((k) => k.penjamin === "BPJS" && k.status_kunjungan === "KASIR").length;
  const countUmum = kunjungans.filter((k) => k.penjamin === "UMUM" && k.status_kunjungan === "KASIR").length;
  const totalEstimasiAktif = kunjungans
    .filter((k) => k.status_kunjungan === "KASIR")
    .reduce((acc, curr) => acc + curr.total_tagihan, 0);

  // Time & Currency formatters
  const formatTime = (isoString: string) => {
    try {
      return new Date(isoString).toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      return isoString;
    }
  };

  const formatDate = (isoString: string) => {
    try {
      return new Date(isoString).toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    } catch {
      return isoString;
    }
  };

  const formatRupiah = (val: number) => {
    return `Rp ${val.toLocaleString("id-ID")}`;
  };

  const calculatedKembalian =
    selectedBilling && selectedBilling.penjamin === "UMUM" && typeof nominalBayar === "number"
      ? Math.max(0, nominalBayar - selectedBilling.sisa_harus_dibayar)
      : 0;

  return (
    <div className="space-y-6">
      <div className="space-y-6 print:hidden">
        {/* Top Header & Real-time Indicator */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
          <div>
            <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
              Kasir &amp; Billing Rumah Sakit
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              {user && (
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-mono bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/80 text-zinc-700 dark:text-zinc-300">
                  <span className="text-zinc-400 dark:text-zinc-500">Petugas Kasir:</span>
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">{user.nama_lengkap}</span>
                </div>
              )}
            </div>
          </div>

          {/* Real-time controls with proper switch toggle */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                Update: {formatTime(lastRefreshed.toISOString())}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={autoRefresh}
                onClick={() => setAutoRefresh((prev) => !prev)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                  autoRefresh ? "bg-teal-600 dark:bg-teal-500" : "bg-zinc-300 dark:bg-zinc-700"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition duration-200 ease-in-out ${
                    autoRefresh ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
              <span className="font-mono text-xs text-zinc-400">
                Auto Refresh: {autoRefresh ? "ON" : "OFF"}
              </span>
            </div>

            <button
              onClick={() => fetchKasirQueue()}
              disabled={isLoading}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        {/* Metrics Row - Neutral Monochrome */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Antrean Kasir Aktif
              </span>
              <Clock className="w-4 h-4 text-zinc-400" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
              {countTotalAktif}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">Pasien menunggu pelunasan</p>
          </div>

          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Pasien BPJS Kesehatan
              </span>
              <ShieldCheck className="w-4 h-4 text-zinc-400" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
              {countBpjs}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">Klaim non-tunai INA-CBG</p>
          </div>

          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Pasien Umum / Mandiri
              </span>
              <Banknote className="w-4 h-4 text-zinc-400" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
              {countUmum}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">Pembayaran tunai / nontunai</p>
          </div>

          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Total Nilai Pelayanan
              </span>
              <FileSpreadsheet className="w-4 h-4 text-zinc-400" />
            </div>
            <div className="mt-2 text-xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
              {formatRupiah(totalEstimasiAktif)}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">Akumulasi tagihan dalam antrean</p>
          </div>
        </div>

      {/* Notifications */}
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="hover:opacity-75">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button onClick={() => setSuccessMessage(null)} className="hover:opacity-75">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Grid: Left Patient Queue (5 cols) vs Right Billing & Settlement (7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Patient Queue */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xs">
            {/* Filter Tabs */}
            <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/40">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: "SEMUA", label: "Semua Kasir" },
                    { key: "BPJS", label: "BPJS" },
                    { key: "UMUM", label: "Umum" },
                    { key: "SELESAI", label: "Riwayat Lunas" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setActiveFilter(tab.key)}
                    className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-all cursor-pointer ${
                      activeFilter === tab.key
                        ? "bg-teal-600 text-white shadow-xs"
                        : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Search Bar */}
              <div className="mt-3 relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari No. Registrasi, Nama, No. RM..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>
            </div>

            {/* List Items */}
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-[620px] overflow-y-auto">
              {isLoading && kunjungans.length === 0 ? (
                <div className="p-8 text-center text-zinc-400">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-teal-500" />
                  <p className="text-xs">Memuat antrean kasir...</p>
                </div>
              ) : filteredQueue.length === 0 ? (
                <div className="p-8 text-center text-zinc-400">
                  <Receipt className="w-8 h-8 mx-auto mb-2 stroke-[1.5] text-zinc-300 dark:text-zinc-600" />
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Tidak ada antrean pada kategori ini
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Pasien yang selesai di Farmasi akan otomatis masuk ke Kasir
                  </p>
                </div>
              ) : (
                filteredQueue.map((k) => {
                  const isSelected = selectedBilling?.kunjungan_id === k.kunjungan_id;
                  const isBpjs = k.penjamin === "BPJS";
                  const isSelesai = k.status_kunjungan === "SELESAI";

                  return (
                    <div
                      key={k.kunjungan_id}
                      onClick={() => setSelectedBilling(k)}
                      className={`p-3.5 cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-teal-50/80 dark:bg-teal-950/40 ring-1 ring-inset ring-teal-500/30"
                          : "hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              {k.nomor_registrasi}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                isBpjs
                                  ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                                  : "bg-sky-500/10 text-sky-400 border border-sky-500/20"
                              }`}
                            >
                              {k.penjamin}
                            </span>
                            {isSelesai && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-zinc-500/10 text-zinc-400 border border-zinc-500/20">
                                Lunas
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mt-1">
                            {k.nama_pasien}
                          </h3>
                          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            <span className="font-mono font-medium">RM: {k.nomor_rm}</span>
                            <span>•</span>
                            <span className="truncate max-w-[150px]">{k.nama_poli}</span>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-xs font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 block">
                            {isBpjs ? "Rp 0 (Klaim)" : formatRupiah(k.sisa_harus_dibayar)}
                          </span>
                          <span className="text-[11px] font-mono text-zinc-400 block mt-0.5">
                            {formatTime(k.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Billing Detail & Payment Settlement */}
        <div className="lg:col-span-7 space-y-4">
          {selectedBilling ? (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-xs space-y-6">
              {/* Header Info */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                      {selectedBilling.nomor_registrasi}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        selectedBilling.penjamin === "BPJS"
                          ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                          : "bg-sky-500/10 text-sky-400 border border-sky-500/20"
                      }`}
                    >
                      PENJAMIN: {selectedBilling.penjamin}
                    </span>
                    {selectedBilling.status_kunjungan === "SELESAI" && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-zinc-500/10 text-zinc-400 border border-zinc-500/20">
                        Status: Selesai / Lunas
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mt-1.5">
                    {selectedBilling.nama_pasien}
                  </h2>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    <span>
                      No. RM: <strong className="font-mono text-zinc-700 dark:text-zinc-300">{selectedBilling.nomor_rm}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Layanan: <strong className="text-zinc-700 dark:text-zinc-300">{selectedBilling.nama_poli}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Dokter: <strong className="text-zinc-700 dark:text-zinc-300">{selectedBilling.nama_dokter}</strong>
                    </span>
                  </div>
                </div>

                {selectedBilling.status_kunjungan === "SELESAI" && (
                  <button
                    onClick={() => {
                      setKwitansiData({
                        kunjungan_id: selectedBilling.kunjungan_id,
                        nomor_registrasi: selectedBilling.nomor_registrasi,
                        status_kunjungan: "SELESAI",
                        nomor_kwitansi: `KWT-${new Date(selectedBilling.created_at).toISOString().slice(0, 10).replace(/-/g, "")}-${selectedBilling.kunjungan_id.toString().padStart(4, "0")}`,
                        waktu_bayar: selectedBilling.created_at,
                        metode_pembayaran: selectedBilling.penjamin === "BPJS" ? "KLAIM_BPJS" : "LUNAS",
                        total_tagihan: selectedBilling.total_tagihan,
                        total_dibayar: selectedBilling.penjamin === "BPJS" ? 0 : selectedBilling.total_tagihan,
                        kembalian: 0,
                        kasir_nama: user?.nama_lengkap || "Petugas Kasir",
                      });
                      setKwitansiItems(selectedBilling.items);
                      setKwitansiPatient({
                        nama: selectedBilling.nama_pasien,
                        no_rm: selectedBilling.nomor_rm,
                        poli: selectedBilling.nama_poli,
                        dokter: selectedBilling.nama_dokter,
                        penjamin: selectedBilling.penjamin,
                      });
                      setShowKwitansiModal(true);
                    }}
                    className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium transition-colors cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak Kwitansi</span>
                  </button>
                )}
              </div>

              {/* BPJS Guarantee Alert or General Notice */}
              {selectedBilling.penjamin === "BPJS" ? (
                <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <h4 className="font-bold text-emerald-600 dark:text-emerald-400">
                      Ditanggung Penuh BPJS Kesehatan (Klaim INA-CBG / Non-Tunai)
                    </h4>
                    <p className="text-zinc-600 dark:text-zinc-400">
                      Pasien tidak dikenakan biaya tambahan. Seluruh tindakan medis, administrasi, dan obat-obatan ditagihkan melalui portal klaim BPJS Kesehatan.
                    </p>
                    {selectedBilling.nomor_sep && (
                      <p className="text-zinc-700 dark:text-zinc-300 font-mono pt-1">
                        Nomor SEP: <strong>{selectedBilling.nomor_sep}</strong>
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-sky-500/10 border border-sky-500/20 rounded-xl p-4 flex items-start gap-3">
                  <Banknote className="w-5 h-5 text-sky-500 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <h4 className="font-bold text-sky-600 dark:text-sky-400">
                      Pasien Reguler / Biaya Mandiri (Umum)
                    </h4>
                    <p className="text-zinc-600 dark:text-zinc-400">
                      Harap verifikasi rincian tagihan di bawah sebelum menerima pembayaran dari pasien atau penanggung jawab.
                    </p>
                  </div>
                </div>
              )}

              {/* Itemized Billing Table */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">
                    Rincian Item Tagihan Pelayanan ({selectedBilling.items.length} Item)
                  </h3>
                  <span className="text-[11px] text-zinc-400">
                    Tanggal: {formatDate(selectedBilling.created_at)}
                  </span>
                </div>

                <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 font-semibold">
                      <tr>
                        <th className="py-2.5 px-3 w-8">#</th>
                        <th className="py-2.5 px-3">Kategori</th>
                        <th className="py-2.5 px-3">Uraian Tindakan / Obat</th>
                        <th className="py-2.5 px-3 text-center">Vol</th>
                        <th className="py-2.5 px-3 text-right">Tarif Satuan</th>
                        <th className="py-2.5 px-3 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-zinc-800 dark:text-zinc-200">
                      {selectedBilling.items.map((item, idx) => (
                        <tr key={idx} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-800/30">
                          <td className="py-3 px-3 font-mono text-zinc-400">{idx + 1}</td>
                          <td className="py-3 px-3">
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                              {item.kategori}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-medium text-zinc-900 dark:text-zinc-100">
                            {item.deskripsi}
                          </td>
                          <td className="py-3 px-3 text-center font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                            {item.jumlah}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                            {formatRupiah(item.tarif_satuan)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                            {formatRupiah(item.total_biaya)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-zinc-50 dark:bg-zinc-950/60 border-t border-zinc-200 dark:border-zinc-800 font-mono text-xs">
                      <tr>
                        <td colSpan={5} className="py-2 px-3 text-right text-zinc-500">
                          Total Tagihan Bruto:
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-zinc-900 dark:text-zinc-100">
                          {formatRupiah(selectedBilling.total_tagihan)}
                        </td>
                      </tr>
                      {selectedBilling.penjamin === "BPJS" && (
                        <tr>
                          <td colSpan={5} className="py-2 px-3 text-right text-emerald-600 dark:text-emerald-400">
                            Ditanggung Klaim BPJS Kesehatan:
                          </td>
                          <td className="py-2 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400">
                            - {formatRupiah(selectedBilling.ditanggung_bpjs)}
                          </td>
                        </tr>
                      )}
                      <tr className="border-t border-zinc-200 dark:border-zinc-800 font-sans">
                        <td colSpan={5} className="py-3 px-3 text-right font-bold text-sm text-zinc-900 dark:text-zinc-100">
                          Sisa Wajib Dibayar di Kasir:
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-base text-teal-600 dark:text-teal-400">
                          {formatRupiah(selectedBilling.sisa_harus_dibayar)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Settlement Section (Only if status is KASIR) */}
              {selectedBilling.status_kunjungan === "KASIR" && (
                <div className="bg-zinc-50 dark:bg-zinc-950/60 p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-4">
                  <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">
                    Formulir Pelunasan Kasir
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Metode Pembayaran */}
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Metode Pembayaran
                      </label>
                      {selectedBilling.penjamin === "BPJS" ? (
                        <div className="flex items-center gap-2 p-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                          <ShieldCheck className="w-4 h-4" />
                          <span>Klaim Otomatis BPJS Kesehatan</span>
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-2">
                          {(
                            [
                              { key: "TUNAI", label: "Tunai", icon: Banknote },
                              { key: "DEBIT", label: "Debit/Kartu", icon: CreditCard },
                              { key: "QRIS", label: "QRIS", icon: QrCode },
                            ] as const
                          ).map((m) => {
                            const IconComponent = m.icon;
                            return (
                              <button
                                key={m.key}
                                type="button"
                                onClick={() => setMetodePembayaran(m.key)}
                                className={`flex flex-col items-center justify-center p-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                                  metodePembayaran === m.key
                                    ? "bg-teal-600 text-white border-teal-600 shadow-xs"
                                    : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                }`}
                              >
                                <IconComponent className="w-4 h-4 mb-1" />
                                <span>{m.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Input Jumlah Bayar */}
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                        {selectedBilling.penjamin === "BPJS" ? "Nominal Klaim" : "Uang Diterima (Rp)"}
                      </label>
                      <input
                        type="number"
                        disabled={selectedBilling.penjamin === "BPJS"}
                        value={nominalBayar}
                        onChange={(e) =>
                          setNominalBayar(e.target.value === "" ? "" : Number(e.target.value))
                        }
                        placeholder="0"
                        className="w-full px-3 py-2 text-sm font-mono font-bold rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-teal-500 disabled:opacity-50"
                      />

                      {selectedBilling.penjamin === "UMUM" && (
                        <div className="flex justify-between items-center text-xs mt-1.5 text-zinc-500">
                          <span>Kembalian:</span>
                          <span className="font-mono font-bold text-zinc-800 dark:text-zinc-200">
                            {formatRupiah(calculatedKembalian)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Catatan Kasir */}
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Catatan Pembayaran (Opsional)
                    </label>
                    <input
                      type="text"
                      value={catatanBayar}
                      onChange={(e) => setCatatanBayar(e.target.value)}
                      placeholder="Contoh: Pembayaran tunai uang pas / via transfer bank..."
                      className="w-full px-3 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                  </div>

                  {/* Action Button */}
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleProsesPembayaran}
                      className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {isSubmitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>Selesaikan Pembayaran &amp; Pulangkan Pasien</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-12 text-center text-zinc-400 shadow-xs">
              <Receipt className="w-12 h-12 mx-auto mb-3 stroke-[1.5] text-zinc-300 dark:text-zinc-600" />
              <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                Belum Ada Pasien Dipilih
              </h3>
              <p className="text-xs text-zinc-400 mt-1">
                Pilih salah satu nomor registrasi pasien di panel sebelah kiri untuk memeriksa rincian billing dan memproses pelunasan.
              </p>
            </div>
          )}
        </div>
      </div>
      </div>

      {/* Modal Kwitansi Resmi RSU Ibunda */}
      {showKwitansiModal && kwitansiData && kwitansiPatient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm print:static print:bg-transparent print:p-0 print:m-0 print:block">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto print:border-none print:shadow-none print:p-0 print:max-w-none print:w-full print:mx-auto print:max-h-none print:overflow-visible">
            <div className="flex items-start justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4 print:hidden">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-teal-600 flex items-center justify-center text-white shadow-xs">
                  <FileCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                    Kwitansi &amp; Resume Billing Digital
                  </h3>
                  <p className="text-xs text-zinc-500">
                    RSU Ibunda Serang • Bukti Pelunasan Pelayanan Medis Sah
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowKwitansiModal(false)}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Printable Kwitansi Sheet */}
            <div className="border border-zinc-300 dark:border-zinc-700 p-6 rounded-xl bg-zinc-50 dark:bg-zinc-950 font-sans text-xs space-y-4 print:border-none print:p-2 print:bg-white print:text-black print:rounded-none">
              {/* Header Letterhead */}
              <div className="text-center border-b border-zinc-300 dark:border-zinc-700 pb-3 print:border-b-2 print:border-black">
                <h4 className="font-bold text-sm tracking-wider uppercase text-zinc-900 dark:text-zinc-100 print:text-black print:text-base">
                  RUMAH SAKIT UMUM IBUNDA SERANG
                </h4>
                <p className="text-[10px] text-zinc-500 print:text-black">
                  Jl. Ki Ajibul No. 1, Cipocok Jaya, Kota Serang, Banten • Telp: (0254) 200112 • Email: info@rsuibunda.co.id
                </p>
                <span className="inline-block mt-1 font-bold text-xs bg-zinc-200 dark:bg-zinc-800 px-3 py-0.5 rounded uppercase tracking-wider print:bg-transparent print:border print:border-black print:text-black">
                  BUKTI PEMBAYARAN KASIR
                </span>
              </div>

              {/* Kwitansi Metadata Grid */}
              <div className="grid grid-cols-2 gap-2 text-zinc-700 dark:text-zinc-300 print:text-black">
                <div>
                  <p>No. Kwitansi: <strong className="font-mono">{kwitansiData.nomor_kwitansi}</strong></p>
                  <p>No. Registrasi: <strong className="font-mono">{kwitansiData.nomor_registrasi}</strong></p>
                  <p>Tanggal: <span className="font-mono">{formatDate(kwitansiData.waktu_bayar)} {formatTime(kwitansiData.waktu_bayar)}</span></p>
                </div>
                <div>
                  <p>Nama Pasien: <strong>{kwitansiPatient.nama}</strong></p>
                  <p>No. Rekam Medis: <strong className="font-mono">{kwitansiPatient.no_rm}</strong></p>
                  <p>Poli / Dokter: <span>{kwitansiPatient.poli} ({kwitansiPatient.dokter})</span></p>
                  <p>Penjamin: <strong>{kwitansiPatient.penjamin}</strong></p>
                </div>
              </div>

              {/* Items Breakdown Table */}
              <div className="border border-zinc-300 dark:border-zinc-700 rounded-lg overflow-hidden print:border print:border-black print:rounded-none">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-semibold print:bg-zinc-100 print:text-black print:border-b print:border-black">
                    <tr>
                      <th className="py-1.5 px-2.5">No</th>
                      <th className="py-1.5 px-2.5">Uraian Pelayanan</th>
                      <th className="py-1.5 px-2.5 text-center">Vol</th>
                      <th className="py-1.5 px-2.5 text-right">Tarif</th>
                      <th className="py-1.5 px-2.5 text-right">Jumlah</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 print:divide-zinc-300">
                    {kwitansiItems.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 px-2.5 font-mono print:text-black">{idx + 1}</td>
                        <td className="py-1.5 px-2.5 print:text-black">{item.deskripsi}</td>
                        <td className="py-1.5 px-2.5 text-center font-mono print:text-black">{item.jumlah}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono print:text-black">{formatRupiah(item.tarif_satuan)}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono font-semibold print:text-black">{formatRupiah(item.total_biaya)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-zinc-300 dark:border-zinc-700 font-mono print:border-t-2 print:border-black print:text-black">
                    <tr>
                      <td colSpan={4} className="py-1.5 px-2.5 text-right font-bold print:text-black">Total Tagihan:</td>
                      <td className="py-1.5 px-2.5 text-right font-bold print:text-black">{formatRupiah(kwitansiData.total_tagihan)}</td>
                    </tr>
                    {kwitansiPatient.penjamin === "BPJS" ? (
                      <tr>
                        <td colSpan={4} className="py-1.5 px-2.5 text-right text-emerald-600 print:text-black font-bold">Klaim BPJS:</td>
                        <td className="py-1.5 px-2.5 text-right text-emerald-600 print:text-black font-bold">NON-TUNAI</td>
                      </tr>
                    ) : (
                      <>
                        <tr>
                          <td colSpan={4} className="py-1.5 px-2.5 text-right print:text-black">Uang Diterima:</td>
                          <td className="py-1.5 px-2.5 text-right font-semibold print:text-black">{formatRupiah(kwitansiData.total_dibayar)}</td>
                        </tr>
                        <tr>
                          <td colSpan={4} className="py-1.5 px-2.5 text-right print:text-black">Kembalian:</td>
                          <td className="py-1.5 px-2.5 text-right font-semibold print:text-black">{formatRupiah(kwitansiData.kembalian)}</td>
                        </tr>
                      </>
                    )}
                  </tfoot>
                </table>
              </div>

              {/* Signatures Footer */}
              <div className="grid grid-cols-2 pt-4 text-center text-xs print:text-black">
                <div>
                  <p className="text-zinc-500 print:text-black">Pasien / Penanggung Jawab,</p>
                  <div className="h-12" />
                  <p className="font-bold border-t border-zinc-400 mx-8 pt-1 print:border-black print:text-black">
                    ({kwitansiPatient.nama})
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500 print:text-black">Petugas Kasir RSU Ibunda,</p>
                  <div className="h-12" />
                  <p className="font-bold border-t border-zinc-400 mx-8 pt-1 print:border-black print:text-black">
                    ({kwitansiData.kasir_nama})
                  </p>
                </div>
              </div>
            </div>

            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4 flex items-center justify-between print:hidden">
              <button
                type="button"
                onClick={() => setShowKwitansiModal(false)}
                className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Tutup
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Kwitansi Sah</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
