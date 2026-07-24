const normalizeBaseUrl = (value: string) => value.replace(/\/+$/, "");

const getCapacitorServerUrl = () => {
  if (typeof window === "undefined") return "";
  const cap = (window as any)?.Capacitor;
  const url = cap?.config?.server?.url;
  return typeof url === "string" ? url : "";
};

export const isNativePlatform = () => {
  if (typeof window === "undefined") return false;
  const cap = (window as any)?.Capacitor;
  return Boolean(cap?.isNativePlatform?.());
};

export const API_BASE_URL = normalizeBaseUrl(
  import.meta.env.VITE_API_BASE_URL || getCapacitorServerUrl(),
);

export const apiUrl = (path: string) => {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
};

export const assertApiBaseForNative = () => {
  if (!API_BASE_URL && isNativePlatform()) {
    throw new Error(
      "Mobile build needs VITE_API_BASE_URL (or Capacitor server.url) pointing to your backend.",
    );
  }
};
