export type UserRole = "owner" | "manager" | "worker";
export type AuthUser = { id: string; name: string; email: string; role: UserRole };

const KEY = "farm-token";

export const getToken = () => localStorage.getItem(KEY);
export const setToken = (token: string) => localStorage.setItem(KEY, token);
export const clearToken = () => localStorage.removeItem(KEY);
