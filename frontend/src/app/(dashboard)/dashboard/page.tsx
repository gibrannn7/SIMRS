"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileHeart,
  Pill,
  Radio,
  RefreshCw,
  Stethoscope,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";
import { extractErrorMessage } from "@/lib/utils";

interface DashboardRekap {
  ringkasan: {
    total_kunjungan: number;
    antrean_aktif: number;
    pasien_selesai: number;
    antrean_farmasi: number;
  };
  antrean_terkini: Array<{
    id: number;
    nomor_lengkap: string;
    nama_poli: string;
    nama_pasien: string;
    nomor_rm: string;
    waktu_panggil: string | null;
    status_panggilan: string;
  }>;
  distribusi_poli: Array<{
    nama_poli: string;
    jumlah: number;
    persentase: number;
  }>;
  rasio_penjamin: {
    umum_count: number;
    umum_persen: number;
    bpjs_count: number;
    bpjs_persen: number;
  };
  top_diagnosis: Array<{
    kode_icd: string;
    jumlah: number;
  }>;
}

export default function DashboardOverviewPage() {
  const [data, setData] = useState<DashboardRekap | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<string>("");

  const fetchDashboardData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await api.get<DashboardRekap>("/dashboard/rekap");
      setData(res.data);
      const now = new Date();
      setLastRefreshed(
        now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      );
    } catch (err: unknown) {
      setError(extractErrorMessage(err, "Gagal memuat data agregat rekapitulasi dashboard."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
    // Auto refresh every 30 seconds
    const interval = setInterval(fetchDashboardData, 30000);
    return () => clearInterval(interval);
  }, [fetchDashboardData]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "BELUM":
        return {
          label: "Belum Panggil",
          className: "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700",
        };
      case "PANGGIL_LOKET":
        return {
          label: "Panggil Loket",
          className: "bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800",
        };
      case "PANGGIL_POLI":
        return {
          label: "Panggil Poli",
          className: "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
        };
      case "SEDANG_DILAYANI":
        return {
          label: "Sedang Dilayani",
          className: "bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800",
        };
      case "SELESAI":
        return {
          label: "Selesai",
          className: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
        };
      case "LEWAT":
        return {
          label: "Terlewat",
          className: "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
        };
      default:
        return {
          label: status,
          className: "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700",
        };
    }
  };

  const formatWaktu = (isoString: string | null) => {
    if (!isoString) return "-";
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "-";
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Refresh Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Dashboard Operasional Realtime
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {lastRefreshed && (
            <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
              Pembaruan: {lastRefreshed}
            </span>
          )}
          <button
            type="button"
            disabled={isLoading}
            onClick={fetchDashboardData}
            title="Muat ulang data rekapitulasi"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-teal-600" : ""}`} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-3">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          <div className="flex-1">
            <span className="font-semibold">Terjadi Kendala Koneksi Database</span>
            <p className="mt-0.5">{error}</p>
          </div>
          <button
            type="button"
            onClick={fetchDashboardData}
            className="px-2.5 py-1 rounded bg-rose-100 dark:bg-rose-900/80 text-rose-800 dark:text-rose-200 text-xs font-medium hover:bg-rose-200 transition-colors"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* 4 Operational Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Total Kunjungan */}
        <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Total Pasien Hari Ini
            </span>
            <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold font-mono text-zinc-900 dark:text-zinc-100 tabular-nums">
              {data ? data.ringkasan.total_kunjungan : 0}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
              Pasien teregistrasi di seluruh poli
            </p>
          </div>
        </div>

        {/* Metric 2: Antrean Aktif */}
        <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Antrean Menunggu
            </span>
            <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 tabular-nums">
              {data ? data.ringkasan.antrean_aktif : 0}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
              Menunggu pemanggilan / sedang dilayani
            </p>
          </div>
        </div>

        {/* Metric 3: Pasien Selesai */}
        <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Pasien Selesai Layanan
            </span>
            <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
              {data ? data.ringkasan.pasien_selesai : 0}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
              Kunjungan selesai dan tertutup di kasir
            </p>
          </div>
        </div>

        {/* Metric 4: Antrean Farmasi */}
        <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Antrean Resep Farmasi
            </span>
            <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
              <Pill className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold font-mono text-teal-600 dark:text-teal-400 tabular-nums">
              {data ? data.ringkasan.antrean_farmasi : 0}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
              Resep aktif dalam proses verifikasi / peracikan
            </p>
          </div>
        </div>
      </div>

      {/* Middle Section: Antrean Terkini & Rasio Penjamin */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Antrean Terkini (Col 8) */}
        <div className="lg:col-span-8 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <h2 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                Antrean Terkini Hari Ini
              </h2>
            </div>
            <Link
              href="/antrean"
              className="flex items-center gap-1 text-xs text-teal-600 dark:text-teal-400 hover:text-teal-700 dark:hover:text-teal-300 font-medium transition-colors"
            >
              <span>Konsol Antrean Penuh</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 bg-zinc-50/50 dark:bg-zinc-950/30">
                  <th className="py-2.5 px-3 font-medium">No. Antrean</th>
                  <th className="py-2.5 px-3 font-medium">Poliklinik</th>
                  <th className="py-2.5 px-3 font-medium">Pasien & No. RM</th>
                  <th className="py-2.5 px-3 font-medium">Status Panggilan</th>
                  <th className="py-2.5 px-3 font-medium text-right">Waktu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {data && data.antrean_terkini.length > 0 ? (
                  data.antrean_terkini.map((item) => {
                    const badge = getStatusBadge(item.status_panggilan);
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                      >
                        <td className="py-2.5 px-3 font-mono font-bold text-teal-700 dark:text-teal-300">
                          {item.nomor_lengkap}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-zinc-900 dark:text-zinc-100">
                          {item.nama_poli}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-zinc-900 dark:text-zinc-100">
                            {item.nama_pasien}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
                            {item.nomor_rm}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium border ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-zinc-500 dark:text-zinc-400">
                          {formatWaktu(item.waktu_panggil)}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-zinc-400 dark:text-zinc-500 text-xs">
                      Belum ada tiket antrean yang diterbitkan hari ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Rasio Penjamin Pasien (Col 4) */}
        <div className="lg:col-span-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <FileHeart className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h2 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
              Rasio Penjamin Kunjungan
            </h2>
          </div>

          <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-6">
            Komposisi pasien jaminan BPJS Kesehatan dibanding pasien umum/mandiri hari ini.
          </p>

          <div className="space-y-4">
            {/* BPJS */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  BPJS / Asuransi
                </span>
                <span className="font-mono text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {data ? data.rasio_penjamin.bpjs_count : 0} Pasien ({data ? data.rasio_penjamin.bpjs_persen : 0}%)
                </span>
              </div>
              <div className="h-2 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-600 dark:bg-teal-500 rounded-full transition-all duration-300"
                  style={{ width: `${data ? data.rasio_penjamin.bpjs_persen : 0}%` }}
                />
              </div>
            </div>

            {/* Umum */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  Pasien Umum / Tunai
                </span>
                <span className="font-mono text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {data ? data.rasio_penjamin.umum_count : 0} Pasien ({data ? data.rasio_penjamin.umum_persen : 0}%)
                </span>
              </div>
              <div className="h-2 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-zinc-400 dark:bg-zinc-600 rounded-full transition-all duration-300"
                  style={{ width: `${data ? data.rasio_penjamin.umum_persen : 0}%` }}
                />
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-zinc-100 dark:border-zinc-800 text-[11px] text-zinc-400 dark:text-zinc-500 font-mono">
            Total Validasi Penjamin: {(data ? data.rasio_penjamin.bpjs_count + data.rasio_penjamin.umum_count : 0)} kunjungan
          </div>
        </div>
      </div>

      {/* Bottom Section: Distribusi Poli & Top 5 Diagnosa */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Distribusi Poliklinik (Col 7) */}
        <div className="lg:col-span-7 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h2 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
              Distribusi Kunjungan per Poliklinik
            </h2>
          </div>

          <div className="space-y-3.5">
            {data && data.distribusi_poli.length > 0 ? (
              data.distribusi_poli.map((poli) => (
                <div key={poli.nama_poli}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                      {poli.nama_poli}
                    </span>
                    <span className="font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {poli.jumlah} pasien ({poli.persentase}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-600/80 dark:bg-teal-500/80 rounded-full transition-all duration-300"
                      style={{ width: `${poli.persentase}%` }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <div className="py-6 text-center text-zinc-400 dark:text-zinc-500 text-xs">
                Belum ada data kunjungan poliklinik tercatat hari ini.
              </div>
            )}
          </div>
        </div>

        {/* Top 5 Diagnosis ICD-10 Hari Ini (Col 5) */}
        <div className="lg:col-span-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Stethoscope className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h2 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
              Top 5 Diagnosis ICD-10 Hari Ini
            </h2>
          </div>

          {data && data.top_diagnosis.length > 0 ? (
            <div className="space-y-2.5">
              {data.top_diagnosis.map((diag, idx) => (
                <div
                  key={diag.kode_icd}
                  className="flex items-center justify-between p-2.5 rounded-lg border border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-950/30"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-5 h-5 flex items-center justify-center rounded bg-zinc-200 dark:bg-zinc-800 text-[11px] font-mono font-bold text-zinc-600 dark:text-zinc-400">
                      {idx + 1}
                    </span>
                    <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-300">
                      {diag.kode_icd}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-zinc-700 dark:text-zinc-300 tabular-nums">
                    {diag.jumlah} kasus
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-zinc-400 dark:text-zinc-500 text-xs">
              <Stethoscope className="w-6 h-6 mx-auto mb-2 opacity-40" />
              <p>Belum ada data diagnosis rekam medis yang tercatat hari ini.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
