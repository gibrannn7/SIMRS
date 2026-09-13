"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  User,
} from "lucide-react";
import { api } from "@/lib/api";
import { extractErrorMessage } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";

interface PresetAccount {
  label: string;
  roleBadge: string;
  username: string;
  password_plain: string;
  desc: string;
}

const PRESET_ACCOUNTS: PresetAccount[] = [
  {
    label: "Front Office",
    roleBadge: "ADM",
    username: "admin",
    password_plain: "Admin123!",
    desc: "Admisi & Antrean Pasien",
  },
  {
    label: "Dokter Spesialis",
    roleBadge: "DOC",
    username: "dokter",
    password_plain: "Dokter123!",
    desc: "RME SOAP & E-Resep",
  },
  {
    label: "Perawat / Bidan",
    roleBadge: "NRS",
    username: "perawat",
    password_plain: "Perawat123!",
    desc: "Triase & Tanda Vital",
  },
  {
    label: "Apoteker Farmasi",
    roleBadge: "PHM",
    username: "farmasi",
    password_plain: "Farmasi123!",
    desc: "Telaah & Racik Obat",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const setAuth = useAuthStore((state) => state.setAuth);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleQuickFill = (preset: PresetAccount) => {
    setUsername(preset.username);
    setPassword(preset.password_plain);
    setErrorMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setErrorMessage("Harap masukkan nama pengguna dan kata sandi.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await api.post("/auth/login", {
        username: username.trim(),
        password: password.trim(),
      });

      const { access_token, user_info } = response.data;
      setAuth(access_token, user_info);
      router.replace("/dashboard");
    } catch (err: unknown) {
      if (typeof err === "object" && err !== null && "response" in err) {
        const axiosError = err as { response?: { status?: number; data?: unknown } };
        if (axiosError.response?.status === 401) {
          setErrorMessage("Nama pengguna atau kata sandi tidak cocok.");
        } else if (axiosError.response?.status === 403) {
          setErrorMessage("Akun telah dinonaktifkan. Hubungi administrator SIMRS.");
        } else {
          setErrorMessage(
            extractErrorMessage(err, "Tidak dapat terhubung ke server SIMRS. Periksa koneksi backend.")
          );
        }
      } else {
        setErrorMessage(extractErrorMessage(err, "Terjadi gangguan koneksi saat proses masuk."));
      }
      setIsLoading(false);
    }
  };

  return (
    <div className="h-screen max-h-screen w-full overflow-hidden bg-zinc-950 text-zinc-100 flex flex-col lg:flex-row select-none">
      {/* Sisi Kiri: 50% - Identitas Sistem & Akses Demo Cepat di Bawah */}
      <div className="w-full lg:w-1/2 h-full flex flex-col justify-between p-8 sm:p-10 lg:p-14 relative overflow-hidden bg-zinc-950">
        {/* Subtle Watermark Logo in Background - Digeser sedikit ke kanan dan ke bawah */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute top-[42%] left-[48%] -translate-x-1/2 -translate-y-1/2 w-[420px] h-[420px] opacity-[0.03] filter grayscale contrast-125 overflow-hidden"
        >
          <Image
            src="/img/logo/logo.png"
            alt=""
            fill
            sizes="420px"
            className="object-contain"
            priority
          />
        </div>

        {/* Identitas Branding - Diberikan jarak atas yang proporsional agar seimbang di area tengah */}
        <div className="relative z-10 pt-10 sm:pt-14 lg:pt-20 space-y-6 max-w-lg">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center p-2.5 shadow-2xs">
              <Image
                src="/img/logo/logo.png"
                alt="Logo SIMRS"
                width={36}
                height={36}
                className="w-auto h-auto max-h-8 object-contain"
                priority
              />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-zinc-100">
                SIMRS Enterprise
              </div>
              <div className="text-xs text-zinc-400">
                Hospital Information System
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-zinc-100 leading-tight">
              Sistem Pelayanan Medis Terpadu
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Platform terintegrasi untuk operasional rekam medis elektronik, antrean poliklinik rawat jalan, instalasi farmasi, dan kasir rumah sakit.
            </p>
          </div>
        </div>

        {/* Akses Demo Cepat di Kiri Bawah - Dibuat lebih lebar, tinggi, dan nyaman dibaca */}
        <div className="relative z-10 pb-2">
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-4 sm:p-5 max-w-xl shadow-xs">
            <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-zinc-800/80">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Akses Demo Pengujian
              </span>
              <span className="text-[11px] font-mono text-zinc-500">
                Klik role untuk mengisi akun
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {PRESET_ACCOUNTS.map((preset) => {
                const isActive = username === preset.username;
                return (
                  <button
                    key={preset.username}
                    type="button"
                    onClick={() => handleQuickFill(preset)}
                    className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      isActive
                        ? "border-zinc-500 bg-zinc-800 text-zinc-100 shadow-xs"
                        : "border-zinc-800/80 bg-zinc-950/60 hover:bg-zinc-800/60 text-zinc-300 hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-semibold truncate">
                        {preset.label}
                      </span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-zinc-700 bg-zinc-900 text-zinc-400">
                        {preset.roleBadge}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 leading-tight">
                      {preset.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Sisi Kanan: 50% - Container Login Mandiri Skala Ideal */}
      <div className="w-full lg:w-1/2 h-full flex items-center justify-center p-6 sm:p-10 lg:p-14 relative bg-zinc-950">
        <div className="w-full max-w-[450px] rounded-2xl border border-zinc-800/80 bg-zinc-900/70 p-8 sm:p-10 shadow-2xl backdrop-blur-xs space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-zinc-100">
              Masuk ke Sistem
            </h2>
            <p className="text-sm text-zinc-400">
              Silakan masukkan akun Anda untuk melanjutkan
            </p>
          </div>

          {/* Error Alert */}
          {errorMessage && (
            <div className="p-3.5 rounded-xl border border-rose-900/60 bg-rose-950/40 text-rose-300 text-xs sm:text-sm flex items-start gap-2.5">
              <AlertCircle className="w-4.5 h-4.5 mt-0.5 shrink-0 text-rose-400" />
              <div className="flex-1 leading-relaxed">{errorMessage}</div>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Username Field */}
            <div className="space-y-2">
              <label
                htmlFor="username"
                className="block text-xs sm:text-sm font-medium text-zinc-300"
              >
                Nama Pengguna
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-500">
                  <User className="w-4.5 h-4.5" />
                </div>
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username"
                  className="w-full pl-11 pr-4 py-3 text-sm sm:text-base rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-zinc-400 focus:border-zinc-400 transition-colors"
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="space-y-2">
              <label
                htmlFor="password"
                className="block text-xs sm:text-sm font-medium text-zinc-300"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-500">
                  <Lock className="w-4.5 h-4.5" />
                </div>
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full pl-11 pr-11 py-3 text-sm sm:text-base rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-zinc-400 focus:border-zinc-400 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 py-3 px-4 rounded-xl bg-zinc-100 hover:bg-white active:bg-zinc-200 text-zinc-900 font-semibold text-sm sm:text-base shadow-xs transition-colors duration-150 flex items-center justify-center gap-2.5 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4.5 h-4.5 animate-spin" />
                  <span>Memverifikasi...</span>
                </>
              ) : (
                <span>Masuk</span>
              )}
            </button>
          </form>

          <div className="text-xs text-zinc-500 text-center font-normal pt-1">
            Kendala akses sistem? Hubungi Administrator SIMRS
          </div>
        </div>
      </div>
    </div>
  );
}
