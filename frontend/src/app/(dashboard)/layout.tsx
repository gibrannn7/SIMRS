"use client";

import React, { useEffect, useState, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronUp,
  Eye,
  EyeOff,
  FileHeart,
  Key,
  LayoutDashboard,
  Loader2,
  LogOut,
  Moon,
  Pill,
  Radio,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  Sun,
  Tv,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { extractErrorMessage } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { useTheme } from "@/components/providers/ThemeProvider";

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  roles: string[];
  description: string;
}

interface StaffUser {
  id: number;
  username: string;
  nama_lengkap: string;
  role: string;
  is_active: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    roles: ["ADM", "DOC", "NRS", "PHM", "CSH", "ROOT"],
    description: "Ringkasan operasional",
  },
  {
    label: "Pendaftaran & Admisi",
    href: "/pendaftaran",
    icon: Users,
    roles: ["ADM", "ROOT"],
    description: "Registrasi pasien & nomor RM",
  },
  {
    label: "Antrean & Panggilan",
    href: "/antrean",
    icon: Radio,
    roles: ["ADM", "DOC", "NRS", "ROOT"],
    description: "Pemanggilan antrean realtime",
  },
  {
    label: "Poliklinik & RME",
    href: "/poli",
    icon: FileHeart,
    roles: ["DOC", "NRS", "ROOT"],
    description: "Triase, SOAP, & partograf obgyn",
  },
  {
    label: "Farmasi & E-Resep",
    href: "/farmasi",
    icon: Pill,
    roles: ["PHM", "ROOT"],
    description: "Antrean peracikan & penyerahan obat",
  },
  {
    label: "Kasir & Billing",
    href: "/kasir",
    icon: Receipt,
    roles: ["CSH", "ADM", "ROOT"],
    description: "Pelunasan tagihan & kwitansi",
  },
  {
    label: "Display Antrean TV",
    href: "/display-antrean",
    icon: Tv,
    roles: ["ADM", "DOC", "NRS", "PHM", "CSH", "ROOT"],
    description: "Layar antrean ruang tunggu",
  },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, isHydrated, clearAuth, hasRole } = useAuthStore();
  const { resolvedTheme, toggleTheme } = useTheme();

  const [isCollapsed, setIsCollapsed] = useState(false);

  // Dropup Flyout State
  const [showDropup, setShowDropup] = useState(false);

  // Dedicated Password Change Modal State
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  // Dedicated Staff Password Management Modal State (max-w-3xl)
  const [showStaffManagementModal, setShowStaffManagementModal] = useState(false);
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);
  const [searchStaff, setSearchStaff] = useState("");
  const [loadingStaffList, setLoadingStaffList] = useState(false);
  const [resettingUserId, setResettingUserId] = useState<number | null>(null);
  const [staffActionSuccess, setStaffActionSuccess] = useState<string | null>(null);
  const [staffActionError, setStaffActionError] = useState<string | null>(null);

  // Authentication guard
  useEffect(() => {
    if (isHydrated && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isHydrated, isAuthenticated, router]);

  const handleLogout = () => {
    setShowDropup(false);
    clearAuth();
    router.replace("/login");
  };

  const handleOpenPasswordModal = () => {
    setShowDropup(false);
    setOldPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowOldPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setPasswordError(null);
    setPasswordSuccess(null);
    setShowPasswordModal(true);
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword.length < 6) {
      setPasswordError("Kata sandi baru minimal 6 karakter");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("Konfirmasi kata sandi tidak cocok dengan kata sandi baru");
      return;
    }

    if (oldPassword === newPassword) {
      setPasswordError("Kata sandi baru tidak boleh sama dengan kata sandi saat ini");
      return;
    }

    setPasswordLoading(true);
    try {
      await api.post("/auth/change-password", {
        old_password: oldPassword,
        new_password: newPassword,
      });
      setPasswordSuccess("Kata sandi berhasil diperbarui.");
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => {
        setShowPasswordModal(false);
      }, 1500);
    } catch (err: unknown) {
      setPasswordError(
        extractErrorMessage(err, "Gagal memperbarui kata sandi. Periksa kata sandi saat ini.")
      );
    } finally {
      setPasswordLoading(false);
    }
  };

  const fetchStaffUsers = useCallback(async () => {
    if (!hasRole(["ADM", "ROOT"])) return;
    setLoadingStaffList(true);
    try {
      const res = await api.get("/auth/users");
      if (Array.isArray(res.data)) {
        setStaffUsers(res.data);
      }
    } catch {
      // Handled silently
    } finally {
      setLoadingStaffList(false);
    }
  }, [hasRole]);

  const handleOpenStaffManagement = () => {
    setShowDropup(false);
    setStaffActionError(null);
    setStaffActionSuccess(null);
    setSearchStaff("");
    setShowStaffManagementModal(true);
    fetchStaffUsers();
  };

  const handleAdminResetPassword = async (targetUser: StaffUser) => {
    setResettingUserId(targetUser.id);
    setStaffActionError(null);
    setStaffActionSuccess(null);

    try {
      const res = await api.post(`/auth/reset-password/${targetUser.id}`);
      setStaffActionSuccess(
        `Kata sandi untuk staf ${res.data.username} (${targetUser.nama_lengkap}) berhasil direset ke sandi standar: ${res.data.temporary_password}`
      );
    } catch (err: unknown) {
      setStaffActionError(extractErrorMessage(err, "Gagal mereset kata sandi staf."));
    } finally {
      setResettingUserId(null);
    }
  };

  const filteredStaffUsers = staffUsers.filter((u) => {
    const q = searchStaff.toLowerCase().trim();
    if (!q) return true;
    return (
      u.nama_lengkap.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  // Filter navigation items by active user role
  const visibleNavItems = NAV_ITEMS.filter((item) => hasRole(item.roles));

  // Role badge display formatting (Authoritative Neutral Monochrome)
  const getRoleLabel = (role: string = "") => {
    switch (role.toUpperCase()) {
      case "ADM":
        return "Admisi";
      case "DOC":
        return "Dokter";
      case "NRS":
        return "Perawat";
      case "PHM":
        return "Farmasi";
      case "CSH":
        return "Kasir";
      default:
        return "Administrator";
    }
  };

  const todayFormatted = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const [currentTime, setCurrentTime] = useState<string>("");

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
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const activeNav = NAV_ITEMS.find(
    (item) => pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href))
  );

  if (!isHydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-400">
        <div className="flex items-center gap-2 text-sm">
          <span>Memuat sesi kerja SIMRS-IBUNDA...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div className="min-h-screen flex bg-zinc-100 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 transition-colors duration-200">
      {/* Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex flex-col border-r border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-zinc-900/95 backdrop-blur-sm transition-all duration-200 print:hidden ${
          isCollapsed ? "w-16" : "w-64"
        }`}
      >
        {/* Sidebar Header with Official Hospital Logo */}
        <div
          className={`h-16 px-3 flex items-center border-b border-zinc-200 dark:border-zinc-800 ${
            isCollapsed ? "justify-center" : "justify-between"
          }`}
        >
          {isCollapsed ? (
            <button
              type="button"
              onClick={() => setIsCollapsed(false)}
              title="Perluas Menu Navigasi"
              className="flex items-center justify-center p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Image
                src="/img/logo/logo.png"
                alt="Logo RSU Ibunda"
                width={32}
                height={32}
                className="w-8 h-8 object-contain shrink-0"
                priority
              />
            </button>
          ) : (
            <>
              <div className="flex items-center gap-3 overflow-hidden">
                <Image
                  src="/img/logo/logo.png"
                  alt="Logo RSU Ibunda"
                  width={32}
                  height={32}
                  className="w-8 h-8 object-contain shrink-0"
                  priority
                />
                <div className="overflow-hidden whitespace-nowrap">
                  <div className="font-semibold text-sm tracking-tight text-zinc-900 dark:text-zinc-100">
                    RSU IBUNDA
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
                    Serang - Banten
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCollapsed(true)}
                title="Ciutkan Menu"
                aria-label="Tutup sidebar"
                className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-2 py-3 space-y-1 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={`flex items-center gap-3 rounded-lg text-xs font-medium transition-colors group ${
                  isCollapsed ? "justify-center p-2.5" : "px-3 py-2.5"
                } ${
                  isActive
                    ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700/80 shadow-2xs font-semibold"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50 border border-transparent"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive
                      ? "text-zinc-900 dark:text-zinc-100"
                      : "text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-600 dark:group-hover:text-zinc-300"
                  }`}
                />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* User Identity & Dropup Flyout Trigger at Bottom */}
        <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40 relative">
          {/* Dropup Pop-over Menu (Popping Upwards) */}
          {showDropup && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowDropup(false)}
              />
              <div
                className={`absolute bottom-full mb-2 z-50 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl p-1.5 space-y-1 animate-in fade-in slide-in-from-bottom-2 duration-150 ${
                  isCollapsed ? "left-2 w-56" : "left-3 right-3"
                }`}
              >
                {/* Header inside popover */}
                <div className="px-3 py-1.5 border-b border-zinc-100 dark:border-zinc-800/80">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {user?.nama_lengkap || user?.username}
                  </div>
                  <div className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono truncate">
                    Staf: @{user?.username} ({user?.role})
                  </div>
                </div>

                {/* Item 1: Ubah Kata Sandi */}
                <button
                  type="button"
                  onClick={handleOpenPasswordModal}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer text-left"
                >
                  <Key className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                  <span>Ubah Kata Sandi</span>
                </button>

                {/* Item 2: Manajemen Sandi Staf (Khusus ADM & ROOT) */}
                {hasRole(["ADM", "ROOT"]) && (
                  <button
                    type="button"
                    onClick={handleOpenStaffManagement}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer text-left"
                  >
                    <UserCog className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                    <span>Manajemen Sandi Staf</span>
                  </button>
                )}

                {/* Item 3: Mode Tampilan Submenu */}
                <div className="pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
                  <div className="px-3 py-1 text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                    Mode Tampilan
                  </div>
                  <div className="grid grid-cols-2 gap-1 px-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (resolvedTheme === "dark") toggleTheme();
                      }}
                      className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        resolvedTheme === "light"
                          ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 font-semibold"
                          : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5 text-amber-500" />
                      <span>Terang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (resolvedTheme === "light") toggleTheme();
                      }}
                      className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        resolvedTheme === "dark"
                          ? "bg-zinc-800 text-zinc-100 border border-zinc-700 font-semibold"
                          : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-200" />
                      <span>Gelap</span>
                    </button>
                  </div>
                </div>

                {/* Item 4: Keluar / Logout */}
                <div className="pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer text-left font-medium"
                  >
                    <LogOut className="w-3.5 h-3.5 text-rose-500" />
                    <span>Keluar dari Sesi</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Trigger Button */}
          <button
            type="button"
            onClick={() => setShowDropup(!showDropup)}
            className={`w-full flex items-center rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700/60 text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer ${
              isCollapsed ? "justify-center p-2" : "justify-between px-2.5 py-2"
            }`}
          >
            {isCollapsed ? (
              <Settings className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            ) : (
              <>
                <div className="flex items-center gap-2 min-w-0 text-left">
                  <div className="w-6 h-6 rounded-full bg-zinc-100 dark:bg-zinc-700 flex items-center justify-center text-zinc-700 dark:text-zinc-300 text-xs font-bold shrink-0">
                    {user?.nama_lengkap
                      ? user.nama_lengkap.charAt(0).toUpperCase()
                      : user?.username?.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {user?.nama_lengkap || user?.username}
                    </div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono truncate">
                      {user?.role}
                    </div>
                  </div>
                </div>
                <ChevronUp className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 print:pl-0 ${
          isCollapsed ? "pl-16" : "pl-64"
        }`}
      >
        {/* Top Navbar - Clean, Uncluttered, Authoritative Neutral Monochrome */}
        <header className="h-14 border-b border-zinc-200 dark:border-zinc-800/80 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20 print:hidden">
          {/* Left: Clean Module Breadcrumb */}
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
              SIMRS-IBUNDA
            </span>
            <span className="text-zinc-300 dark:text-zinc-700">/</span>
            <span className="text-zinc-600 dark:text-zinc-400 font-medium">
              {activeNav?.label || "Dashboard"}
            </span>
          </div>

          {/* Right: Live Date/Time & Monochrome Role Badge */}
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
              <span>{todayFormatted}</span>
              {currentTime && (
                <>
                  <span className="text-zinc-300 dark:text-zinc-700">|</span>
                  <span>{currentTime} WIB</span>
                </>
              )}
            </div>

            {/* Monochrome Role Badge */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-medium bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
              <span>{getRoleLabel(user?.role)}</span>
              <span className="text-zinc-400 dark:text-zinc-500">[{user?.role}]</span>
            </div>
          </div>
        </header>

        {/* Content Body */}
        <main className="flex-1 p-6 overflow-y-auto print:p-0 print:overflow-visible">
          {children}
        </main>
      </div>

      {/* Dedicated Modal 1: Ubah Kata Sandi Mandiri */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/60 dark:bg-zinc-950/40">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                  <Key className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                    Ubah Kata Sandi Mandiri
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Akun: {user?.nama_lengkap || user?.username} (@{user?.username})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPasswordModal(false)}
                className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleChangePasswordSubmit} className="p-5 space-y-4">
              {passwordError && (
                <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{passwordError}</span>
                </div>
              )}

              {passwordSuccess && (
                <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{passwordSuccess}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Kata Sandi Saat Ini
                </label>
                <div className="relative">
                  <input
                    type={showOldPassword ? "text" : "password"}
                    required
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    placeholder="Masukkan kata sandi saat ini"
                    className="w-full pl-3 pr-9 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                    title={showOldPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  >
                    {showOldPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Kata Sandi Baru (Min. 6 Karakter)
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Masukkan kata sandi baru"
                    className="w-full pl-3 pr-9 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                    title={showNewPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Konfirmasi Kata Sandi Baru
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi baru"
                    className="w-full pl-3 pr-9 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                    title={showConfirmPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={passwordLoading}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-medium transition-colors shadow-xs cursor-pointer"
                >
                  {passwordLoading ? "Menyimpan..." : "Perbarui Kata Sandi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dedicated Modal 2: Manajemen Sandi Staf (Lega max-w-3xl dengan Filter & Tabel) */}
      {showStaffManagementModal && hasRole(["ADM", "ROOT"]) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/70 backdrop-blur-xs">
          <div className="w-full max-w-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[85vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/60 dark:bg-zinc-950/40 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                  <UserCog className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                    Manajemen Kata Sandi Staf
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Atur ulang kata sandi staf yang lupa ke sandi standar rumah sakit (Ibunda2026!)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowStaffManagementModal(false)}
                className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Notification Banners */}
            <div className="px-6 pt-4 shrink-0 space-y-2">
              {staffActionError && (
                <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{staffActionError}</span>
                </div>
              )}

              {staffActionSuccess && (
                <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{staffActionSuccess}</span>
                </div>
              )}

              {/* Search Bar Filter */}
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchStaff}
                  onChange={(e) => setSearchStaff(e.target.value)}
                  placeholder="Cari nama staf, username, atau peran klinis..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-800/50 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>
            </div>

            {/* Staff Table Body */}
            <div className="p-6 overflow-y-auto flex-1">
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/50 text-zinc-500 dark:text-zinc-400 font-medium">
                      <th className="py-2.5 px-3">Nama Staf</th>
                      <th className="py-2.5 px-3">Username</th>
                      <th className="py-2.5 px-3">Peran (Role)</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {loadingStaffList ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-zinc-400">
                          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1 text-teal-600" />
                          <span>Memuat daftar staf rumah sakit...</span>
                        </td>
                      </tr>
                    ) : filteredStaffUsers.length > 0 ? (
                      filteredStaffUsers.map((u) => (
                        <tr
                          key={u.id}
                          className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                        >
                          <td className="py-2.5 px-3 font-semibold text-zinc-900 dark:text-zinc-100">
                            {u.nama_lengkap}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-zinc-600 dark:text-zinc-300">
                            @{u.username}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 font-medium">
                              {getRoleLabel(u.role)} [{u.role}]
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`text-[11px] font-medium ${
                                u.is_active
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : "text-rose-700 dark:text-rose-400"
                              }`}
                            >
                              {u.is_active ? "Aktif" : "Non-aktif"}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              disabled={resettingUserId === u.id}
                              onClick={() => handleAdminResetPassword(u)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                            >
                              {resettingUserId === u.id ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  <span>Mereset...</span>
                                </>
                              ) : (
                                <>
                                  <RotateCcw className="w-3 h-3 text-zinc-500" />
                                  <span>Reset ke Default</span>
                                </>
                              )}
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-zinc-400">
                          Tidak ditemukan akun staf yang sesuai pencarian.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/30 flex justify-between items-center text-xs text-zinc-400 shrink-0 font-mono">
              <span>Total: {filteredStaffUsers.length} akun staf terdaftar</span>
              <button
                type="button"
                onClick={() => setShowStaffManagementModal(false)}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
