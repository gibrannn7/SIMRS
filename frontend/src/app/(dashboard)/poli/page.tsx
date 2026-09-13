"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Baby,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileHeart,
  HeartPulse,
  History,
  Loader2,
  Pill,
  Plus,
  Search,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";
import { extractErrorMessage } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";

interface QueuePatient {
  id: number;
  kunjungan_id: number;
  nomor_lengkap: string;
  kode_awalan: string;
  nomor_urut: number;
  status_panggilan: string;
  pasien_id: number;
  nama_pasien: string;
  nomor_rm: string;
  nama_poli: string;
  nama_dokter: string;
}

interface TimelineItem {
  kunjungan_id: number;
  nomor_registrasi: string;
  waktu_kunjungan: string;
  nama_poli: string;
  nama_dokter: string;
  diagnosis_icd10_primer?: string | null;
  keluhan_utama?: string | null;
  catatan_klinis?: string | null;
  partograf_data?: {
    pembukaan_serviks_cm?: number;
    penurunan_kepala?: string;
    djj_bpm?: number;
    kontraksi_frekuensi?: number;
    kontraksi_durasi_detik?: number;
  } | null;
}

interface ResepItemDraft {
  nama_obat: string;
  bentuk_sediaan: "TABLET" | "SIRUP" | "INJEKSI" | "SALEP" | "KAPSUL";
  jumlah: number;
  aturan_pakai: string;
  iterasi: number;
}

export default function PoliklinikPage() {
  const { user } = useAuthStore();

  // Active Queue State
  const [patients, setPatients] = useState<QueuePatient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<QueuePatient | null>(null);
  const [searchQueue, setSearchQueue] = useState("");
  const [isLoadingQueue, setIsLoadingQueue] = useState(true);

  // Active Tab
  const [activeTab, setActiveTab] = useState<"triage" | "soap" | "resep" | "riwayat">("triage");

  // Tab 1: Triage State
  const [sistole, setSistole] = useState<number | "">("");
  const [diastole, setDiastole] = useState<number | "">("");
  const [suhu, setSuhu] = useState<number | "">("");
  const [nadi, setNadi] = useState<number | "">("");
  const [pernapasan, setPernapasan] = useState<number | "">("");
  const [beratBadan, setBeratBadan] = useState<number | "">("");
  const [tinggiBadan, setTinggiBadan] = useState<number | "">("");
  const [keluhanTriage, setKeluhanTriage] = useState("");
  const [isSubmittingTriage, setIsSubmittingTriage] = useState(false);
  const [triageFeedback, setTriageFeedback] = useState<string | null>(null);

  // Tab 2: SOAP Asesmen State
  const [keluhanUtama, setKeluhanUtama] = useState("");
  const [riwayatPenyakit, setRiwayatPenyakit] = useState("");
  const [diagnosisPrimer, setDiagnosisPrimer] = useState("");
  const [diagnosisSekunderInput, setDiagnosisSekunderInput] = useState("");
  const [diagnosisSekunderList, setDiagnosisSekunderList] = useState<string[]>([]);
  const [tindakanIcd9Input, setTindakanIcd9Input] = useState("");
  const [tindakanIcd9List, setTindakanIcd9List] = useState<string[]>([]);
  const [catatanKlinis, setCatatanKlinis] = useState("");

  // Partograf Obgyn State
  const [showPartograf, setShowPartograf] = useState(false);
  const [pembukaanCm, setPembukaanCm] = useState<number | "">("");
  const [penurunanKepala, setPenurunanKepala] = useState("3/5");
  const [djjBpm, setDjjBpm] = useState<number | "">("");
  const [kontraksiFrekuensi, setKontraksiFrekuensi] = useState<number | "">("");
  const [kontraksiDurasi, setKontraksiDurasi] = useState<number | "">("");

  const [isSubmittingSoap, setIsSubmittingSoap] = useState(false);
  const [soapFeedback, setSoapFeedback] = useState<string | null>(null);

  // Tab 3: E-Resep State
  const [resepItems, setResepItems] = useState<ResepItemDraft[]>([
    {
      nama_obat: "Amoxicillin 500 mg",
      bentuk_sediaan: "TABLET",
      jumlah: 15,
      aturan_pakai: "3x1 tablet sesudah makan",
      iterasi: 0,
    },
  ]);
  const [isSubmittingResep, setIsSubmittingResep] = useState(false);
  const [resepFeedback, setResepFeedback] = useState<string | null>(null);

  // Tab 4: Riwayat Timeline State
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [isLoadingTimeline, setIsLoadingTimeline] = useState(false);

  // Fetch Clinic Queue
  const fetchQueue = useCallback(async () => {
    try {
      const res = await api.get("/antrean/hari-ini");
      const rawData = Array.isArray(res.data) ? res.data : res.data.data || [];
      const parsed: QueuePatient[] = rawData.map(
        (item: {
          id: number;
          kunjungan_id: number;
          nomor_lengkap: string;
          kode_awalan: string;
          nomor_urut: number;
          status_panggilan: string;
          pasien?: { id?: number; nama_pasien?: string; nomor_rm?: string };
          pasien_id?: number;
          nama_pasien?: string;
          nomor_rm?: string;
          poli?: { nama_poli?: string };
          nama_poli?: string;
          dokter?: { nama_dokter?: string };
          nama_dokter?: string;
        }) => ({
          id: item.id,
          kunjungan_id: item.kunjungan_id,
          nomor_lengkap: item.nomor_lengkap,
          kode_awalan: item.kode_awalan,
          nomor_urut: item.nomor_urut,
          status_panggilan: item.status_panggilan,
          pasien_id: item.pasien?.id || item.pasien_id || 1,
          nama_pasien: item.pasien?.nama_pasien || item.nama_pasien || "-",
          nomor_rm: item.pasien?.nomor_rm || item.nomor_rm || "-",
          nama_poli: item.poli?.nama_poli || item.nama_poli || "-",
          nama_dokter: item.dokter?.nama_dokter || item.nama_dokter || "-",
        })
      );

      setPatients(parsed);
      if (!selectedPatient && parsed.length > 0) {
        setSelectedPatient(parsed[0]);
      }
    } catch {
      // Handled silently
    } finally {
      setIsLoadingQueue(false);
    }
  }, [selectedPatient]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  // Auto calculate BMI
  const calculateBmi = () => {
    if (!beratBadan || !tinggiBadan) return null;
    const heightM = Number(tinggiBadan) / 100;
    const val = Number(beratBadan) / (heightM * heightM);
    return Math.round(val * 10) / 10;
  };

  const bmiValue = calculateBmi();
  const getBmiCategory = (bmi: number) => {
    if (bmi < 18.5) return { label: "Underweight / Kurus", color: "text-amber-600 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800" };
    if (bmi <= 24.9) return { label: "Normal", color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800" };
    if (bmi <= 29.9) return { label: "Overweight / Berlebih", color: "text-amber-600 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800" };
    return { label: "Obesitas", color: "text-rose-600 bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800" };
  };

  // Fetch Patient History
  const fetchPatientTimeline = useCallback(async (pasienId: number) => {
    setIsLoadingTimeline(true);
    try {
      const res = await api.get(`/rekam-medis/riwayat/${pasienId}`);
      setTimeline(res.data || []);
    } catch {
      setTimeline([]);
    } finally {
      setIsLoadingTimeline(false);
    }
  }, []);

  useEffect(() => {
    if (selectedPatient) {
      fetchPatientTimeline(selectedPatient.pasien_id);
    }
  }, [selectedPatient, fetchPatientTimeline]);

  // Submit Triage
  const handleSubmitTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) return;
    setIsSubmittingTriage(true);
    setTriageFeedback(null);

    try {
      await api.post(`/rekam-medis/${selectedPatient.kunjungan_id}/triage`, {
        keluhan_utama: keluhanTriage.trim() || undefined,
        sistole: sistole !== "" ? Number(sistole) : undefined,
        diastole: diastole !== "" ? Number(diastole) : undefined,
        suhu_tubuh: suhu !== "" ? Number(suhu) : undefined,
        nadi: nadi !== "" ? Number(nadi) : undefined,
        pernapasan: pernapasan !== "" ? Number(pernapasan) : undefined,
        berat_badan: beratBadan !== "" ? Number(beratBadan) : undefined,
        tinggi_badan: tinggiBadan !== "" ? Number(tinggiBadan) : undefined,
      });

      setTriageFeedback("Tanda vital triase berhasil disimpan & terenkripsi ke dalam RME.");
      setTimeout(() => setTriageFeedback(null), 4000);
      fetchQueue();
    } catch (err: unknown) {
      alert(extractErrorMessage(err, "Gagal menyimpan data triase."));
    } finally {
      setIsSubmittingTriage(false);
    }
  };

  // Add Secondary Diagnosis Tag
  const handleAddDiagnosisSekunder = () => {
    if (diagnosisSekunderInput.trim() && !diagnosisSekunderList.includes(diagnosisSekunderInput.trim())) {
      setDiagnosisSekunderList([...diagnosisSekunderList, diagnosisSekunderInput.trim()]);
      setDiagnosisSekunderInput("");
    }
  };

  // Add Procedure Tag
  const handleAddTindakanIcd9 = () => {
    if (tindakanIcd9Input.trim() && !tindakanIcd9List.includes(tindakanIcd9Input.trim())) {
      setTindakanIcd9List([...tindakanIcd9List, tindakanIcd9Input.trim()]);
      setTindakanIcd9Input("");
    }
  };

  // Submit SOAP Asesmen
  const handleSubmitSoap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) return;
    if (!diagnosisPrimer.trim()) {
      alert("Diagnosis primer ICD-10 wajib diisi oleh dokter pemeriksa.");
      return;
    }

    setIsSubmittingSoap(true);
    setSoapFeedback(null);

    try {
      const partografPayload = showPartograf
        ? {
            pembukaan_serviks_cm: pembukaanCm !== "" ? Number(pembukaanCm) : undefined,
            penurunan_kepala: penurunanKepala,
            djj_bpm: djjBpm !== "" ? Number(djjBpm) : undefined,
            kontraksi_frekuensi: kontraksiFrekuensi !== "" ? Number(kontraksiFrekuensi) : undefined,
            kontraksi_durasi_detik: kontraksiDurasi !== "" ? Number(kontraksiDurasi) : undefined,
          }
        : null;

      await api.post(`/rekam-medis/${selectedPatient.kunjungan_id}/asesmen`, {
        keluhan_utama: keluhanUtama.trim() || "Pemeriksaan poliklinik",
        riwayat_penyakit: riwayatPenyakit.trim() || undefined,
        diagnosis_icd10_primer: diagnosisPrimer.trim(),
        diagnosis_icd10_sekunder: diagnosisSekunderList.length > 0 ? diagnosisSekunderList : undefined,
        tindakan_icd9: tindakanIcd9List.length > 0 ? tindakanIcd9List : undefined,
        catatan_klinis: catatanKlinis.trim() || undefined,
        partograf_data: partografPayload,
      });

      setSoapFeedback("Asesmen medis SOAP dokter dan parameter partograf berhasil disimpan.");
      setTimeout(() => setSoapFeedback(null), 4000);
      fetchPatientTimeline(selectedPatient.pasien_id);
      fetchQueue();
    } catch (err: unknown) {
      alert(extractErrorMessage(err, "Gagal menyimpan asesmen SOAP."));
    } finally {
      setIsSubmittingSoap(false);
    }
  };

  // Resep Items Management
  const handleAddResepRow = () => {
    setResepItems([
      ...resepItems,
      {
        nama_obat: "",
        bentuk_sediaan: "TABLET",
        jumlah: 10,
        aturan_pakai: "3x1 tablet",
        iterasi: 0,
      },
    ]);
  };

  const handleRemoveResepRow = (idx: number) => {
    setResepItems(resepItems.filter((_, i) => i !== idx));
  };

  const handleUpdateResepRow = <K extends keyof ResepItemDraft>(
    idx: number,
    field: K,
    val: ResepItemDraft[K]
  ) => {
    const updated = [...resepItems];
    updated[idx][field] = val;
    setResepItems(updated);
  };

  // Submit E-Resep
  const handleSubmitResep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) return;
    if (resepItems.length === 0) {
      alert("Tambahkan minimal 1 item obat.");
      return;
    }

    setIsSubmittingResep(true);
    setResepFeedback(null);

    try {
      const res = await api.post(`/rekam-medis/${selectedPatient.kunjungan_id}/resep`, {
        items: resepItems,
      });

      setResepFeedback(`E-Resep berhasil diterbitkan dengan Nomor: ${res.data.nomor_resep}. Pasien dialihkan ke Farmasi.`);
      setTimeout(() => setResepFeedback(null), 5000);
      fetchQueue();
    } catch (err: unknown) {
      alert(extractErrorMessage(err, "Gagal menerbitkan e-resep."));
    } finally {
      setIsSubmittingResep(false);
    }
  };

  // Filter queue list
  const filteredQueue = patients.filter((p) => {
    const q = searchQueue.toLowerCase().trim();
    return !q || p.nomor_lengkap.toLowerCase().includes(q) || p.nama_pasien.toLowerCase().includes(q) || p.nomor_rm.toLowerCase().includes(q);
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Stasiun Kerja Poliklinik &amp; Rekam Medis (RME)
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Pelayanan triase perawat, asesmen medis SOAP, partograf obgyn, e-resep, dan riwayat klinis pasien.
            {user && <span className="ml-1 text-teal-600 dark:text-teal-400 font-medium font-mono text-[11px]">• Petugas: {user.nama_lengkap}</span>}
          </p>
        </div>

        {/* Selected Patient Mini Badge */}
        {selectedPatient && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 text-xs">
            <span className="font-mono font-bold text-teal-700 dark:text-teal-300 text-sm">
              {selectedPatient.nomor_lengkap}
            </span>
            <span className="text-zinc-400">&bull;</span>
            <span className="font-semibold text-zinc-800 dark:text-zinc-200">{selectedPatient.nama_pasien}</span>
            <span className="text-zinc-400 font-mono">({selectedPatient.nomor_rm})</span>
          </div>
        )}
      </div>

      {/* Main Grid: Left Patient Queue (3.5 cols) vs Right Clinical Tabs (8.5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Antrean Pasien Hari Ini */}
        <div className="lg:col-span-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Antrean Pasien Poliklinik</span>
            </div>
            <span className="text-[11px] font-mono text-zinc-500">{filteredQueue.length} Pasien</span>
          </div>

          {/* Quick Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-zinc-400" />
            <input
              type="text"
              value={searchQueue}
              onChange={(e) => setSearchQueue(e.target.value)}
              placeholder="Cari pasien / No RM..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          {/* Patient Queue Cards List */}
          <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
            {isLoadingQueue ? (
              <div className="p-8 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Memuat antrean...</span>
              </div>
            ) : filteredQueue.length > 0 ? (
              filteredQueue.map((p) => {
                const isSelected = selectedPatient?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPatient(p)}
                    className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? "border-teal-500 dark:border-teal-600 bg-teal-50/50 dark:bg-teal-950/40 shadow-xs"
                        : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-300 dark:hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-extrabold font-mono text-sm text-teal-700 dark:text-teal-400 tabular-nums">
                        {p.nomor_lengkap}
                      </span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                        {p.status_panggilan}
                      </span>
                    </div>
                    <div className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">
                      {p.nama_pasien}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                      <span className="font-mono">RM: {p.nomor_rm}</span>
                      <span className="truncate max-w-[130px]">{p.nama_poli}</span>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="p-6 text-center text-xs text-zinc-400">
                Tidak ada pasien aktif dalam antrean.
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Clinical Workstation Tabs */}
        <div className="lg:col-span-8 space-y-4">
          {selectedPatient ? (
            <>
              {/* Patient Banner */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-teal-600 text-white flex items-center justify-center font-bold text-sm">
                    {selectedPatient.nama_pasien.charAt(0)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                        {selectedPatient.nama_pasien}
                      </span>
                      <span className="text-xs font-mono font-semibold text-teal-600 dark:text-teal-400">
                        [{selectedPatient.nomor_rm}]
                      </span>
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">
                      Tujuan: {selectedPatient.nama_poli} &bull; Dokter: {selectedPatient.nama_dokter}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono px-2.5 py-1 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                    Tiket: {selectedPatient.nomor_lengkap}
                  </span>
                </div>
              </div>

              {/* Tabs Header */}
              <div className="flex items-center gap-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("triage")}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer ${
                    activeTab === "triage"
                      ? "bg-teal-600 text-white shadow-xs"
                      : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  }`}
                >
                  <HeartPulse className="w-3.5 h-3.5" />
                  <span>1. Triase & Tanda Vital</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("soap")}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer ${
                    activeTab === "soap"
                      ? "bg-teal-600 text-white shadow-xs"
                      : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  }`}
                >
                  <FileHeart className="w-3.5 h-3.5" />
                  <span>2. Asesmen Medis SOAP</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("resep")}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer ${
                    activeTab === "resep"
                      ? "bg-teal-600 text-white shadow-xs"
                      : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  }`}
                >
                  <Pill className="w-3.5 h-3.5" />
                  <span>3. E-Resep Obat</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("riwayat")}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer ${
                    activeTab === "riwayat"
                      ? "bg-teal-600 text-white shadow-xs"
                      : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>4. Riwayat Pasien ({timeline.length})</span>
                </button>
              </div>

              {/* TAB 1: TRIASE PERAWAT & TANDA VITAL */}
              {activeTab === "triage" && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                      <HeartPulse className="w-4 h-4 text-teal-600" />
                      Pemeriksaan Tanda Vital & Triage Awal
                    </div>
                    <span className="text-[11px] text-zinc-500 font-mono">Perawat / Bidan</span>
                  </div>

                  {triageFeedback && (
                    <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2 border border-emerald-200 dark:border-emerald-800">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{triageFeedback}</span>
                    </div>
                  )}

                  <form onSubmit={handleSubmitTriage} className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {/* Sistole */}
                      <div className="space-y-1">
                        <label className="block text-xs text-zinc-600 dark:text-zinc-400 font-medium">
                          Sistole (mmHg)
                        </label>
                        <input
                          type="number"
                          placeholder="120"
                          value={sistole}
                          onChange={(e) => setSistole(e.target.value ? Number(e.target.value) : "")}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </div>

                      {/* Diastole */}
                      <div className="space-y-1">
                        <label className="block text-xs text-zinc-600 dark:text-zinc-400 font-medium">
                          Diastole (mmHg)
                        </label>
                        <input
                          type="number"
                          placeholder="80"
                          value={diastole}
                          onChange={(e) => setDiastole(e.target.value ? Number(e.target.value) : "")}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </div>

                      {/* Suhu Tubuh */}
                      <div className="space-y-1">
                        <label className="block text-xs text-zinc-600 dark:text-zinc-400 font-medium">
                          Suhu Tubuh (&deg;C)
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          placeholder="36.5"
                          value={suhu}
                          onChange={(e) => setSuhu(e.target.value ? Number(e.target.value) : "")}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </div>

                      {/* Nadi */}
                      <div className="space-y-1">
                        <label className="block text-xs text-zinc-600 dark:text-zinc-400 font-medium">
                          Denyut Nadi (bpm)
                        </label>
                        <input
                          type="number"
                          placeholder="80"
                          value={nadi}
                          onChange={(e) => setNadi(e.target.value ? Number(e.target.value) : "")}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </div>

                      {/* Pernapasan */}
                      <div className="space-y-1">
                        <label className="block text-xs text-zinc-600 dark:text-zinc-400 font-medium">
                          Laju Napas (/mnt)
                        </label>
                        <input
                          type="number"
                          placeholder="20"
                          value={pernapasan}
                          onChange={(e) => setPernapasan(e.target.value ? Number(e.target.value) : "")}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </div>

                      {/* Berat Badan */}
                      <div className="space-y-1">
                        <label className="block text-xs text-zinc-600 dark:text-zinc-400 font-medium">
                          Berat Badan (kg)
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          placeholder="60.0"
                          value={beratBadan}
                          onChange={(e) => setBeratBadan(e.target.value ? Number(e.target.value) : "")}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </div>

                      {/* Tinggi Badan */}
                      <div className="space-y-1">
                        <label className="block text-xs text-zinc-600 dark:text-zinc-400 font-medium">
                          Tinggi Badan (cm)
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          placeholder="165.0"
                          value={tinggiBadan}
                          onChange={(e) => setTinggiBadan(e.target.value ? Number(e.target.value) : "")}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </div>

                      {/* BMI Calculation Badge */}
                      <div className="space-y-1">
                        <label className="block text-xs text-zinc-600 dark:text-zinc-400 font-medium">
                          Indeks Massa Tubuh
                        </label>
                        <div className="h-9 px-3 flex items-center justify-between rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
                          <span className="font-mono font-bold text-xs text-zinc-900 dark:text-zinc-100">
                            {bmiValue !== null ? bmiValue : "-"}
                          </span>
                          {bmiValue !== null && (
                            <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${getBmiCategory(bmiValue).color}`}>
                              {getBmiCategory(bmiValue).label}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Keluhan Triage */}
                    <div className="space-y-1">
                      <label className="block text-xs text-zinc-600 dark:text-zinc-400 font-medium">
                        Keluhan Saat Triase
                      </label>
                      <input
                        type="text"
                        value={keluhanTriage}
                        onChange={(e) => setKeluhanTriage(e.target.value)}
                        placeholder="Keluhan awal yang disampaikan pasien ke perawat..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={isSubmittingTriage}
                        className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {isSubmittingTriage ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Menyimpan Triase...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Simpan Triase & Alihkan ke Dokter</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* TAB 2: ASESMEN MEDIS SOAP & PARTOGRAF */}
              {activeTab === "soap" && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                      <FileHeart className="w-4 h-4 text-teal-600" />
                      Asesmen Medis SOAP & Diagnosis ICD-10
                    </div>
                    <span className="text-[11px] text-zinc-500 font-mono">Dokter Pemeriksa</span>
                  </div>

                  {soapFeedback && (
                    <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2 border border-emerald-200 dark:border-emerald-800">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{soapFeedback}</span>
                    </div>
                  )}

                  <form onSubmit={handleSubmitSoap} className="space-y-4">
                    {/* S: Subjective */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="block text-xs text-zinc-700 dark:text-zinc-300 font-medium">
                          [S] Keluhan Utama <span className="text-rose-500">*</span>
                        </label>
                        <textarea
                          rows={2}
                          required
                          value={keluhanUtama}
                          onChange={(e) => setKeluhanUtama(e.target.value)}
                          placeholder="Mules teratur sejak pukul 03.00, keluar lendir darah..."
                          className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="block text-xs text-zinc-700 dark:text-zinc-300 font-medium">
                          [S] Riwayat Penyakit Sekarang & Terdahulu
                        </label>
                        <textarea
                          rows={2}
                          value={riwayatPenyakit}
                          onChange={(e) => setRiwayatPenyakit(e.target.value)}
                          placeholder="G2P1A0 hamil 39 minggu, riwayat persalinan spontan..."
                          className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </div>
                    </div>

                    {/* A: Diagnosis ICD-10 Primer */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="block text-xs text-zinc-700 dark:text-zinc-300 font-medium">
                          [A] Diagnosis Primer ICD-10 <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="O80.0 (Spontaneous delivery)"
                          value={diagnosisPrimer}
                          onChange={(e) => setDiagnosisPrimer(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono uppercase focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </div>

                      {/* Diagnosis Sekunder */}
                      <div className="sm:col-span-2 space-y-1">
                        <label className="block text-xs text-zinc-700 dark:text-zinc-300 font-medium">
                          [A] Diagnosis Sekunder ICD-10 (Opsional)
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Z37.0 / Tambah kode..."
                            value={diagnosisSekunderInput}
                            onChange={(e) => setDiagnosisSekunderInput(e.target.value)}
                            className="flex-1 px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono uppercase focus:outline-none focus:ring-1 focus:ring-teal-500"
                          />
                          <button
                            type="button"
                            onClick={handleAddDiagnosisSekunder}
                            className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                          >
                            + Tambah
                          </button>
                        </div>
                        {diagnosisSekunderList.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {diagnosisSekunderList.map((tag, i) => (
                              <span
                                key={i}
                                className="inline-flex items-center gap-1 font-mono text-[11px] bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 px-2 py-0.5 rounded border border-zinc-300 dark:border-zinc-700"
                              >
                                {tag}
                                <button
                                  type="button"
                                  onClick={() => setDiagnosisSekunderList(diagnosisSekunderList.filter((_, idx) => idx !== i))}
                                  className="text-zinc-400 hover:text-rose-500"
                                >
                                  &times;
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Tindakan ICD-9 CM */}
                    <div className="space-y-1">
                      <label className="block text-xs text-zinc-700 dark:text-zinc-300 font-medium">
                        Tindakan / Prosedur Medis ICD-9 CM
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="73.59 (Manual assisted delivery)..."
                          value={tindakanIcd9Input}
                          onChange={(e) => setTindakanIcd9Input(e.target.value)}
                          className="flex-1 px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                        <button
                          type="button"
                          onClick={handleAddTindakanIcd9}
                          className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                        >
                          + Tambah
                        </button>
                      </div>
                      {tindakanIcd9List.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {tindakanIcd9List.map((tag, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 font-mono text-[11px] bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 px-2 py-0.5 rounded border border-teal-200 dark:border-teal-800"
                            >
                              {tag}
                              <button
                                type="button"
                                onClick={() => setTindakanIcd9List(tindakanIcd9List.filter((_, idx) => idx !== i))}
                                className="text-teal-400 hover:text-rose-500"
                              >
                                &times;
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* P: Plan / Catatan Klinis */}
                    <div className="space-y-1">
                      <label className="block text-xs text-zinc-700 dark:text-zinc-300 font-medium">
                        [P] Catatan Klinis / Rencana Penatalaksanaan
                      </label>
                      <textarea
                        rows={2}
                        value={catatanKlinis}
                        onChange={(e) => setCatatanKlinis(e.target.value)}
                        placeholder="Observasi kemajuan persalinan fase aktif, monitoring DJJ tiap 30 menit..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                    </div>

                    {/* Collapsible Partograf Section (Khusus Obgyn) */}
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 p-4 space-y-3">
                      <button
                        type="button"
                        onClick={() => setShowPartograf(!showPartograf)}
                        className="w-full flex items-center justify-between text-xs font-semibold text-zinc-800 dark:text-zinc-200 cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <Baby className="w-4 h-4 text-teal-600" />
                          <span>Parameter Partograf Persalinan (Khusus Maternal / Obgyn)</span>
                        </div>
                        {showPartograf ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>

                      {showPartograf && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800 animate-in fade-in">
                          <div className="space-y-1">
                            <label className="block text-[11px] text-zinc-600 dark:text-zinc-400">
                              Pembukaan Serviks (cm)
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              min="0"
                              max="10"
                              placeholder="6"
                              value={pembukaanCm}
                              onChange={(e) => setPembukaanCm(e.target.value ? Number(e.target.value) : "")}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-teal-500"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] text-zinc-600 dark:text-zinc-400">
                              Penurunan Kepala (0-5)
                            </label>
                            <select
                              value={penurunanKepala}
                              onChange={(e) => setPenurunanKepala(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 focus:outline-none focus:ring-1 focus:ring-teal-500"
                            >
                              <option value="5/5">5/5 (Floating)</option>
                              <option value="4/5">4/5</option>
                              <option value="3/5">3/5 (Station 0)</option>
                              <option value="2/5">2/5</option>
                              <option value="1/5">1/5</option>
                              <option value="0/5">0/5 (Crowing)</option>
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] text-zinc-600 dark:text-zinc-400">
                              DJJ Janin (bpm)
                            </label>
                            <input
                              type="number"
                              placeholder="140"
                              value={djjBpm}
                              onChange={(e) => setDjjBpm(e.target.value ? Number(e.target.value) : "")}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-teal-500"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] text-zinc-600 dark:text-zinc-400">
                              Kontraksi (/10 mnt &amp; dtk)
                            </label>
                            <div className="flex gap-1.5">
                              <input
                                type="number"
                                placeholder="3x"
                                value={kontraksiFrekuensi}
                                onChange={(e) => setKontraksiFrekuensi(e.target.value ? Number(e.target.value) : "")}
                                className="w-1/2 px-2 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono tabular-nums"
                              />
                              <input
                                type="number"
                                placeholder="40s"
                                value={kontraksiDurasi}
                                onChange={(e) => setKontraksiDurasi(e.target.value ? Number(e.target.value) : "")}
                                className="w-1/2 px-2 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono tabular-nums"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={isSubmittingSoap}
                        className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {isSubmittingSoap ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Menyimpan Asesmen...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Simpan Asesmen SOAP Dokter</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* TAB 3: E-RESEP OBAT */}
              {activeTab === "resep" && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                      <Pill className="w-4 h-4 text-teal-600" />
                      Peresepan Obat Elektronik (E-Resep)
                    </div>
                    <button
                      type="button"
                      onClick={handleAddResepRow}
                      className="px-2.5 py-1 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-xs font-medium flex items-center gap-1 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Tambah Obat</span>
                    </button>
                  </div>

                  {resepFeedback && (
                    <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2 border border-emerald-200 dark:border-emerald-800">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{resepFeedback}</span>
                    </div>
                  )}

                  <form onSubmit={handleSubmitResep} className="space-y-4">
                    <div className="space-y-2.5">
                      {resepItems.map((item, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/30 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                        >
                          <div className="sm:col-span-5 space-y-1">
                            <label className="block text-[11px] text-zinc-500 font-medium">Nama Sediaan Obat</label>
                            <input
                              type="text"
                              required
                              placeholder="Contoh: Amoxicillin 500 mg"
                              value={item.nama_obat}
                              onChange={(e) => handleUpdateResepRow(idx, "nama_obat", e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                            />
                          </div>

                          <div className="sm:col-span-2 space-y-1">
                            <label className="block text-[11px] text-zinc-500 font-medium">Bentuk</label>
                            <select
                              value={item.bentuk_sediaan}
                              onChange={(e) =>
                                handleUpdateResepRow(
                                  idx,
                                  "bentuk_sediaan",
                                  e.target.value as "TABLET" | "SIRUP" | "INJEKSI" | "SALEP" | "KAPSUL"
                                )
                              }
                              className="w-full px-2 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                            >
                              <option value="TABLET">TABLET</option>
                              <option value="SIRUP">SIRUP</option>
                              <option value="INJEKSI">INJEKSI</option>
                              <option value="SALEP">SALEP</option>
                              <option value="KAPSUL">KAPSUL</option>
                            </select>
                          </div>

                          <div className="sm:col-span-1 space-y-1">
                            <label className="block text-[11px] text-zinc-500 font-medium">Jml</label>
                            <input
                              type="number"
                              min="1"
                              required
                              value={item.jumlah}
                              onChange={(e) => handleUpdateResepRow(idx, "jumlah", Number(e.target.value))}
                              className="w-full px-2 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono tabular-nums text-center"
                            />
                          </div>

                          <div className="sm:col-span-3 space-y-1">
                            <label className="block text-[11px] text-zinc-500 font-medium">Aturan Pakai</label>
                            <input
                              type="text"
                              required
                              placeholder="3x1 sesudah makan"
                              value={item.aturan_pakai}
                              onChange={(e) => handleUpdateResepRow(idx, "aturan_pakai", e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                            />
                          </div>

                          <div className="sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => handleRemoveResepRow(idx)}
                              disabled={resepItems.length === 1}
                              className="p-2 rounded-lg text-rose-600/70 dark:text-rose-400/70 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-500/10 disabled:opacity-30 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={isSubmittingResep}
                        className="px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium text-xs shadow-xs transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {isSubmittingResep ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Menerbitkan Resep...</span>
                          </>
                        ) : (
                          <>
                            <Pill className="w-3.5 h-3.5" />
                            <span>Terbitkan E-Resep ke Farmasi</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* TAB 4: RIWAYAT REKAM MEDIS LAMPAU */}
              {activeTab === "riwayat" && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                      <History className="w-4 h-4 text-teal-600" />
                      Kronologi Riwayat Kunjungan &amp; RME Pasien
                    </div>
                    <span className="text-[11px] font-mono text-zinc-500">
                      Pasien ID: {selectedPatient.pasien_id}
                    </span>
                  </div>

                  {isLoadingTimeline ? (
                    <div className="p-8 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Mengambil riwayat rekam medis...</span>
                    </div>
                  ) : timeline.length > 0 ? (
                    <div className="relative pl-6 space-y-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-zinc-200 dark:before:bg-zinc-800">
                      {timeline.map((item, idx) => (
                        <div key={idx} className="relative space-y-1.5">
                          {/* Dot indicator */}
                          <div className="absolute -left-6 top-1 w-2.5 h-2.5 rounded-full bg-teal-600 ring-4 ring-white dark:ring-zinc-900" />

                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {item.nama_poli} &bull; {item.nama_dokter}
                            </span>
                            <span className="font-mono text-zinc-400 tabular-nums">
                              {new Date(item.waktu_kunjungan).toLocaleDateString("id-ID", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </span>
                          </div>

                          <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40 text-xs space-y-1.5">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] uppercase font-mono text-zinc-500">Diagnosa Primer:</span>
                              <span className="font-mono font-bold text-teal-700 dark:text-teal-400">
                                {item.diagnosis_icd10_primer || "-"}
                              </span>
                            </div>
                            {item.keluhan_utama && (
                              <div className="text-zinc-600 dark:text-zinc-300">
                                <span className="font-medium text-zinc-500">Keluhan:</span> {item.keluhan_utama}
                              </div>
                            )}
                            {item.catatan_klinis && (
                              <div className="text-zinc-600 dark:text-zinc-300">
                                <span className="font-medium text-zinc-500">Catatan:</span> {item.catatan_klinis}
                              </div>
                            )}
                            {item.partograf_data && (
                              <div className="pt-1.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-3 text-[11px] font-mono text-zinc-500">
                                <span>Bukaan: {item.partograf_data.pembukaan_serviks_cm} cm</span>
                                <span>DJJ: {item.partograf_data.djj_bpm} bpm</span>
                                <span>Kepala: {item.partograf_data.penurunan_kepala}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-8 text-center text-xs text-zinc-400">
                      Belum ada riwayat kunjungan lampau untuk pasien ini.
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-12 text-center text-xs text-zinc-500 space-y-2">
              <User className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
              <div className="font-semibold text-zinc-800 dark:text-zinc-200 text-sm">
                Pilih Pasien Poliklinik
              </div>
              <p className="max-w-xs mx-auto text-zinc-400">
                Pilih salah satu nomor antrean pasien di sebelah kiri untuk membuka lembar rekam medis, triase, asesmen SOAP, dan peresepan obat.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
