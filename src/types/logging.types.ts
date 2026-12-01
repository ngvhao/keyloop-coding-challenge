/** Request fields written to the access log (never the body). */
export interface LoggedRequest {
  id: string;
  method: string;
  url: string;
}
