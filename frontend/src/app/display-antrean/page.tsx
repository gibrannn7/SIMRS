"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import Image from "next/image";
import {
  Activity,
  Hospital,
  Megaphone,
  Users,
} from "lucide-react";

interface CallPatientData {
  nomor_antrean: string;
  nama_poli: string;
  ruang: string;
  nama_dokter: string;
}

interface DetailedPoliStatus {
  nama_poli: string;
  kode_awalan: string;
  lokasi: string;
  nama_dokter: string;
  nomor_aktif: string;
  berikutnya: string[];
  total_antrean: number;
}

const DEFAULT_POLI_LIST: DetailedPoliStatus[] = [
  {
    nama_poli: "Poli Kebidanan & Kandungan",
    kode_awalan: "A",
    lokasi: "Lantai 2 - R. 201",
    nama_dokter: "dr. Dian Permata, Sp.OG",
    nomor_aktif: "-",
    berikutnya: [],
    total_antrean: 0,
  },
  {
    nama_poli: "Poli Anak (Pediatri)",
    kode_awalan: "B",
    lokasi: "Lantai 2 - R. 204",
    nama_dokter: "dr. Rizky Pratama, Sp.A",
    nomor_aktif: "-",
    berikutnya: [],
    total_antrean: 0,
  },
  {
    nama_poli: "Poli Umum",
    kode_awalan: "C",
    lokasi: "Lantai 1 - R. 102",
    nama_dokter: "dr. Hendra Setiawan",
    nomor_aktif: "-",
    berikutnya: [],
    total_antrean: 0,
  },
  {
    nama_poli: "Poli Bedah",
    kode_awalan: "D",
    lokasi: "Lantai 1 - R. 105",
    nama_dokter: "dr. Bambang Irawan, Sp.B",
    nomor_aktif: "-",
    berikutnya: [],
    total_antrean: 0,
  },
  {
    nama_poli: "IGD & VK Bersalin 24 Jam",
    kode_awalan: "G",
    lokasi: "Lantai 1 - Ruang IGD",
    nama_dokter: "dr. Anisa Tri Astuti",
    nomor_aktif: "-",
    berikutnya: [],
    total_antrean: 0,
  },
];

export default function DisplayAntreanSmartTV() {
  // Current Active Call State
  const [currentCall, setCurrentCall] = useState<CallPatientData>({
    nomor_antrean: "-",
    nama_poli: "Poli Kebidanan & Kandungan (Obgyn)",
    ruang: "Ruang Periksa 1 (Lantai 2)",
    nama_dokter: "dr. Dian Permata, Sp.OG",
  });

  const [poliStatuses, setPoliStatuses] = useState<DetailedPoliStatus[]>(DEFAULT_POLI_LIST);
  const [activeSlide, setActiveSlide] = useState<1 | 2>(1);
  const [isCallingAnimation, setIsCallingAnimation] = useState(false);
  const [currentTime, setCurrentTime] = useState<string>("");
  const [currentDate, setCurrentDate] = useState<string>("");

  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const lockUntilRef = useRef<number>(0);

  // Realtime Clock
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
      setCurrentDate(
        now.toLocaleDateString("id-ID", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      );
    };

    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  // Transparent Global Audio Unlock
  useEffect(() => {
    const unlockAudio = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        if (audioCtxRef.current.state === "suspended") {
          audioCtxRef.current.resume();
        }
      } catch {
        // Audio unlock handled transparently
      }
    };

    window.addEventListener("click", unlockAudio);
    window.addEventListener("keydown", unlockAudio);
    window.addEventListener("touchstart", unlockAudio);

    return () => {
      window.removeEventListener("click", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      window.removeEventListener("touchstart", unlockAudio);
    };
  }, []);

  // Web Audio API Dual-Tone Chime Synthesis
  const playChime = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        ctx.resume();
      }

      const now = ctx.currentTime;

      // Tone 1: High Note (E5 - 659.25 Hz)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(659.25, now);
      gain1.gain.setValueAtTime(0.3, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.5);

      // Tone 2: Low Note (C5 - 523.25 Hz) after 0.25s
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(523.25, now + 0.25);
      gain2.gain.setValueAtTime(0.3, now + 0.25);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.25);
      osc2.stop(now + 0.9);
    } catch {
      // Audio context might be restricted before gesture
    }
  }, []);

  // Web Speech API Voice Announcement (Bahasa Indonesia)
  const speakCall = useCallback(
    (data: CallPatientData) => {
      if (!("speechSynthesis" in window)) return;

      const queueChars = data.nomor_antrean
        .replace("-", " ")
        .split("")
        .join(" ")
        .replace(/0/g, "kosong ");

      const text = `Nomor antrean ${queueChars}, silakan menuju ke ${data.nama_poli}, di ${data.ruang}`;

      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "id-ID";
      utterance.rate = 0.9;
      utterance.pitch = 1.0;

      playChime();
      setTimeout(() => {
        window.speechSynthesis.speak(utterance);
      }, 850);
    },
    [playChime]
  );

  // Handle Incoming Call Event (Prioritas Realtime)
  const handleCallEvent = useCallback(
    (data: CallPatientData) => {
      // 1. Force slide back to Slide 1 immediately
      setActiveSlide(1);
      // 2. Lock on Slide 1 for at least 15 seconds
      lockUntilRef.current = Date.now() + 15000;

      setCurrentCall(data);
      setIsCallingAnimation(true);
      setTimeout(() => setIsCallingAnimation(false), 8000);

      // 3. Update active number on clinic status
      setPoliStatuses((prev) =>
        prev.map((item) => {
          if (data.nama_poli.toLowerCase().includes(item.nama_poli.toLowerCase())) {
            return { ...item, nomor_aktif: data.nomor_antrean };
          }
          return item;
        })
      );

      // 4. Trigger voice call
      speakCall(data);
    },
    [speakCall]
  );

  // Refresh Clinic Queue Summaries
  const fetchQueueSummary = useCallback(async () => {
    try {
      const baseUrl =
        process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
      const res = await fetch(`${baseUrl}/antrean/hari-ini`, {
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
      });
      if (!res.ok) return;
      const raw = await res.json();
      const list: Array<{
        kode_awalan: string;
        nomor_urut: number;
        nomor_lengkap: string;
        status_panggilan: string;
        nama_poli?: string;
        nama_dokter?: string;
      }> = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];

      setPoliStatuses((prev) =>
        prev.map((poli) => {
          const matching = list.filter((a) => a.kode_awalan === poli.kode_awalan);
          const activeItem = matching.find(
            (a) =>
              a.status_panggilan === "PANGGIL_POLI" ||
              a.status_panggilan === "SEDANG_DILAYANI"
          );
          const waitingItems = matching.filter(
            (a) =>
              a.status_panggilan === "BELUM" ||
              a.status_panggilan === "PANGGIL_LOKET" ||
              a.status_panggilan === "LEWAT"
          );
          const nextTickets = waitingItems
            .sort((a, b) => a.nomor_urut - b.nomor_urut)
            .slice(0, 4)
            .map((a) => a.nomor_lengkap);

          const lastCompleted = matching.filter(
            (a) => a.status_panggilan === "SELESAI"
          );

          return {
            ...poli,
            nomor_aktif: activeItem
              ? activeItem.nomor_lengkap
              : lastCompleted.length > 0
              ? lastCompleted[lastCompleted.length - 1].nomor_lengkap
              : matching[0]?.nomor_lengkap || "-",
            berikutnya: nextTickets,
            total_antrean: waitingItems.length,
            nama_dokter: matching[0]?.nama_dokter || poli.nama_dokter,
          };
        })
      );

      // Default current call if still unset
      if (list.length > 0) {
        const activeAny = list.find(
          (a) =>
            a.status_panggilan === "PANGGIL_POLI" ||
            a.status_panggilan === "SEDANG_DILAYANI"
        );
        if (activeAny) {
          setCurrentCall({
            nomor_antrean: activeAny.nomor_lengkap,
            nama_poli: activeAny.nama_poli || "Poliklinik",
            ruang: "Ruang Pemeriksaan",
            nama_dokter: activeAny.nama_dokter || "Dokter Bertugas",
          });
        }
      }
    } catch {
      // Ignored for temporary network glitches
    }
  }, []);

  // Carousel Rotation (Every 25 seconds)
  useEffect(() => {
    const rotationInterval = setInterval(() => {
      if (Date.now() < lockUntilRef.current) {
        return; // Temporarily locked on Slide 1 after an active call
      }
      setActiveSlide((prev) => (prev === 1 ? 2 : 1));
    }, 25000);

    return () => clearInterval(rotationInterval);
  }, []);

  // WebSocket Connection Lifecycle
  useEffect(() => {
    let reconnectTimeout: NodeJS.Timeout;
    const wsUrl =
      process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000/api/v1/antrean/ws";

    const connectWebSocket = () => {
      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          fetchQueueSummary();
        };

        ws.onmessage = (event) => {
          try {
            const message = JSON.parse(event.data);
            if (message.event === "CALL_PATIENT" && message.data) {
              handleCallEvent(message.data);
              fetchQueueSummary();
            } else if (message.event === "FINISH_PATIENT") {
              fetchQueueSummary();
            }
          } catch {
            // Heartbeat
          }
        };

        ws.onclose = () => {
          reconnectTimeout = setTimeout(connectWebSocket, 4000);
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        reconnectTimeout = setTimeout(connectWebSocket, 5000);
      }
    };

    connectWebSocket();
    fetchQueueSummary();

    return () => {
      clearTimeout(reconnectTimeout);
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [handleCallEvent, fetchQueueSummary]);

  return (
    <div className="h-screen max-h-screen w-screen max-w-screen bg-zinc-50 text-zinc-900 flex flex-col overflow-hidden select-none font-sans">
      {/* Top Header Bar (Clean White Daylight Theme) */}
      <header className="h-20 shrink-0 border-b border-zinc-200 px-8 flex items-center justify-between bg-white shadow-xs">
        {/* Left: Official Hospital Logo & Branding */}
        <div className="flex items-center gap-4">
          <Image
            src="/img/logo/logo.png"
            alt="Logo RSU Ibunda"
            width={48}
            height={48}
            className="h-12 w-auto object-contain shrink-0"
            priority
          />
          <div>
            <h1 className="text-xl font-bold tracking-wide text-zinc-900 leading-tight">
              RSU IBUNDA SERANG
            </h1>
            <p className="text-xs text-zinc-500 font-medium">
              Rumah Sakit Umum Ibu &amp; Anak &bull; Melayani Sepenuh Hati
            </p>
          </div>
        </div>

        {/* Right: Slide Indicator & Realtime Digital Clock */}
        <div className="flex items-center gap-8">
          {/* Subtle Slide Carousel Indicator */}
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-zinc-100 border border-zinc-200">
            <div
              className={`h-2 rounded-full transition-all duration-300 ${
                activeSlide === 1 ? "bg-teal-600 w-6" : "bg-zinc-300 w-2"
              }`}
            />
            <div
              className={`h-2 rounded-full transition-all duration-300 ${
                activeSlide === 2 ? "bg-teal-600 w-6" : "bg-zinc-300 w-2"
              }`}
            />
            <span className="text-[11px] font-mono text-zinc-500 font-medium ml-1">
              Slide {activeSlide}/2
            </span>
          </div>

          {/* Realtime Clock */}
          <div className="text-right font-mono">
            <div className="text-2xl font-bold text-zinc-900 tabular-nums tracking-tight">
              {currentTime || "00:00:00"}{" "}
              <span className="text-xs text-teal-700 font-semibold font-sans">
                WIB
              </span>
            </div>
            <div className="text-xs text-zinc-500 font-sans">{currentDate}</div>
          </div>
        </div>
      </header>

      {/* Main Carousel Stage (Full Viewport, Relative Crossfade) */}
      <main className="flex-1 min-h-0 p-6 overflow-hidden relative">
        {/* SLIDE 1: Panggilan Utama & Antrean Terkini (Hero Focus View) */}
        <div
          className={`absolute inset-0 p-6 transition-opacity duration-700 ease-in-out grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch overflow-hidden ${
            activeSlide === 1
              ? "opacity-100 pointer-events-auto z-10"
              : "opacity-0 pointer-events-none z-0"
          }`}
        >
          {/* LEFT PANEL: Massive Currently Called Ticket (Hero Card 60% / 7 cols) */}
          <div
            className={`lg:col-span-7 rounded-2xl border transition-all duration-300 flex flex-col justify-between p-8 h-full min-h-0 overflow-hidden shadow-xs relative bg-white ${
              isCallingAnimation
                ? "border-teal-500 ring-2 ring-teal-500/20"
                : "border-zinc-200"
            }`}
          >
            {/* Top Call Badge */}
            <div className="flex items-center justify-between shrink-0">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 font-semibold text-xs tracking-wider uppercase">
                <Megaphone className="w-4 h-4 text-teal-700" />
                <span>Panggilan Nomor Antrean</span>
              </div>
              <div className="text-xs font-mono text-zinc-400">
                Ruang Tunggu Poliklinik
              </div>
            </div>

            {/* Massive Number */}
            <div className="text-center my-auto py-4">
              <div className="text-xs font-mono font-semibold tracking-widest text-zinc-400 uppercase mb-2">
                Nomor Antrean Pasien
              </div>
              <div className="text-8xl sm:text-9xl font-black font-mono tracking-tight text-zinc-900 tabular-nums">
                {currentCall.nomor_antrean}
              </div>
            </div>

            {/* Target Clinic & Room Box */}
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-5 space-y-3 shrink-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-mono text-zinc-500 mb-1">
                    Poliklinik Tujuan:
                  </div>
                  <div className="text-xl font-bold text-zinc-900 tracking-tight">
                    {currentCall.nama_poli}
                  </div>
                </div>
                <div className="sm:text-right">
                  <div className="text-xs font-mono text-zinc-500 mb-1">
                    Ruang Pemeriksaan:
                  </div>
                  <div className="text-xl font-bold text-teal-700 tracking-tight">
                    {currentCall.ruang}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-200 flex items-center justify-between">
                <div className="text-xs text-zinc-500">Dokter Bertugas:</div>
                <div className="text-sm font-semibold text-zinc-800">
                  {currentCall.nama_dokter}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: Poliklinik Active List (40% / 5 cols) */}
          <div className="lg:col-span-5 flex flex-col justify-between h-full min-h-0 overflow-hidden space-y-3">
            <div className="flex items-center justify-between pb-1 shrink-0">
              <h2 className="text-xs font-bold tracking-wider text-zinc-700 uppercase flex items-center gap-2">
                <Activity className="w-4 h-4 text-teal-700" />
                Status Pelayanan Poliklinik
              </h2>
              <span className="text-xs font-mono text-zinc-400">
                Pembaruan Otomatis
              </span>
            </div>

            {/* 5 Clinic Rows */}
            <div className="flex-1 min-h-0 flex flex-col justify-between gap-3">
              {poliStatuses.map((item) => (
                <div
                  key={item.kode_awalan}
                  className="rounded-xl border border-zinc-200 bg-white p-4 flex items-center justify-between shadow-xs hover:border-zinc-300 transition-colors"
                >
                  <div className="space-y-1 min-w-0 pr-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-md bg-teal-50 text-teal-800 font-mono font-bold text-xs flex items-center justify-center border border-teal-200 shrink-0">
                        {item.kode_awalan}
                      </span>
                      <div className="font-semibold text-sm text-zinc-900 truncate">
                        {item.nama_poli}
                      </div>
                    </div>
                    <div className="text-xs text-zinc-500 truncate">
                      {item.lokasi}
                    </div>
                  </div>

                  <div className="text-right pl-3 shrink-0">
                    <div className="text-[10px] font-mono text-zinc-400 uppercase font-semibold">
                      Sedang Dilayani
                    </div>
                    <div className="text-3xl font-black font-mono text-teal-700 tabular-nums">
                      {item.nomor_aktif}
                    </div>
                    <div className="text-[11px] text-zinc-500 font-mono">
                      {item.total_antrean} menunggu
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* SLIDE 2: Papan Monitoring Antrean Lengkap Seluruh Poliklinik (Detailed Board View) */}
        <div
          className={`absolute inset-0 p-6 transition-opacity duration-700 ease-in-out flex flex-col justify-between overflow-hidden ${
            activeSlide === 2
              ? "opacity-100 pointer-events-auto z-10"
              : "opacity-0 pointer-events-none z-0"
          }`}
        >
          {/* Section Header */}
          <div className="flex items-center justify-between pb-3 shrink-0 border-b border-zinc-200">
            <div className="flex items-center gap-2.5">
              <Users className="w-5 h-5 text-teal-700" />
              <div>
                <h2 className="text-sm font-bold tracking-wider text-zinc-900 uppercase">
                  Papan Informasi Antrean Seluruh Poliklinik
                </h2>
                <p className="text-xs text-zinc-500">
                  Posisi nomor antrean yang sedang dilayani dan urutan antrean berikutnya
                </p>
              </div>
            </div>
            <span className="text-xs font-mono text-zinc-400">
              Rotasi Tampilan Kios &bull; 25 Detik
            </span>
          </div>

          {/* 5 Poliklinik Column Bays */}
          <div className="flex-1 min-h-0 pt-4 grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 items-stretch overflow-hidden">
            {poliStatuses.map((item) => (
              <div
                key={item.kode_awalan}
                className="rounded-2xl border border-zinc-200 bg-white p-5 flex flex-col justify-between shadow-xs"
              >
                {/* Clinic Header */}
                <div className="space-y-1.5 pb-3 border-b border-zinc-100 shrink-0">
                  <div className="flex items-center justify-between">
                    <span className="w-7 h-7 rounded-lg bg-teal-50 text-teal-800 font-mono font-bold text-sm flex items-center justify-center border border-teal-200">
                      {item.kode_awalan}
                    </span>
                    <span className="text-[11px] font-mono font-medium text-zinc-400 truncate max-w-[130px]">
                      {item.lokasi}
                    </span>
                  </div>
                  <h3 className="font-bold text-sm text-zinc-900 leading-snug line-clamp-2">
                    {item.nama_poli}
                  </h3>
                  <p className="text-[11px] text-zinc-500 truncate">
                    {item.nama_dokter}
                  </p>
                </div>

                {/* Currently Served Big Badge */}
                <div className="my-auto py-3 text-center rounded-xl bg-zinc-50 border border-zinc-100 p-3">
                  <span className="text-[10px] font-mono tracking-wider text-zinc-500 uppercase font-semibold">
                    Sedang Dilayani
                  </span>
                  <div className="text-4xl lg:text-5xl font-black font-mono text-teal-700 tracking-tight my-1 tabular-nums">
                    {item.nomor_aktif}
                  </div>
                  <span className="text-[11px] text-zinc-400 font-mono">
                    Ruang Periksa
                  </span>
                </div>

                {/* Next Waiting Queues */}
                <div className="pt-3 border-t border-zinc-100 space-y-2 shrink-0">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-zinc-700">
                      Antrean Berikutnya
                    </span>
                    <span className="font-mono text-[11px] text-teal-700 font-semibold">
                      {item.total_antrean} menunggu
                    </span>
                  </div>

                  {item.berikutnya.length > 0 ? (
                    <div className="grid grid-cols-2 gap-1.5">
                      {item.berikutnya.map((num) => (
                        <div
                          key={num}
                          className="py-1.5 px-2 rounded-lg bg-zinc-100 border border-zinc-200 text-center font-mono font-bold text-xs text-zinc-800 tabular-nums"
                        >
                          {num}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-2.5 text-center text-zinc-400 text-xs font-mono">
                      Tidak ada antrean tunggu
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Bottom Running Ticker */}
      <footer className="h-10 border-t border-zinc-200 bg-zinc-900 text-zinc-100 flex items-center overflow-hidden shrink-0">
        <div className="px-4 h-full bg-teal-600 text-white font-semibold text-xs flex items-center gap-1.5 uppercase tracking-wider shrink-0 z-10">
          <Hospital className="w-3.5 h-3.5" />
          <span>Informasi Pasien</span>
        </div>
        <div className="flex-1 overflow-hidden whitespace-nowrap">
          <div className="inline-block animate-marquee text-xs font-medium text-zinc-200 pl-4">
            Selamat datang di RSU Ibunda Serang. Mohon tertib memperhatikan nomor panggilan antrean pada layar Smart TV ini. Pasien darurat / kegawatdaruratan obgyn segera melapor ke loket IGD &amp; VK Bersalin 24 Jam. Seluruh data rekam medis telah terintegrasi dengan SATUSEHAT Kemenkes RI.
          </div>
        </div>
      </footer>
    </div>
  );
}
