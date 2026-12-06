import { describe, expect, it, vi } from "vitest";
import { contextFromResult, createNarrativeHandler, HttpError, type Session } from "../supabase/functions/_shared/narrative/handler";
import { buildFallbackNarrative } from '../supabase/functions/_shared/narrative';
import { expectedFacts, validateGeminiNarrative } from '../supabase/functions/_shared/narrative/gemini';

const context = contextFromResult("career/1/match", { home: "a", away: "b", homeGoals: 0, awayGoals: 0 }, id => `Club ${id}`);
const request = (body: unknown = { season: 1, fixtureId: "s1-r1-m0" }, headers: Record<string, string> = {}) => new Request("https://local/narrative", {
  method: "POST", headers: { authorization: "Bearer test", "content-type": "application/json", ...headers }, body: JSON.stringify(body),
});
function setup() {
  const reserve = vi.fn(async fallback => ({ entry: fallback, ticket: null }));
  const session: Session = { read: vi.fn(async () => ({ context, entry: null })), store: () => ({ reserve, finish: vi.fn() }) };
  const authenticate = vi.fn(async () => session);
  const log = vi.fn();
  return { session, reserve, authenticate, log, handler: createNarrativeHandler({ origins: ["https://allowed"], authenticate, log }) };
}
describe("narrative handler", () => {
  it('describes a confirmed penalty winner instead of calling the knockout a draw', () => {
    const c=contextFromResult('career/1/s1-semi-0',{home:'a',away:'b',homeGoals:1,awayGoals:1,stage:'semifinal',winner:'b',homePenalties:3,awayPenalties:4},id=>`Club ${id}`);
    const n=buildFallbackNarrative(c);
    expect(n.body).toContain('Penales: 3 - 4. Club b avanza a la final.');
    expect(n.body).toContain('cancha neutral');
    expect(n.title).not.toContain('Empate');
    expect(expectedFacts(c).outcome).toBe('away_win');
    const gemini=validateGeminiNarrative({...expectedFacts(c),scene:'La popular levantó las banderas mientras un socio buscaba su radio en el bolsillo de siempre.'},c);
    expect(gemini.body).toContain('Club b avanza a la final.');
  });
  it('names the champion after a final won in regulation', () => {
    const c=contextFromResult('career/1/s1-final',{home:'a',away:'b',homeGoals:2,awayGoals:0,stage:'final',winner:'a'},id=>`Club ${id}`);
    expect(buildFallbackNarrative(c).body).toContain('Club a es campeón del torneo.');
  });
  it('rejects inconsistent knockout facts', () => {
    expect(()=>contextFromResult('career/1/s1-final',{home:'a',away:'b',homeGoals:1,awayGoals:1,stage:'final',winner:'a',homePenalties:2,awayPenalties:4},id=>id)).toThrow('INVALID_NARRATIVE_CONTEXT');
    expect(()=>contextFromResult('career/1/s1-final',{home:'a',away:'b',homeGoals:1,awayGoals:0,stage:'final',winner:'b'},id=>id)).toThrow('INVALID_NARRATIVE_CONTEXT');
  });
  it("loads authorized results and returns a usable fallback without configuration", async () => {
    const { handler, session, log } = setup(); const response = await handler(request()); const body = await response.json();
    expect(response.status).toBe(200); expect(body.source).toBe("fallback");
    expect(session.read).toHaveBeenCalledWith({ season: 1, fixtureId: "s1-r1-m0" });
    expect(JSON.stringify(log.mock.calls)).not.toContain("Bearer test");
    expect(response.headers.get("x-request-id")).toBe(body.requestId);
  });
  it.each([{ season: 1, fixtureId: "s1", homeGoals: 9 }, { season: 0, fixtureId: "s1" }, { season: 1, fixtureId: "../other" }, null])("rejects forged context before storage", async input => {
    const { handler, session } = setup(); expect((await handler(request(input))).status).toBe(400);
    expect(session.read).not.toHaveBeenCalled();
  });
  it("denies missing authentication", async () => {
    const { handler, authenticate } = setup(); expect((await handler(request(undefined, { authorization: "" }))).status).toBe(401);
    expect(authenticate).not.toHaveBeenCalled();
  });
  it("does not disclose another user's result", async () => {
    const { handler, session, reserve } = setup(); session.read = vi.fn().mockRejectedValue(new HttpError("RESULT_NOT_FOUND", 404));
    expect((await handler(request())).status).toBe(404); expect(reserve).not.toHaveBeenCalled();
  });
  it("bounds request bytes", async () => {
    const { handler, session } = setup(); expect((await handler(request({ padding: "x".repeat(1025) }))).status).toBe(413);
    expect(session.read).not.toHaveBeenCalled();
  });
  it("enforces origin and method", async () => {
    const { handler } = setup();
    expect((await handler(request(undefined, { origin: "https://evil" }))).status).toBe(403);
    expect((await handler(new Request("https://local/narrative"))).status).toBe(405);
  });
});
