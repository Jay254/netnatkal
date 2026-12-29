import axios from "axios";
import { clearToken, getToken } from "@/services/authStorage";

/** The API is served by the same process and origin as the pages (see src/server/app.ts). */
const API = axios.create({ baseURL: "/api" });

API.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

API.interceptors.response.use(undefined, (error) => {
  // The session ended while working: start again at sign-in. (On /login a 401 is just a wrong password.)
  if (error.response?.status === 401 && window.location.pathname !== "/login") {
    clearToken();
    window.location.href = "/login";
  }
  return Promise.reject(error);
});

/** The server's explanation of a failed request, or a fallback when it couldn't be reached. */
export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response?.data?.message) return error.response.data.message;
    if (!error.response) return "Can't reach the farm server. Check your internet connection and try again.";
  }
  return "Something went wrong. Please try again.";
}

export default API;
