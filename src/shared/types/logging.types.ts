/** Request fields written to the access log; `raw` is the original request, used for its body. */
export interface LoggedRequest {
  id: string;
  method: string;
  url: string;
  raw?: { body?: unknown };
}
