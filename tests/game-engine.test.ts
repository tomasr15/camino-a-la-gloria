import { describe, expect, it } from "vitest";
import { clubs, bestLineup, cpuSelection, getClub, strength } from "../supabase/functions/_shared/game/data";
import { confidence, offers, reputationDelta, schedule, seasonBonus, table } from "../supabase/functions/_shared/game/competition";
import { initialize, nextShot, publicView, transition } from "../supabase/functions/_shared/game/engine";
import { GameState, Result, Shot } from "../supabase/functions/_shared/game/model";
import { random, poisson } from "../supabase/functions/_shared/game/random";
import { automaticConversion, conversion, defend, expectedGoals, resolve, simulateMatch } from "../supabase/functions/_shared/game/simulation";
import { parseRequest } from "../supabase/functions/_shared/game/contracts";
function start(s: GameState) {
  return transition(s, { type: "start", season: s.season, round: s.round, formation: "4-4-2", tactic: "balanced", lineup: bestLineup(getClub(s.clubId), "4-4-2") });
}
function resolveNext(s: GameState, precision = 50): GameState {
  const e = nextShot(s)!, base = { season: s.season, round: s.round, eventId: e.id };
  if (e.kind === "dt") return transition(s, { type: "decide", ...base, quality: precision });
  return transition(s, { type: e.kind === "defense" ? "defend" : "shoot", ...base, direction: "left", precision });
}
function complete(s: GameState) {
  while (s.phase !== "finished") { s = start(s); if (s.phase === "playing") s = transition(s, { type: "auto", season: s.season, round: s.round }); }
  return s;
}
describe("dataset and calendar", () => {
  it("has 144 valid players and agreed club tiers and bands", () => {
    expect(clubs).toHaveLength(8);
    expect(new Set(clubs.flatMap(c => c.players.map(p => p.id))).size).toBe(144);
    expect(clubs.map(c => c.tier)).toEqual(["low","low","low","medium","medium","medium","high","high"]);
    for (const c of clubs) {
      expect(c.players).toHaveLength(18); expect(c.players.filter(p => p.position === "GK")).toHaveLength(2);
      const [min, max] = c.tier === "low" ? [45,54] : c.tier === "medium" ? [55,64] : [65,74];
      expect(c.reference).toBeGreaterThanOrEqual(min); expect(c.reference).toBeLessThanOrEqual(max);
      for (const p of c.players) for (const value of [p.attack,p.defense,p.saves]) {
        expect(value).toBeGreaterThanOrEqual(1); expect(value).toBeLessThanOrEqual(100);
      }
    }
  });
  it("gives every club its official crest from the provider", () => {
    for (const c of clubs) expect(c.crest).toBe("https://media.api-sports.io/football/teams/" + c.id.replace("apf-", "") + ".png");
  });
  it("builds 14 rounds, 56 unique fixtures and each ordered pairing once", () => {
    for (let i=0;i<20;i++) {
      const fixtures = schedule("seed"+i, 1);
      expect(fixtures).toHaveLength(56); expect(new Set(fixtures.map(f=>f.id)).size).toBe(56);
      expect(new Set(fixtures.map(f=>f.home+"/"+f.away)).size).toBe(56);
      for(let r=1;r<=14;r++) expect(new Set(fixtures.filter(f=>f.round===r).flatMap(f=>[f.home,f.away])).size).toBe(8);
      for(const c of clubs) {
        expect(fixtures.filter(f=>f.home===c.id)).toHaveLength(7); expect(fixtures.filter(f=>f.away===c.id)).toHaveLength(7);
      }
    }
  });
  it("rejects duplicate players, outsiders, wrong positions and high initial clubs", () => {
    const c=clubs[0], lineup=bestLineup(c,"4-4-2");
    expect(()=>strength(c,{formation:"4-4-2",tactic:"balanced",lineup:Array(11).fill(lineup[0])})).toThrow("INVALID_LINEUP");
    expect(()=>strength(c,{formation:"4-4-2",tactic:"balanced",lineup:bestLineup(clubs[1],"4-4-2")})).toThrow("INVALID_LINEUP");
    expect(()=>strength(c,{formation:"4-3-3",tactic:"balanced",lineup})).toThrow("INVALID_LINEUP");
    expect(()=>initialize(clubs[7].id,"seed")).toThrow("INITIAL_CLUB_MUST_BE_LOW");
  });
});
describe("probability and progression", () => {
  it("applies tactics, confidence, local advantage and xG bounds", () => {
    const c=clubs[0], lineup=bestLineup(c,"4-4-2");
    const base=strength(c,{formation:"4-4-2",tactic:"balanced",lineup});
    const attack=strength(c,{formation:"4-4-2",tactic:"offensive",lineup},0.06);
    expect(attack.attack).toBeCloseTo(base.attack*1.15*1.06);
    expect(attack.defense).toBeCloseTo(base.defense*0.85*1.06);
    expect(expectedGoals(60,60,true)).toBeCloseTo(1.43);
    expect(expectedGoals(10000,1,true)).toBe(3.5); expect(expectedGoals(1,10000,false)).toBe(0.2);
  });
  it("implements agreed shot precision, ratings, keeper prediction and clamps", () => {
    expect(conversion(60,60,0,false)).toBeCloseTo(.3);
    expect(conversion(60,60,50,false)).toBeCloseTo(.5);
    expect(conversion(60,60,100,false)).toBeCloseTo(.7);
    expect(conversion(80,60,100,false)).toBeCloseTo(.76);
    expect(conversion(80,60,100,true)).toBeCloseTo(.56);
    expect(conversion(1,100,0,true)).toBe(.1); expect(conversion(100,1,100,false)).toBe(.9);
    expect(automaticConversion(60,60)).toBeCloseTo(.5-.2/3,3);
  });
  it("gives the played minigame a moderate extra weight over the dice", () => {
    const shot = (roll: number) => ({ attack: 60, saves: 60, keeper: "left", roll, automaticDirection: "center", automaticPrecision: 50 }) as unknown as Shot;
    // Remate perfecto jugado: 0.70 + 0.075; el mismo remate resuelto sin minijuego queda en 0.70.
    const played = shot(0.76), plain = shot(0.76);
    resolve(played, "center", 100, 0, true); resolve(plain, "center", 100);
    expect(played.goal).toBe(true); expect(plain.goal).toBe(false);
    // Defensa perfecta leyendo el lado: 0.30 - 0.225 = 0.075 de gol rival.
    const saved = shot(0.08); defend(saved, "center", 100);
    expect(saved.goal).toBe(false);
    const scored = shot(0.07); defend(scored, "center", 100);
    expect(scored.goal).toBe(true);
  });
  it("keeps Poisson average close to expectation", () => {
    const rng=random("poisson"), n=20000; let sum=0;
    for(let i=0;i<n;i++)sum+=poisson(1.82,rng);
    expect(sum/n).toBeGreaterThan(1.77); expect(sum/n).toBeLessThan(1.87);
  });
  it("confidence remembers five games and caps at six percent", () => {
    const results: Result[]=Array.from({length:6},(_,i)=>({id:"r"+i,round:i+1,home:clubs[0].id,away:clubs[1].id,homeGoals:i===0?0:1,awayGoals:0}));
    expect(confidence(clubs[0].id,results)).toBe(.06); expect(confidence(clubs[1].id,results)).toBe(-.06); expect(confidence(clubs[2].id,results)).toBe(0);
  });
  it("uses fixed reference, objectives and offer eligibility", () => {
    const upset:Result={id:"x",round:1,home:clubs[0].id,away:clubs[7].id,homeGoals:1,awayGoals:0};
    expect(reputationDelta(clubs[0].id,upset)).toBe(3); expect(reputationDelta(clubs[7].id,upset)).toBe(-2);
    expect(seasonBonus(clubs[0].id,4)).toBe(5); expect(seasonBonus(clubs[0].id,6)).toBe(3); expect(seasonBonus(clubs[0].id,7)).toBe(-2);
    const standings=table([],"ties",1); for(const r of standings)r.rank=8;
    const proposals=offers(clubs[0].id,20,standings,"offers",1);
    expect(proposals.length).toBeLessThanOrEqual(2);
    expect(proposals.every(id=>getClub(id).tier==="low" && id!==clubs[0].id)).toBe(true);
    expect(offers(clubs[0].id,0,standings,"offers",1)).toEqual([]);
  });
  it("ranks points, goal difference, goals, wins then stable lottery", () => {
    const results:Result[]=[
      {id:"a",round:1,home:clubs[0].id,away:clubs[1].id,homeGoals:2,awayGoals:0},
      {id:"b",round:1,home:clubs[2].id,away:clubs[3].id,homeGoals:3,awayGoals:1},
      {id:"c",round:1,home:clubs[4].id,away:clubs[5].id,homeGoals:1,awayGoals:0}
    ];
    expect(table(results,"seed",1).slice(0,3).map(r=>r.clubId)).toEqual([clubs[2].id,clubs[0].id,clubs[4].id]);
    expect(table([],"seed",1)).toEqual(table([],"seed",1));
  });
});
describe("match lifecycle", () => {
  it("reproduces a season from the same seed and decisions", () => {
    const a=complete(initialize(clubs[0].id,"repeat"));
    expect(complete(initialize(clubs[0].id,"repeat"))).toEqual(a);
    expect(complete(initialize(clubs[0].id,"different")).results).not.toEqual(a.results);
  });
  it("controls two attacks, two defenses and one manager moment, and hides future outcomes", () => {
    let seen=0;
    for(let i=0;i<40;i++){
      const state=start(initialize(clubs[0].id,"private"+i));
      const controlled=state.pending?.flatMap(m=>m.shots).filter(s=>s.controlled)??[];
      expect(controlled.filter(s=>s.kind==="attack").length).toBeLessThanOrEqual(2);
      expect(controlled.filter(s=>s.kind==="defense").length).toBeLessThanOrEqual(2);
      expect(controlled.filter(s=>s.kind==="dt")).toHaveLength(1);
      expect(controlled.every(s=>typeof s.minigame==="string")).toBe(true);
      expect(state.phase).toBe("playing");
      seen++; expect(state.results).toHaveLength(0); expect(state.reputation).toBe(20);
      const view=publicView(state), serialized=JSON.stringify(view);
      for(const key of ['"seed":','"keeper":','"roll":','"automaticPrecision":','"automaticDirection":'])expect(serialized).not.toContain(key);
      const s=nextShot(state)!; expect(view.match!.pendingEvent!.id).toBe(s.id);
      expect(view.match!.pendingEvent!.kind).toBe(s.kind); expect(view.match!.pendingEvent!.minigame).toBe(s.minigame);
      const wrong=s.kind==="attack"?"defend":"shoot";
      expect(()=>transition(state,{type:wrong,season:1,round:1,eventId:s.id,direction:"left",precision:80})).toThrow();
      resolveNext(state,80);
      expect(nextShot(state)!.resolved).toBe(false);
    }
    expect(seen).toBe(40);
  });
  it("trains at most two players a round, injures after three failed drills and blocks them from the lineup", () => {
    const s=initialize(clubs[0].id,"train"), club=getClub(s.clubId), lineup=bestLineup(club,"4-4-2");
    const fwd=club.players.find(p=>p.position==="FWD"&&lineup.includes(p.id))!;
    const injured=transition(s,{type:"train",season:1,round:1,playerId:fwd.id,scores:[10,20,90,30,80]});
    expect(injured.training!.players[fwd.id]).toBe("injured");
    expect(()=>transition(injured,{type:"train",season:1,round:1,playerId:fwd.id,scores:[90,90,90,90,90]})).toThrow("ALREADY_TRAINED");
    expect(()=>transition(injured,{type:"start",season:1,round:1,formation:"4-4-2",tactic:"balanced",lineup})).toThrow("PLAYER_INJURED");
    const other=club.players.find(p=>p.id!==fwd.id)!, third=club.players.find(p=>p.id!==fwd.id&&p.id!==other.id)!;
    const two=transition(injured,{type:"train",season:1,round:1,playerId:other.id,scores:[90,90,90,40,90]});
    expect(two.training!.players[other.id]).toBe("fit");
    expect(()=>transition(two,{type:"train",season:1,round:1,playerId:third.id,scores:[90,90,90,90,90]})).toThrow("TRAINING_LIMIT");
    expect(publicView(two).training).toEqual({[fwd.id]:"injured",[other.id]:"fit"});
    const bench=club.players.find(p=>p.position==="FWD"&&!lineup.includes(p.id))!;
    const played=transition(two,{type:"start",season:1,round:1,formation:"4-4-2",tactic:"balanced",lineup:lineup.map(id=>id===fwd.id?bench.id:id)});
    expect(played.phase).toBe("playing");
    let done=played; while(done.phase==="playing") done=resolveNext(done);
    expect(publicView(done).training).toEqual({});
    expect(()=>transition(s,{type:"train",season:1,round:1,playerId:fwd.id,scores:[90,90,90,90]})).toThrow("INVALID_TRAINING");
  });
  it("applies one preparation a round and the manager moment to the following chances", () => {
    const s=initialize(clubs[0].id,"prep");
    const prepared=transition(s,{type:"prepare",season:1,round:1,activity:"trivia",quality:100});
    expect(()=>transition(prepared,{type:"prepare",season:1,round:1,activity:"sopa",quality:100})).toThrow("ALREADY_PREPARED");
    expect(()=>transition(s,{type:"prepare",season:1,round:1,activity:"hack",quality:100})).toThrow("UNKNOWN_ACTIVITY");
    let st=start(prepared);
    const own=()=>st.pending!.find(m=>m.home===st.clubId||m.away===st.clubId)!;
    expect(own().bonus).toBeCloseTo(.04);
    while(nextShot(st)?.kind!=="dt") st=resolveNext(st);
    st=resolveNext(st,0);
    expect(own().bonus).toBeCloseTo(-.02);
    expect(publicView(st).match!.bonus).toBeCloseTo(-.02);
  });
  it("defending well lowers the rival conversion and reading the shot helps", () => {
    let better=0, worse=0;
    for(let i=0;i<400;i++){
      let st=start(initialize(clubs[0].id,"def"+i));
      while(st.phase==="playing"&&nextShot(st)?.kind!=="defense") st=resolveNext(st);
      if(st.phase!=="playing") continue;
      const e=nextShot(st)!;
      const good=transition(st,{type:"defend",season:1,round:1,eventId:e.id,direction:e.automaticDirection,precision:100});
      const bad=transition(st,{type:"defend",season:1,round:1,eventId:e.id,direction:e.automaticDirection==="left"?"right":"left",precision:0});
      const shotOf=(x:GameState)=>[...(x.pending??[]).flatMap(m=>m.shots),...(x.lastMatch?.shots??[])].find(s=>s.id===e.id)!;
      const g=shotOf(good).goal, b=shotOf(bad).goal;
      better+=Number(!g); worse+=Number(!b);
    }
    expect(better).toBeGreaterThan(worse+60);
  });
  it("gives a deterministic defense hint that is honest more often than chance", () => {
    let honest=0, total=0;
    for(let i=0;i<300;i++){
      let st=start(initialize(clubs[0].id,"hint"+i));
      while(st.phase==="playing"&&nextShot(st)?.kind!=="defense") st=resolveNext(st);
      if(st.phase!=="playing") continue;
      const e=nextShot(st)!, hint=publicView(st).match!.pendingEvent!.hint;
      expect(publicView(st).match!.pendingEvent!.hint).toBe(hint);
      total++; honest+=Number(hint===e.automaticDirection);
    }
    expect(honest/total).toBeGreaterThan(.5);
  });
  it("assigns the classic penalty only in classics", () => {
    const boca=clubs.find(c=>c.name==="Boca Juniors")!, river=clubs.find(c=>c.name==="River Plate")!;
    const m=simulateMatch({id:"cl",round:1,home:boca.id,away:river.id},boca,river,cpuSelection(boca,river,random("a")),cpuSelection(river,boca,random("b")),0,0,"classic",boca.id,{classic:true});
    const attacks=m.shots.filter(s=>s.kind==="attack");
    if(attacks.length) expect(attacks[0].minigame).toBe("clasico");
  });
  it("keeps pending rounds saved before the minigames playable", () => {
    let st=start(initialize(clubs[0].id,"legacy-pending"));
    for(const s of st.pending!.flatMap(m=>m.shots)){ if(s.kind!=="attack"&&s.controlled&&!s.resolved){ s.kind=undefined; s.controlled=false; s.resolved=true; s.goal=false; } else if(s.kind==="attack"){ delete s.kind; delete s.minigame; } }
    st={...st,pending:st.pending!.map(m=>({...m,shots:m.shots.filter(s=>s.playerId!=="")}))};
    const v=publicView(st);
    if(v.match?.pendingEvent){ expect(v.match.pendingEvent.kind).toBe("attack"); expect(v.match.pendingEvent.minigame).toBeNull(); }
    while(st.phase==="playing") st=transition(st,{type:"shoot",season:1,round:1,eventId:nextShot(st)!.id,direction:"left",precision:50});
    expect(st.round).toBe(2);
  });
  it("keeps the finished user match visible after the round closes", () => {
    let immediate=0, played=0;
    for(let i=0;i<200;i++){
      let state=start(initialize(clubs[0].id,"last"+i));
      if(state.phase==="playing"){
        played++;
        while(state.phase==="playing") state=resolveNext(state);
      } else immediate++;
      const view=publicView(state), own=state.results.find(r=>r.home===clubs[0].id||r.away===clubs[0].id)!;
      expect(view.match).toBeNull();
      expect(view.lastMatch).toMatchObject({ id: own.id, round: 1, homeGoals: own.homeGoals, awayGoals: own.awayGoals, pendingEvent: null });
      expect(view.lastMatch!.events).toHaveLength(state.lastMatch!.shots.length);
      const serialized=JSON.stringify(view.lastMatch);
      for(const key of ['"keeper":','"roll":','"automaticPrecision":'])expect(serialized).not.toContain(key);
    }
    // The manager moment makes every user round interactive.
    expect(immediate).toBe(0); expect(played).toBe(200);
  });
  it("clears the last match on a new season and accepts states saved without it", () => {
    const finished=complete(initialize(clubs[0].id,"season-end"));
    expect(publicView(finished).lastMatch!.round).toBeGreaterThanOrEqual(14);
    if (finished.playoffs?.celebrationPending) finished.playoffs.celebrationPending = false;
    expect(publicView(transition(finished,{type:"nextSeason",season:1,offerClubId:null})).lastMatch).toBeNull();
    const legacy=initialize(clubs[0].id,"legacy"); delete legacy.lastMatch;
    expect(publicView(legacy).lastMatch).toBeNull();
  });
  it("finishes once and preserves reputation and history when staying or moving", () => {
    const finished=complete(initialize(clubs[0].id,"career"));
    expect(finished.results).toHaveLength(56); expect(finished.round).toBe(17);
    const standings=table(finished.results,finished.seed,finished.season);
    expect(standings.every(r=>r.played===14)).toBe(true);
    expect(standings.reduce((s,r)=>s+r.for,0)).toBe(standings.reduce((s,r)=>s+r.against,0));
    if (finished.playoffs?.celebrationPending) finished.playoffs.celebrationPending = false;
    const next=transition(finished,{type:"nextSeason",season:1,offerClubId:null});
    expect(next.reputation).toBe(finished.reputation); expect(next.history).toHaveLength(1);
    expect(next.results).toEqual([]); expect(next.season).toBe(2); expect(publicView(next).confidence[clubs[0].id]).toBe(0);
    expect(()=>transition(next,{type:"nextSeason",season:1,offerClubId:null})).toThrow("STALE_SEASON");
    expect(()=>transition(finished,{type:"nextSeason",season:1,offerClubId:clubs[0].id})).toThrow("INVALID_OFFER");
    if(finished.offers.length) expect(transition(finished,{type:"nextSeason",season:1,offerClubId:finished.offers[0]}).clubId).toBe(finished.offers[0]);
  });
  it("automatic scores vary and match the expected goal budget statistically", () => {
    const h=clubs[7], a=clubs[0], n=2500;
    let home=0, away=0, hxg=0, axg=0, wins=0, losses=0; const scores=new Set<string>();
    for(let i=0;i<n;i++){
      const m=simulateMatch({id:"balance-"+i,round:1,home:h.id,away:a.id},h,a,
        cpuSelection(h,a,random("h"+i)),cpuSelection(a,h,random("a"+i)),0,0,"balance","none");
      const hg=m.shots.filter(s=>s.clubId===h.id&&s.goal).length, ag=m.shots.filter(s=>s.clubId===a.id&&s.goal).length;
      home+=hg;away+=ag;hxg+=m.homeExpected;axg+=m.awayExpected;
      wins+=Number(hg>ag);losses+=Number(hg<ag);scores.add(hg+"-"+ag);
    }
    expect(Math.abs(home/n-hxg/n)).toBeLessThan(.12); expect(Math.abs(away/n-axg/n)).toBeLessThan(.12);
    expect(wins).toBeGreaterThan(losses);expect(losses).toBeGreaterThan(100);expect(scores.size).toBeGreaterThan(20);
  });
});
it("rejects forged fields, NaN and invalid rounds at the command boundary",()=>{
  const wrap=(command:unknown)=>({requestId:"10000000-0000-4000-8000-000000000001",expectedVersion:0,command});
  expect(()=>parseRequest(wrap({type:"initialize",clubId:clubs[0].id,reputation:100}))).toThrow();
  expect(()=>parseRequest(wrap({type:"shoot",season:1,round:1,eventId:"x",direction:"left",precision:NaN}))).toThrow();
  expect(()=>parseRequest(wrap({type:"auto",season:1,round:17}))).toThrow();
  expect(()=>parseRequest({...wrap({type:"auto",season:1,round:1}),userId:"forged"})).toThrow();
  expect(()=>parseRequest(wrap({type:"train",season:1,round:1,playerId:"p",scores:[1,2,3,4]}))).toThrow();
  expect(()=>parseRequest(wrap({type:"train",season:1,round:1,playerId:"p",scores:[1,2,3,4,101]}))).toThrow();
  expect(()=>parseRequest(wrap({type:"decide",season:1,round:1,eventId:"e",quality:50,bonus:1}))).toThrow();
  expect(parseRequest(wrap({type:"defend",season:1,round:1,eventId:"e",direction:"right",precision:70})).command.type).toBe("defend");
  expect(parseRequest(wrap({type:"prepare",season:1,round:1,activity:"trivia",quality:70})).command.type).toBe("prepare");
});
