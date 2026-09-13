"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  CheckCircle2,
  Loader2,
  Megaphone,
  RefreshCw,
  Search,
  Volume2,
} from "lucide-react";
import { api } from "@/lib/api";

interface AntreanDetail {
  id: number;
  kunjungan_id: number;
  nomor_lengkap: string;
  kode_awalan: string;
  nomor_urut: number;
  status_panggilan: "BELUM" | "PANGGIL_POLI" | "SEDANG_DILAYANI" | "LEWAT" | "SELESAI";
  counter_panggilan: number;
  waktu_panggil?: string | null;
  created_at: string;
  nama_pasien: string;
  nomor_rm: string;
  nama_poli: string;
  nama_dokter: string;
}

const POLI_FILTERS = [
  { label: "Semua Poli", prefix: "ALL" },
  { label: "Obgyn / Kandungan", prefix: "A" },
  { label: "Anak (Pediatri)", prefix: "B" },
  { label: "Umum", prefix: "C" },
  { label: "Bedah", prefix: "D" },
  { label: "IGD & VK 24 Jam", prefix: "G" },
];

export default function AntreanConsolePage() {
  const [antreanList, setAntreanList] = useState<AntreanDetail[]>([]);
  const [selectedPrefix, setSelectedPrefix] = useState("ALL");
  const [searchFilter, setSearchFilter] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isActionLoading, setIsActionLoading] = useState<number | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [feedback, setFeedback] = useState<{ id: number; message: string } | null>(null);

  const fetchAntrean = useCallback(async () => {
    try {
      const res = await api.get("/antrean/hari-ini");
      const raw = res.data;
      const items = Array.isArray(raw) ? raw : (Array.isArray(raw?.data) ? raw.data : []);
      setAntreanList(items);
      setLastUpdated(
        new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } catch {
      // Handled silently for polling
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAntrean();
    if (!autoRefresh) return;
    const interval = setInterval(fetchAntrean, 10000); // 10-second polling
    return () => clearInterval(interval);
  }, [fetchAntrean, autoRefresh]);

  // Actions
  const handlePanggil = async (id: number, nomor: string) => {
    setIsActionLoading(id);
    try {
      await api.post(`/antrean/${id}/panggil`);
      setFeedback({ id, message: `Memanggil ${nomor} ke Smart TV...` });
      setTimeout(() => setFeedback(null), 3000);
      await fetchAntrean();
    } catch {
      alert("Gagal memanggil antrean. Periksa koneksi backend.");
    } finally {
      setIsActionLoading(null);
    }
  };

  const handleSelesai = async (id: number) => {
    setIsActionLoading(id);
    try {
      await api.post(`/antrean/${id}/selesai`);
      await fetchAntrean();
    } catch {
      alert("Gagal menyelesaikan status antrean.");
    } finally {
      setIsActionLoading(null);
    }
  };

  // Safe list reference
  const safeList = Array.isArray(antreanList) ? antreanList : [];

  // Filter Logic
  const filteredAntrean = safeList.filter((a) => {
    const matchesPrefix = selectedPrefix === "ALL" || a.kode_awalan === selectedPrefix;
    const query = searchFilter.toLowerCase().trim();
    const matchesQuery =
      !query ||
      (a.nomor_lengkap || "").toLowerCase().includes(query) ||
      (a.nama_pasien || "").toLowerCase().includes(query) ||
      (a.nomor_rm || "").toLowerCase().includes(query);
    return matchesPrefix && matchesQuery;
  });

  // Aggregate Counters
  const totalHariIni = safeList.length;
  const belumDipanggil = safeList.filter((a) => a.status_panggilan === "BELUM").length;
  const sedangDilayani = safeList.filter(
    (a) => a.status_panggilan === "PANGGIL_POLI" || a.status_panggilan === "SEDANG_DILAYANI"
  ).length;
  const selesaiCount = safeList.filter((a) => a.status_panggilan === "SELESAI").length;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Pemanggilan Antrean Poliklinik
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              Update: {lastUpdated || "--:--:--"}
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
            type="button"
            onClick={fetchAntrean}
            disabled={isLoading}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* Summary Metrics Cards - Neutral Monochrome */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
          <div className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Total Tiket Hari Ini</div>
          <div className="text-2xl font-bold font-mono text-zinc-900 dark:text-zinc-100 mt-1 tabular-nums">
            {totalHariIni}
          </div>
          <div className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1">Registrasi antrean poliklinik</div>
        </div>

        <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
          <div className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Menunggu Dipanggil</div>
          <div className="text-2xl font-bold font-mono text-zinc-900 dark:text-zinc-100 mt-1 tabular-nums">
            {belumDipanggil}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">Antrean ruang tunggu</div>
        </div>

        <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
          <div className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Sedang Dilayani</div>
          <div className="text-2xl font-bold font-mono text-zinc-900 dark:text-zinc-100 mt-1 tabular-nums">
            {sedangDilayani}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">Pemeriksaan dokter / triage</div>
        </div>

        <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
          <div className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Selesai Diperiksa</div>
          <div className="text-2xl font-bold font-mono text-zinc-900 dark:text-zinc-100 mt-1 tabular-nums">
            {selesaiCount}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">Pelayanan poli tuntas</div>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="space-y-3">
        {/* Poliklinik Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {POLI_FILTERS.map((tab) => (
            <button
              key={tab.prefix}
              type="button"
              onClick={() => setSelectedPrefix(tab.prefix)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                selectedPrefix === tab.prefix
                  ? "bg-zinc-800 text-zinc-100 font-medium border border-zinc-700 shadow-xs"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50 border border-transparent"
              }`}
            >
              {tab.label}
              {tab.prefix !== "ALL" && (
                <span className="ml-1.5 font-mono text-[10px] opacity-70">[{tab.prefix}]</span>
              )}
            </button>
          ))}
        </div>

        {/* Quick Search inside queues */}
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Cari nomor antrean (A-001), nama pasien, atau No. RM di antrean..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
          />
        </div>
      </div>

      {/* Queue Table */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs overflow-hidden">
        {filteredAntrean.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/40 text-zinc-500 dark:text-zinc-400">
                  <th className="py-3 px-4 font-medium">No. Antrean</th>
                  <th className="py-3 px-4 font-medium">Pasien</th>
                  <th className="py-3 px-4 font-medium">Poliklinik Tujuan</th>
                  <th className="py-3 px-4 font-medium">Dokter Pemeriksa</th>
                  <th className="py-3 px-4 font-medium">Jam Masuk</th>
                  <th className="py-3 px-4 font-medium">Status Panggilan</th>
                  <th className="py-3 px-4 font-medium text-right">Aksi Pemanggilan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                {filteredAntrean.map((item) => {
                  const isCalling = isActionLoading === item.id;
                  const hasFeedback = feedback?.id === item.id;

                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30 transition-colors ${
                        item.status_panggilan === "PANGGIL_POLI"
                          ? "bg-amber-500/5 dark:bg-amber-500/10"
                          : ""
                      }`}
                    >
                      {/* Nomor Antrean */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold font-mono text-2xl text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {item.nomor_lengkap}
                        </div>
                        <div className="text-[10px] text-zinc-400 font-mono">
                          Urut #{item.nomor_urut}
                        </div>
                      </td>

                      {/* Pasien Info */}
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">
                          {item.nama_pasien}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-500 tabular-nums">
                          RM: {item.nomor_rm}
                        </div>
                      </td>

                      {/* Poliklinik */}
                      <td className="py-3.5 px-4 text-zinc-700 dark:text-zinc-300">
                        {item.nama_poli}
                      </td>

                      {/* Dokter */}
                      <td className="py-3.5 px-4 text-zinc-600 dark:text-zinc-400">
                        {item.nama_dokter}
                      </td>

                      {/* Jam Registrasi */}
                      <td className="py-3.5 px-4 font-mono tabular-nums text-zinc-500">
                        {new Date(item.created_at).toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        WIB
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        {item.status_panggilan === "BELUM" && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                            Menunggu
                          </span>
                        )}
                        {item.status_panggilan === "PANGGIL_POLI" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                            <Volume2 className="w-3 h-3" />
                            Dipanggil ({item.counter_panggilan}x)
                          </span>
                        )}
                        {item.status_panggilan === "SEDANG_DILAYANI" && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                            Diperiksa ({item.counter_panggilan}x)
                          </span>
                        )}
                        {item.status_panggilan === "SELESAI" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
                            <CheckCircle2 className="w-3 h-3" />
                            Selesai
                          </span>
                        )}
                      </td>

                      {/* Aksi */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {hasFeedback && (
                            <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 mr-1 animate-in fade-in">
                              {feedback.message}
                            </span>
                          )}

                          {item.status_panggilan !== "SELESAI" ? (
                            <>
                              <button
                                type="button"
                                disabled={isCalling}
                                onClick={() => handlePanggil(item.id, item.nomor_lengkap)}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50 bg-zinc-900 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-100 border border-zinc-800 dark:border-zinc-700 shadow-xs"
                              >
                                {isCalling ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Megaphone className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {item.counter_panggilan > 0 ? "Panggil Ulang" : "Panggil"}
                                </span>
                              </button>

                              <button
                                type="button"
                                disabled={isCalling}
                                onClick={() => handleSelesai(item.id)}
                                title="Selesaikan pelayanan"
                                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium transition-colors cursor-pointer"
                              >
                                Selesai
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] text-zinc-400 italic">Pelayanan tuntas</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-zinc-500 space-y-1">
            <p className="font-medium text-zinc-700 dark:text-zinc-300">
              Tidak ada antrean aktif pada kategori ini
            </p>
            <p>Antrean baru yang didaftarkan di loket admisi akan muncul otomatis.</p>
          </div>
        )}
      </div>
    </div>
  );
}
