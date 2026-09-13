"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  Clock,
  FileSpreadsheet,
  Layers,
  Loader2,
  PackageCheck,
  Pill,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { extractErrorMessage } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";

interface ResepItem {
  id: number;
  resep_id: number;
  nama_obat: string;
  bentuk_sediaan: string;
  jumlah: number;
  aturan_pakai: string;
  iterasi: number;
}

interface ResepData {
  id: number;
  kunjungan_id: number;
  dokter_id: number;
  nomor_resep: string;
  status_resep: "MENUNGGU_VERIFIKASI" | "DIRACIK" | "SIAP_DIAMBIL" | "SELESAI";
  created_at: string;
  details: ResepItem[];
  nama_pasien?: string;
  nomor_rm?: string;
  nama_poli?: string;
  nama_dokter?: string;
}

type TabFilter = "SEMUA_AKTIF" | "MENUNGGU_VERIFIKASI" | "DIRACIK" | "SIAP_DIAMBIL" | "SELESAI";

export default function FarmasiPage() {
  const { user } = useAuthStore();

  const [reseps, setReseps] = useState<ResepData[]>([]);
  const [selectedResep, setSelectedResep] = useState<ResepData | null>(null);
  const [activeFilter, setActiveFilter] = useState<TabFilter>("SEMUA_AKTIF");
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Modal 5 Benar (Patient Safety Handover Verification)
  const [showHandoverModal, setShowHandoverModal] = useState(false);
  const [handoverChecks, setHandoverChecks] = useState({
    benarPasien: false,
    benarObat: false,
    benarDosis: false,
    benarRute: false,
    benarWaktu: false,
  });

  // Modal Print Label / Etiket
  const [showPrintModal, setShowPrintModal] = useState(false);

  const fetchReseps = useCallback(async () => {
    try {
      setIsLoading(true);
      setActionError(null);

      let url = "/farmasi/antrean-resep";
      if (activeFilter === "SELESAI") {
        url += "?status=SELESAI&include_completed=true";
      } else if (activeFilter === "SEMUA_AKTIF") {
        url += "?include_completed=false";
      } else {
        url += `?status=${activeFilter}&include_completed=false`;
      }

      const res = await api.get<ResepData[]>(url);
      setReseps(res.data);
      setLastRefreshed(new Date());

      // Update selectedResep if it's currently selected
      if (selectedResep) {
        const updated = res.data.find((r) => r.id === selectedResep.id);
        if (updated) {
          setSelectedResep(updated);
        }
      } else if (res.data.length > 0) {
        setSelectedResep(res.data[0]);
      }
    } catch (err: unknown) {
      const errorMsg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Gagal memuat antrean resep farmasi";
      setActionError(errorMsg);
    } finally {
      setIsLoading(false);
    }
  }, [activeFilter, selectedResep]);

  // Initial load and filter changes
  useEffect(() => {
    fetchReseps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFilter]);

  // Auto-refresh interval (10 seconds)
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchReseps();
    }, 10000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchReseps]);

  // Handle status update
  const handleUpdateStatus = async (
    targetResep: ResepData,
    newStatus: "DIRACIK" | "SIAP_DIAMBIL" | "SELESAI"
  ) => {
    try {
      setIsUpdating(true);
      setActionError(null);
      setActionSuccess(null);

      const res = await api.patch<ResepData>(`/farmasi/resep/${targetResep.id}/status`, {
        status_resep: newStatus,
      });

      setActionSuccess(
        `Status resep ${targetResep.nomor_resep} berhasil diperbarui menjadi ${newStatus}.`
      );

      // Refresh list
      await fetchReseps();

      // Update current selection
      setSelectedResep(res.data);
      setShowHandoverModal(false);
      resetHandoverChecks();
    } catch (err: unknown) {
      setActionError(extractErrorMessage(err, "Gagal memperbarui status resep"));
    } finally {
      setIsUpdating(false);
    }
  };

  const resetHandoverChecks = () => {
    setHandoverChecks({
      benarPasien: false,
      benarObat: false,
      benarDosis: false,
      benarRute: false,
      benarWaktu: false,
    });
  };

  const allHandoverChecked =
    handoverChecks.benarPasien &&
    handoverChecks.benarObat &&
    handoverChecks.benarDosis &&
    handoverChecks.benarRute &&
    handoverChecks.benarWaktu;

  // Filtered reseps by search query
  const filteredReseps = reseps.filter((r) => {
    const q = searchQuery.toLowerCase();
    const noResep = r.nomor_resep.toLowerCase();
    const namaPasien = (r.nama_pasien || "").toLowerCase();
    const noRm = (r.nomor_rm || "").toLowerCase();
    return noResep.includes(q) || namaPasien.includes(q) || noRm.includes(q);
  });

  // Calculate status summary metrics
  const countMenunggu = reseps.filter((r) => r.status_resep === "MENUNGGU_VERIFIKASI").length;
  const countDiracik = reseps.filter((r) => r.status_resep === "DIRACIK").length;
  const countSiap = reseps.filter((r) => r.status_resep === "SIAP_DIAMBIL").length;
  const countTotalAktif = reseps.filter((r) => r.status_resep !== "SELESAI").length;

  // Format date helper
  const formatTime = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString("id-ID", {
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
      const d = new Date(isoString);
      return d.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    } catch {
      return isoString;
    }
  };

  const getStatusBadge = (status: ResepData["status_resep"]) => {
    switch (status) {
      case "MENUNGGU_VERIFIKASI":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-500 border border-amber-500/20">
            <Clock className="w-3 h-3" /> Menunggu Verifikasi
          </span>
        );
      case "DIRACIK":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/20">
            <Layers className="w-3 h-3" /> Sedang Diracik
          </span>
        );
      case "SIAP_DIAMBIL":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <PackageCheck className="w-3 h-3" /> Siap Diambil
          </span>
        );
      case "SELESAI":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-zinc-500/10 text-zinc-400 border border-zinc-500/20">
            <CheckCircle2 className="w-3 h-3" /> Diserahkan
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-6 print:hidden">
        {/* Top Header & Real-time Indicator */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
          <div>
            <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
              Instalasi Farmasi &amp; Dispensing Obat
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Verifikasi klinis E-Resep, peracikan obat, dan penyerahan aman 5 Benar (Patient Safety)
              {user && <span className="ml-1 text-teal-600 dark:text-teal-400 font-medium font-mono text-[11px]">• Petugas: {user.nama_lengkap}</span>}
            </p>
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
              onClick={() => fetchReseps()}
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
                Total Resep Aktif
              </span>
              <FileSpreadsheet className="w-4 h-4 text-zinc-400" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
              {countTotalAktif}
            </div>
            <p className="text-[11px] text-zinc-400 mt-1">Dalam proses pelayanan apotek</p>
          </div>

          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Menunggu Verifikasi
              </span>
              <Clock className="w-4 h-4 text-amber-500/80" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
              {countMenunggu}
            </div>
            <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium mt-1">Perlu telaah resep apoteker</p>
          </div>

          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Sedang Diracik
              </span>
              <Layers className="w-4 h-4 text-sky-500/80" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
              {countDiracik}
            </div>
            <p className="text-[11px] text-sky-600 dark:text-sky-400 font-medium mt-1">Peracikan / pengemasan obat</p>
          </div>

          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Siap Diserahkan
              </span>
              <PackageCheck className="w-4 h-4 text-emerald-500/80" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
              {countSiap}
            </div>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1">Siap dipanggil ke loket obat</p>
          </div>
        </div>

      {/* Notifications */}
      {actionError && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button onClick={() => setActionError(null)} className="hover:opacity-75">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
          <button onClick={() => setActionSuccess(null)} className="hover:opacity-75">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Grid: Queue on Left, Detail & Actions on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Prescription List */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xs">
            {/* Filter Tabs */}
            <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/40">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: "SEMUA_AKTIF", label: "Aktif" },
                    { key: "MENUNGGU_VERIFIKASI", label: "Verifikasi" },
                    { key: "DIRACIK", label: "Diracik" },
                    { key: "SIAP_DIAMBIL", label: "Siap" },
                    { key: "SELESAI", label: "Riwayat Selesai" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => {
                      setActiveFilter(tab.key);
                    }}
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
                  placeholder="Cari No. Resep, Nama Pasien, No. RM..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>
            </div>

            {/* List Items */}
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-[620px] overflow-y-auto">
              {isLoading && reseps.length === 0 ? (
                <div className="p-8 text-center text-zinc-400">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-teal-500" />
                  <p className="text-xs">Memuat daftar resep...</p>
                </div>
              ) : filteredReseps.length === 0 ? (
                <div className="p-8 text-center text-zinc-400">
                  <Pill className="w-8 h-8 mx-auto mb-2 stroke-[1.5] text-zinc-300 dark:text-zinc-600" />
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Tidak ada resep pada status ini
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Resep dari Poliklinik akan muncul secara otomatis
                  </p>
                </div>
              ) : (
                filteredReseps.map((r) => {
                  const isSelected = selectedResep?.id === r.id;
                  return (
                    <div
                      key={r.id}
                      onClick={() => setSelectedResep(r)}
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
                              {r.nomor_resep}
                            </span>
                            {getStatusBadge(r.status_resep)}
                          </div>
                          <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mt-1">
                            {r.nama_pasien || "Pasien"}
                          </h3>
                          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            <span className="font-mono font-medium">RM: {r.nomor_rm || "-"}</span>
                            <span>•</span>
                            <span className="truncate max-w-[150px]">{r.nama_poli || "Poli"}</span>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-[11px] font-mono tabular-nums text-zinc-400 block">
                            {formatTime(r.created_at)}
                          </span>
                          <span className="text-[10px] text-zinc-400 mt-1 inline-block bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded font-mono">
                            {r.details.length} R/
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

        {/* Right Column: Selected Prescription Details & Dispensing Actions */}
        <div className="lg:col-span-7 space-y-4">
          {selectedResep ? (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-xs space-y-6">
              {/* Header Info */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                      {selectedResep.nomor_resep}
                    </span>
                    {getStatusBadge(selectedResep.status_resep)}
                  </div>
                  <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mt-1.5">
                    {selectedResep.nama_pasien || "Identitas Pasien"}
                  </h2>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    <span>
                      No. RM: <strong className="font-mono text-zinc-700 dark:text-zinc-300">{selectedResep.nomor_rm || "-"}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Asal: <strong className="text-zinc-700 dark:text-zinc-300">{selectedResep.nama_poli || "-"}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Dokter: <strong className="text-zinc-700 dark:text-zinc-300">{selectedResep.nama_dokter || "-"}</strong>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowPrintModal(true)}
                    className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium transition-colors cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak Etiket</span>
                  </button>
                </div>
              </div>

              {/* Dispensing Progression Workflow */}
              <div className="bg-zinc-50 dark:bg-zinc-950/60 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800/80">
                <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase block mb-3">
                  Tahapan Penyiapan Obat
                </span>

                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  {/* Step 1 */}
                  <div className="flex flex-col items-center">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs mb-1.5 ${
                        selectedResep.status_resep === "MENUNGGU_VERIFIKASI"
                          ? "bg-amber-500 text-white ring-4 ring-amber-500/20"
                          : selectedResep.status_resep === "DIRACIK" ||
                            selectedResep.status_resep === "SIAP_DIAMBIL" ||
                            selectedResep.status_resep === "SELESAI"
                          ? "bg-emerald-500 text-white"
                          : "bg-zinc-200 dark:bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      1
                    </div>
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                      Telaah Resep
                    </span>
                  </div>

                  {/* Step 2 */}
                  <div className="flex flex-col items-center">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs mb-1.5 ${
                        selectedResep.status_resep === "DIRACIK"
                          ? "bg-sky-500 text-white ring-4 ring-sky-500/20"
                          : selectedResep.status_resep === "SIAP_DIAMBIL" ||
                            selectedResep.status_resep === "SELESAI"
                          ? "bg-emerald-500 text-white"
                          : "bg-zinc-200 dark:bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      2
                    </div>
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                      Peracikan
                    </span>
                  </div>

                  {/* Step 3 */}
                  <div className="flex flex-col items-center">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs mb-1.5 ${
                        selectedResep.status_resep === "SIAP_DIAMBIL"
                          ? "bg-emerald-500 text-white ring-4 ring-emerald-500/20"
                          : selectedResep.status_resep === "SELESAI"
                          ? "bg-emerald-500 text-white"
                          : "bg-zinc-200 dark:bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      3
                    </div>
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                      Siap Diambil
                    </span>
                  </div>

                  {/* Step 4 */}
                  <div className="flex flex-col items-center">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs mb-1.5 ${
                        selectedResep.status_resep === "SELESAI"
                          ? "bg-emerald-600 text-white ring-4 ring-emerald-500/20"
                          : "bg-zinc-200 dark:bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      4
                    </div>
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                      Diserahkan
                    </span>
                  </div>
                </div>
              </div>

              {/* Prescription Items Table */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">
                    Daftar Rincian Obat ({selectedResep.details.length} Item)
                  </h3>
                  <span className="text-[11px] text-zinc-400">
                    Dibuat: {formatDate(selectedResep.created_at)} {formatTime(selectedResep.created_at)}
                  </span>
                </div>

                <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 font-semibold">
                      <tr>
                        <th className="py-2.5 px-3 w-8">#</th>
                        <th className="py-2.5 px-3">Nama Sediaan Obat</th>
                        <th className="py-2.5 px-3">Bentuk</th>
                        <th className="py-2.5 px-3 text-right">Jumlah</th>
                        <th className="py-2.5 px-3">Aturan Pakai</th>
                        <th className="py-2.5 px-3 text-center">Iterasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-zinc-800 dark:text-zinc-200">
                      {selectedResep.details.map((item, idx) => (
                        <tr key={item.id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-800/30">
                          <td className="py-3 px-3 font-mono text-zinc-400">{idx + 1}</td>
                          <td className="py-3 px-3">
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100 block">
                              {item.nama_obat}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                              {item.bentuk_sediaan}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                            {item.jumlah}
                          </td>
                          <td className="py-3 px-3 font-medium text-teal-600 dark:text-teal-400">
                            {item.aturan_pakai}
                          </td>
                          <td className="py-3 px-3 text-center font-mono text-zinc-500">
                            {item.iterasi > 0 ? `${item.iterasi}x` : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Action Buttons Based on Status */}
              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="text-xs text-zinc-500">
                  {selectedResep.status_resep === "MENUNGGU_VERIFIKASI" && (
                    <span>Lakukan telaah resep (dosis, alergi, interaksi) sebelum meracik.</span>
                  )}
                  {selectedResep.status_resep === "DIRACIK" && (
                    <span>Obat sedang disiapkan dan dikemas oleh asisten apoteker.</span>
                  )}
                  {selectedResep.status_resep === "SIAP_DIAMBIL" && (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      Panggil nama pasien ke loket pengambilan obat.
                    </span>
                  )}
                  {selectedResep.status_resep === "SELESAI" && (
                    <span className="text-zinc-400">
                      Resep ini telah selesai diserahkan. Pasien dialihkan ke kasir.
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {/* Status: MENUNGGU_VERIFIKASI -> DIRACIK */}
                  {selectedResep.status_resep === "MENUNGGU_VERIFIKASI" && (
                    <button
                      onClick={() => handleUpdateStatus(selectedResep, "DIRACIK")}
                      disabled={isUpdating}
                      className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {isUpdating ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckSquare className="w-4 h-4" />
                      )}
                      <span>Verifikasi &amp; Mulai Meracik</span>
                    </button>
                  )}

                  {/* Status: DIRACIK -> SIAP_DIAMBIL */}
                  {selectedResep.status_resep === "DIRACIK" && (
                    <button
                      onClick={() => handleUpdateStatus(selectedResep, "SIAP_DIAMBIL")}
                      disabled={isUpdating}
                      className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {isUpdating ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <PackageCheck className="w-4 h-4" />
                      )}
                      <span>Selesai Diracik (Obat Siap)</span>
                    </button>
                  )}

                  {/* Status: SIAP_DIAMBIL -> SELESAI (Trigger 5 Rights Handover Modal) */}
                  {selectedResep.status_resep === "SIAP_DIAMBIL" && (
                    <button
                      onClick={() => {
                        resetHandoverChecks();
                        setShowHandoverModal(true);
                      }}
                      disabled={isUpdating}
                      className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>Serahkan ke Pasien &amp; Selesai</span>
                    </button>
                  )}

                  {/* Status: SELESAI */}
                  {selectedResep.status_resep === "SELESAI" && (
                    <div className="flex items-center gap-1.5 text-xs text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-3 py-1.5 rounded-lg">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      <span>Resep Telah Diserahkan</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-12 text-center text-zinc-400 shadow-xs">
              <Pill className="w-12 h-12 mx-auto mb-3 stroke-[1.5] text-zinc-300 dark:text-zinc-600" />
              <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                Belum Ada Resep Dipilih
              </h3>
              <p className="text-xs text-zinc-400 mt-1">
                Pilih salah satu nomor resep di panel sebelah kiri untuk melihat rincian dan melakukan peracikan.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Modal 5 Benar (Patient Safety Handover) */}
      {showHandoverModal && selectedResep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                    Verifikasi 5 Benar Penyerahan Obat
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Standar Keselamatan Pasien (Patient Safety) Farmasi RSU Ibunda
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowHandoverModal(false)}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Target Patient Summary */}
            <div className="bg-zinc-50 dark:bg-zinc-950 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs">
              <div className="flex justify-between items-center">
                <span className="font-bold text-zinc-800 dark:text-zinc-200">
                  {selectedResep.nama_pasien} (RM: {selectedResep.nomor_rm})
                </span>
                <span className="font-mono text-zinc-500">{selectedResep.nomor_resep}</span>
              </div>
              <p className="text-zinc-500 mt-1">
                Jumlah obat: {selectedResep.details.length} item • Resep dari {selectedResep.nama_poli}
              </p>
            </div>

            {/* 5-Rights Checklist */}
            <div className="space-y-3">
              <label className="flex items-center gap-3 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={handoverChecks.benarPasien}
                  onChange={(e) =>
                    setHandoverChecks({ ...handoverChecks, benarPasien: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                />
                <div className="text-xs">
                  <strong className="text-zinc-800 dark:text-zinc-200 block">1. Benar Pasien</strong>
                  <span className="text-zinc-500">
                    Konfirmasi identitas nama lengkap dan tanggal lahir pasien/keluarga.
                  </span>
                </div>
              </label>

              <label className="flex items-center gap-3 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={handoverChecks.benarObat}
                  onChange={(e) =>
                    setHandoverChecks({ ...handoverChecks, benarObat: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                />
                <div className="text-xs">
                  <strong className="text-zinc-800 dark:text-zinc-200 block">2. Benar Obat</strong>
                  <span className="text-zinc-500">
                    Nama obat fisik dan kemasan sesuai dengan yang tertulis di E-Resep.
                  </span>
                </div>
              </label>

              <label className="flex items-center gap-3 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={handoverChecks.benarDosis}
                  onChange={(e) =>
                    setHandoverChecks({ ...handoverChecks, benarDosis: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                />
                <div className="text-xs">
                  <strong className="text-zinc-800 dark:text-zinc-200 block">3. Benar Dosis &amp; Jumlah</strong>
                  <span className="text-zinc-500">
                    Kekuatan sediaan, takaran miligram/mililiter, dan jumlah fisik telah diverifikasi.
                  </span>
                </div>
              </label>

              <label className="flex items-center gap-3 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={handoverChecks.benarRute}
                  onChange={(e) =>
                    setHandoverChecks({ ...handoverChecks, benarRute: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                />
                <div className="text-xs">
                  <strong className="text-zinc-800 dark:text-zinc-200 block">4. Benar Rute Pemberian</strong>
                  <span className="text-zinc-500">
                    Bentuk sediaan oral, injeksi, salep luar, atau suppositoria sesuai rute.
                  </span>
                </div>
              </label>

              <label className="flex items-center gap-3 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={handoverChecks.benarWaktu}
                  onChange={(e) =>
                    setHandoverChecks({ ...handoverChecks, benarWaktu: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                />
                <div className="text-xs">
                  <strong className="text-zinc-800 dark:text-zinc-200 block">5. Benar Waktu &amp; Edukasi</strong>
                  <span className="text-zinc-500">
                    Petunjuk sebelum/sesudah makan, frekuensi jam, dan cara penyimpanan telah dijelaskan.
                  </span>
                </div>
              </label>
            </div>

            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowHandoverModal(false)}
                className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={!allHandoverChecked || isUpdating}
                onClick={() => handleUpdateStatus(selectedResep, "SELESAI")}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {isUpdating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>Konfirmasi Penyerahan (Selesai)</span>
              </button>
            </div>
          </div>
        </div>
      )}
      </div>

      {/* Modal Cetak Etiket Obat */}
      {showPrintModal && selectedResep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm print:static print:bg-transparent print:p-0 print:m-0 print:block">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto print:border-none print:shadow-none print:p-0 print:max-w-none print:w-[72mm] print:mx-auto print:max-h-none print:overflow-visible">
            <div className="flex items-start justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4 print:hidden">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-teal-600 flex items-center justify-center text-white shadow-xs">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                    Format Cetak Etiket &amp; Label Obat
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Instalasi Farmasi RSU Ibunda Serang
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowPrintModal(false)}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Etiket Preview Items */}
            <div className="space-y-4 print:space-y-6">
              {selectedResep.details.map((item) => (
                <div
                  key={item.id}
                  className="border-2 border-dashed border-zinc-300 dark:border-zinc-700 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 font-sans text-xs space-y-2 print:border-solid print:border-black print:rounded-none print:bg-white print:text-black print:p-3 print:break-inside-avoid"
                >
                  <div className="text-center border-b border-zinc-200 dark:border-zinc-800 pb-2 print:border-b-2 print:border-black">
                    <h4 className="font-bold uppercase tracking-wide text-zinc-900 dark:text-zinc-100 print:text-black print:text-xs">
                      INSTALASI FARMASI RSU IBUNDA SERANG
                    </h4>
                    <p className="text-[10px] text-zinc-500 print:text-black">
                      Jl. Ki Ajibul No. 1, Cipocok Jaya, Kota Serang • Telp: (0254) 200112
                    </p>
                  </div>

                  <div className="flex justify-between items-center text-[11px] print:text-black">
                    <span>
                      No. Resep: <strong className="font-mono">{selectedResep.nomor_resep}</strong>
                    </span>
                    <span className="font-mono">{formatDate(selectedResep.created_at)}</span>
                  </div>

                  <div className="bg-white dark:bg-zinc-900 p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 print:border-black print:bg-white print:text-black">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100 print:text-black">
                        {selectedResep.nama_pasien}
                      </span>
                      <span className="font-mono text-xs text-zinc-500 print:text-black">
                        RM: {selectedResep.nomor_rm}
                      </span>
                    </div>
                  </div>

                  <div className="py-2 border-y border-zinc-200 dark:border-zinc-800 print:border-y-2 print:border-black">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-teal-700 dark:text-teal-400 print:text-black">
                        {item.nama_obat}
                      </span>
                      <span className="font-mono font-bold text-xs bg-zinc-200 dark:bg-zinc-800 px-2 py-0.5 rounded print:bg-transparent print:border print:border-black print:text-black">
                        {item.jumlah} {item.bentuk_sediaan}
                      </span>
                    </div>
                    <p className="font-bold text-sm text-zinc-800 dark:text-zinc-200 mt-1.5 print:text-black">
                      {item.aturan_pakai}
                    </p>
                  </div>

                  <div className="flex justify-between text-[10px] text-zinc-500 print:text-black pt-1">
                    <span>Dokter: {selectedResep.nama_dokter || "-"}</span>
                    <span>Poli: {selectedResep.nama_poli || "-"}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4 flex items-center justify-between print:hidden">
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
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
                <span>Cetak Semua Etiket ({selectedResep.details.length})</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
