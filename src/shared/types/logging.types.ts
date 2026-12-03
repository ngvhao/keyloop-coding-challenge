/** Request fields written to the access log; `raw` is the original request (body only logged in dev). */
export interface LoggedRequest {
  id: string;
  method: string;
  url: string;
  raw?: { body?: unknown };
}
