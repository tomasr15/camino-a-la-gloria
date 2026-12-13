import { describe, expect, it } from "vitest";
import { createCareersHandler, type CareerRow, type CareerStore } from "../supabase/functions/_shared/careers/handler";

const row: CareerRow = { id: "career-1", manager_name: "Julián", reputation: 0, created_at: "2026-12-11T00:00:00Z", dataset_version_id: "dataset-1" };
function setup(overrides: Partial<CareerStore> = {}) {
  const created: { datasetVersionId: string; managerName: string }[] = [];
  const logs: Record<string, unknown>[] = [], reports: { status: number; code?: unknown }[] = [];
  const store: CareerStore = {
    list: async () => ({ data: [row], error: null }),
    datasetId: async code => code === "cp1-infrastructure-fixture-v1" ? "dataset-1" : null,
    create: async input => { created.push(input); return { data: { ...row, manager_name: input.managerName }, error: null }; },
    ...overrides
  };
  const handler = createCareersHandler({
    origins: ["https://app.example"],
    authenticate: async authorization => authorization === "Bearer valid" ? store : null,
    log: entry => logs.push(entry),
    report: error => reports.push(error)
  });
  const request = (init: { method?: string; token?: string | null; origin?: string; body?: string; type?: string } = {}) => {
    const headers = new Headers({ origin: init.origin ?? "https://app.example" });
    if (init.token !== null) headers.set("authorization", "Bearer " + (init.token ?? "valid"));
    if (init.body !== undefined) headers.set("content-type", init.type ?? "application/json");
    return new Request("https://api.example/careers", { method: init.method ?? (init.body === undefined ? "GET" : "POST"), headers, body: init.body });
  };
  return { handler, request, created, logs, reports };
}

describe("careers HTTP boundary", () => {
  it("lists the caller's career and logs the request", async () => {
    const { handler, request, logs } = setup();
    const response = await handler(request());
    expect(response.status).toBe(200);
    expect((await response.json()).careers).toEqual([row]);
    expect(response.headers.get("x-request-id")).toBeTruthy();
    expect(logs[0]).toMatchObject({ function: "careers", method: "GET", status: 200 });
  });
  it("creates a career with only the manager name and the fixed dataset", async () => {
    const { handler, request, created } = setup();
    const response = await handler(request({ body: JSON.stringify({ managerName: "Lucas" }) }));
    expect(response.status).toBe(201);
    expect((await response.json()).career.manager_name).toBe("Lucas");
    expect(created).toEqual([{ datasetVersionId: "dataset-1", managerName: "Lucas" }]);
  });
  it.each([
    ["foreign origin", { origin: "https://evil.example" }, 403, "ORIGIN_NOT_ALLOWED"],
    ["missing token", { token: null }, 401, "UNAUTHORIZED"],
    ["invalid token", { token: "expired" }, 401, "UNAUTHORIZED"],
    ["other method", { method: "DELETE" }, 405, "METHOD_NOT_ALLOWED"],
    ["non-JSON body", { body: "managerName=x", type: "text/plain" }, 415, "JSON_REQUIRED"],
    ["extra fields", { body: JSON.stringify({ managerName: "Tomás", reputation: 100 }) }, 400, "INVALID_INPUT"],
    ["broken JSON", { body: "{" }, 400, "INVALID_INPUT"],
    ["oversized body", { body: JSON.stringify({ managerName: "x".repeat(3000) }) }, 413, "BODY_TOO_LARGE"]
  ] as const)("rejects %s", async (_name, init, status, error) => {
    const { handler, request, created } = setup();
    const response = await handler(request(init));
    expect(response.status).toBe(status);
    expect((await response.json()).error).toBe(error);
    expect(created).toEqual([]);
  });
  it("answers the CORS preflight without a body", async () => {
    const { handler, request } = setup();
    const response = await handler(request({ method: "OPTIONS", token: null }));
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
  });
  it("maps a duplicate career to 409 and storage failures to 503", async () => {
    expect((await setup({ create: async () => ({ data: null, error: { code: "23505" } }) }).handler(
      setup().request({ body: JSON.stringify({ managerName: "Julián" }) }))).status).toBe(409);
    expect((await setup({ datasetId: async () => null }).handler(
      setup().request({ body: JSON.stringify({ managerName: "Julián" }) }))).status).toBe(503);
    expect((await setup({ list: async () => ({ data: null, error: new Error("down") }) }).handler(setup().request())).status).toBe(503);
  });
  it("reports unexpected failures as 503 without leaking the cause", async () => {
    const { handler, request, reports } = setup({ list: async () => { throw new Error("socket hang up"); } });
    const response = await handler(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: "SERVICE_UNAVAILABLE" });
    expect(reports.at(-1)).toMatchObject({ status: 503, code: "SERVICE_UNAVAILABLE" });
  });
});
