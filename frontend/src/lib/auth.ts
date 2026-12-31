const ACCESS_KEY = "hms.access_token";
const REFRESH_KEY = "hms.refresh_token";

export const tokenStore = {
  getAccess: () => localStorage.getItem(ACCESS_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
  set: (access: string, refresh: string) => {
    localStorage.setItem(ACCESS_KEY, access);
    localStorage.setItem(REFRESH_KEY, refresh);
  },
  clear: () => {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

export type JwtPayload = { sub: string; role: string; exp: number; type: string };

export function decodeJwt(token: string): JwtPayload | null {
  try {
    const payload = token.split(".")[1];
    const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return json as JwtPayload;
  } catch {
    return null;
  }
}

export function currentUser() {
  const token = tokenStore.getAccess();
  if (!token) return null;
  const payload = decodeJwt(token);
  if (!payload || payload.type !== "access") return null;
  if (payload.exp * 1000 < Date.now()) return null;
  return { id: payload.sub, role: payload.role };
}