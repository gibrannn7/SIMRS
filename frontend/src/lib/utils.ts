import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function extractErrorMessage(err: unknown, fallback = "Terjadi kesalahan pada sistem"): string {
  if (!err) return fallback;
  const anyErr = err as {
    response?: {
      data?: {
        detail?: unknown;
      };
    };
    message?: string;
  };

  const detail = anyErr?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d: unknown) => {
        if (typeof d === "string") return d;
        if (typeof d === "object" && d !== null && "msg" in d) {
          const item = d as { msg?: unknown };
          if (typeof item.msg === "string") return item.msg;
        }
        return JSON.stringify(d);
      })
      .join(", ");
  }
  if (typeof anyErr?.message === "string") return anyErr.message;
  return fallback;
}

