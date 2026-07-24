import { ScanResult, SystemStats } from "../types";
import { apiUrl, isNativePlatform } from "./apiClient";

const STORAGE_KEY = "dermascan_history_v1";

const sortHistory = (items: ScanResult[]) =>
  [...items].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );

const loadLocalHistory = (): ScanResult[] => {
  if (typeof window === "undefined") return [];
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortHistory(parsed as ScanResult[]);
  } catch {
    return [];
  }
};

const saveLocalHistory = (items: ScanResult[]) => {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
};

const computeStats = (items: ScanResult[]): SystemStats => {
  const diseaseMap = new Map<string, number>();
  items.forEach((scan) => {
    const name = scan.disease_name || "Unknown";
    diseaseMap.set(name, (diseaseMap.get(name) ?? 0) + 1);
  });
  const diseaseDistribution = Array.from(diseaseMap.entries()).map(
    ([disease_name, count]) => ({ disease_name, count }),
  );
  return {
    totalScans: items.length,
    recentScans: items.slice(0, 10),
    diseaseDistribution,
  };
};

export async function getHistory(): Promise<ScanResult[]> {
  if (isNativePlatform()) {
    return loadLocalHistory();
  }
  const res = await fetch(apiUrl("/api/scans"));
  if (!res.ok) {
    throw new Error("Failed to fetch history");
  }
  return res.json();
}

export async function getStats(): Promise<SystemStats> {
  if (isNativePlatform()) {
    return computeStats(loadLocalHistory());
  }
  const res = await fetch(apiUrl("/api/stats"));
  if (!res.ok) {
    throw new Error("Failed to fetch stats");
  }
  return res.json();
}

export async function saveScan(scan: ScanResult): Promise<void> {
  if (isNativePlatform()) {
    const current = loadLocalHistory();
    const next = sortHistory([scan, ...current.filter((item) => item.id !== scan.id)]);
    saveLocalHistory(next);
    return;
  }
  const res = await fetch(apiUrl("/api/save-scan"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(scan),
  });
  if (!res.ok) {
    throw new Error("Failed to save scan");
  }
}

export async function clearHistory(): Promise<void> {
  if (isNativePlatform()) {
    if (typeof window !== "undefined") {
      localStorage.removeItem(STORAGE_KEY);
    }
    return;
  }
  const res = await fetch(apiUrl("/api/clear-history"), { method: "POST" });
  if (!res.ok) {
    throw new Error("Failed to clear history");
  }
}
