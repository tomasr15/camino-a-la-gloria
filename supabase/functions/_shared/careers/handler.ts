import { parseCareerInput, parseDeleteCareerInput } from "../contracts.ts";
import { corsHeaders } from "../http.ts";
import { requestIdFrom } from "../request-id.ts";

export type CareerRow = { id: string; manager_name: string; reputation: number; created_at: string; dataset_version_id: string };
/** Storage reached with the caller's JWT; RLS still decides what it can read or write. */
export interface CareerStore {
  list(): Promise<{ data: CareerRow[] | null; error: unknown }>;
  datasetId(code: string): Promise<string | null>;
  create(input: { datasetVersionId: string; managerName: string }): Promise<{ data: CareerRow | null; error: { code?: string } | null }>;
  remove(careerId: string): Promise<{ data: boolean | null; error: unknown }>;
}
type ServerError = { function: string; status: number; requestId: string; method: string; code?: unknown; cause?: unknown };

export function createCareersHandler(deps: {
  origins: string[];
  // Receives the whole Authorization header; returns null when the token is not a valid user.
  authenticate: (authorization: string) => Promise<CareerStore | null>;
  log?: (entry: Record<string, unknown>) => void;
  report?: (error: ServerError) => void;
}) {
  return async (request: Request): Promise<Response> => {
    const started = performance.now();
    const { requestId, requestIdSource } = requestIdFrom(request);
    const headers = corsHeaders(request, deps.origins, "GET, POST, DELETE, OPTIONS");
    function respond(status: number, body: unknown, cause?: unknown) {
      deps.log?.({ requestId, requestIdSource, function: "careers", method: request.method, status, durationMs: Math.round(performance.now() - started) });
      deps.report?.({ function: "careers", status, requestId, method: request.method, code: (body as { error?: unknown } | null)?.error, cause });
      const responseHeaders = headers ?? new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" });
      responseHeaders.set("x-request-id", requestId);
      return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: responseHeaders });
    }
    if (!headers) return respond(403, { error: "ORIGIN_NOT_ALLOWED", requestId });
    if (request.method === "OPTIONS") return respond(204, null);
    if (!["GET", "POST", "DELETE"].includes(request.method)) return respond(405, { error: "METHOD_NOT_ALLOWED", requestId });
    const authorization = request.headers.get("authorization") ?? "";
    if (!/^Bearer\s+\S+$/i.test(authorization)) return respond(401, { error: "UNAUTHORIZED", requestId });
    try {
      const store = await deps.authenticate(authorization);
      if (!store) return respond(401, { error: "UNAUTHORIZED", requestId });
      if (request.method === "GET") {
        const { data, error } = await store.list();
        if (error) return respond(503, { error: "STORAGE_UNAVAILABLE", requestId });
        return respond(200, { careers: data, requestId });
      }
      if (!request.headers.get("content-type")?.includes("application/json")) return respond(415, { error: "JSON_REQUIRED", requestId });
      // Bound the stream, rather than trusting Content-Length from an untrusted caller.
      const reader = request.body?.getReader();
      if (!reader) return respond(400, { error: "INVALID_INPUT", requestId });
      let bytes = 0; const chunks: Uint8Array[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 2048) { await reader.cancel(); return respond(413, { error: "BODY_TOO_LARGE", requestId }); }
        chunks.push(value);
      }
      const buffer = new Uint8Array(bytes); let offset = 0;
      for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.length; }
      let parsed;
      try { parsed = JSON.parse(new TextDecoder().decode(buffer)); }
      catch { return respond(400, { error: "INVALID_INPUT", requestId }); }
      if (request.method === "DELETE") {
        let input;
        try { input = parseDeleteCareerInput(parsed); }
        catch { return respond(400, { error: "INVALID_INPUT", requestId }); }
        const { data, error } = await store.remove(input.careerId);
        if (error) return respond(503, { error: "STORAGE_UNAVAILABLE", requestId }, error);
        if (!data) return respond(404, { error: "CAREER_NOT_FOUND", requestId });
        return respond(200, { deleted: true, requestId });
      }
      let input;
      try { input = parseCareerInput(parsed); }
      catch { return respond(400, { error: "INVALID_INPUT", requestId }); }
      const datasetVersionId = await store.datasetId("cp1-infrastructure-fixture-v1");
      if (!datasetVersionId) return respond(503, { error: "DATASET_UNAVAILABLE", requestId });
      const { data, error } = await store.create({ datasetVersionId, managerName: input.managerName });
      if (error?.code === "23505") return respond(409, { error: "CAREER_ALREADY_EXISTS", requestId });
      if (error) return respond(503, { error: "STORAGE_UNAVAILABLE", requestId });
      return respond(201, { career: data, requestId });
    } catch (error) {
      return respond(503, { error: "SERVICE_UNAVAILABLE", requestId }, error);
    }
  };
}
