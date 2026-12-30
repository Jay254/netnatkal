import axios, { type AxiosInstance } from "axios";

/*
 * The API is served by the same process and origin as the pages. Sign-ins are cookies the browser sends by itself:
 * the farm's only go to /api/farm and a customer's only to /api/shop.
 */
const onSignedOut = new Map<AxiosInstance, () => void>();

function makeApi(baseURL: string) {
  // Longer than the server keeps trying to reach the database (services/prisma.ts), so its explanation arrives.
  const api = axios.create({ baseURL, timeout: 30_000 });
  api.interceptors.response.use(undefined, (error) => {
    // The session ended while working. (On the sign-in call itself, 401 is just a wrong password.)
    if (error.response?.status === 401 && !error.config?.url?.endsWith("/auth/login")) onSignedOut.get(api)?.();
    return Promise.reject(error);
  });
  return api;
}

export const farmApi = makeApi("/api/farm");
export const shopApi = makeApi("/api/shop");
export const whenSignedOut = (api: AxiosInstance, then: () => void) => void onSignedOut.set(api, then);

/** Whether a request failed only because something couldn't be reached, so asking again later may work. */
export const isUnreachable = (error: unknown): boolean => axios.isAxiosError(error) && (!error.response || error.response.status >= 502);
/** How long a page waits before it asks again by itself. */
export const ASK_AGAIN_MS = 8_000;

/** The server's explanation of a failed request, or a fallback when it couldn't be reached. */
export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response?.data?.message) return error.response.data.message;
    if (!error.response) return "No connection to the farm server. Check your internet and try again.";
  }
  return "Something went wrong. Please try again.";
}

/** The form field a refused request is about, if the server named one. */
export const errorField = (error: unknown): string | undefined => (axios.isAxiosError(error) ? error.response?.data?.field : undefined);
