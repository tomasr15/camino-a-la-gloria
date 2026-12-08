import { describe, expect, it } from 'vitest';
import { initialize, nextShot, publicView, transition } from '../supabase/functions/_shared/game/engine';
import { bestLineup, clubs, getClub, strength } from '../supabase/functions/_shared/game/data';
import { schedule, seasonBonus, table } from '../supabase/functions/_shared/game/competition';
import { createPlayoffs, resolvePenalty, shootoutWinner } from '../supabase/functions/_shared/game/playoffs';
import { simulateMatch } from '../supabase/functions/_shared/game/simulation';
import type { GameState, Shot } from '../supabase/functions/_shared/game/model';
import { calendarFixtures, resultOutcome } from '../src/lib/career-calendar';

function league(seed = 'cup', rank = 1) {
  const s = initialize(clubs[0].id, seed);
  s.results = schedule(seed,1).map(f => ({ ...f, homeGoals: 0, awayGoals: 0 }));
  s.clubId = table(s.results,seed,1)[rank-1].clubId;
  s.round = 15;
  return s;
}
function start(s: GameState) { return transition(s,{ type:'start', season:s.season, round:s.round, formation:'4-4-2', tactic:'balanced', lineup:bestLineup(getClub(s.clubId),'4-4-2') }); }
function auto(s: GameState) { return transition(s,{type:'auto',season:s.season,round:s.round}); }
const attempts = (home: boolean[], away: boolean[]) => home.flatMap((goal,i) => [{clubId:'h',goal,resolved:true}, ...(i<away.length ? [{clubId:'a',goal:away[i],resolved:true}] : [])]) as Shot[];

describe('playoffs', () => {
  it.each([1,2,3,4])('qualifies rank %i with seeded neutral semifinals and preserves the league', rank => {
    const s = league('rank',rank), original = structuredClone(s.results);
    createPlayoffs(s);
    const p = s.playoffs!;
    expect(p.fixtures.map(f=>[f.home,f.away])).toEqual([[p.qualified[0],p.qualified[3]],[p.qualified[1],p.qualified[2]]]);
    expect(p.fixtures.every(f=>f.neutral)).toBe(true);
    expect(s.phase).toBe('ready'); expect(publicView(s).playoffTheme).toBe(true);
    let done = s;
    while(done.phase !== 'finished') done = auto(start(done));
    expect(done.results).toEqual(original); expect(done.playoffs!.results).toHaveLength(3);
    expect(done.playoffs!.champion).toBeTruthy(); expect(done.offers.length).toBeLessThanOrEqual(2);
  });
  it('automatically completes the cup for a non-qualifier without replacing their last match', () => {
    const s=league('outside',8);createPlayoffs(s);
    expect(s.phase).toBe('finished');expect(s.playoffs!.results).toHaveLength(3);
    expect(publicView(s).playoffTheme).toBe(false);expect(s.lastMatch).toBeUndefined();
    expect(s.reputation).toBe(20 + seasonBonus(s.clubId,8));
  });
  it('shows knockout fixtures and penalty winners in the career calendar', () => {
    const s=league('calendar');createPlayoffs(s);
    while(s.phase!=='finished') Object.assign(s,auto(start(s)));
    const view=publicView(s), fixtures=calendarFixtures(view);
    expect(fixtures.some(f=>f.stage==='semifinal' && f.neutral && f.result)).toBe(true);
    expect(resultOutcome({id:'p',round:15,home:'h',away:'a',homeGoals:1,awayGoals:1,winner:'h'},'h')).toBe('win');
    expect(resultOutcome({id:'p',round:15,home:'h',away:'a',homeGoals:1,awayGoals:1,winner:'h'},'a')).toBe('loss');
  });
  it('removes home advantage without changing ordinary league simulation', () => {
    const h=clubs[0],a=clubs[1],hs={formation:'4-4-2',tactic:'balanced',lineup:bestLineup(h,'4-4-2')} as const;
    const homeSelection={...hs,lineup:[...hs.lineup]}, awaySelection={...hs,lineup:bestLineup(a,'4-4-2')};
    const m=simulateMatch({id:'neutral',round:15,home:h.id,away:a.id},h,a,homeSelection,awaySelection,0,0,'neutral','',{neutral:true});
    const home=strength(h,homeSelection),away=strength(a,awaySelection);
    expect(m.homeExpected).toBeCloseTo(1.3*home.attack/away.defense);
  });
  it('ends early and decides sudden death only after equal attempts', () => {
    expect(shootoutWinner('h','a',attempts([true,true,true],[false,false,false]))).toBe('h');
    expect(shootoutWinner('h','a',attempts([true,true,true,true,true,true],[true,true,true,true,true]))).toBeNull();
    expect(shootoutWinner('h','a',attempts([true,true,true,true,true,true],[true,true,true,true,true,false]))).toBe('h');
    expect(shootoutWinner('h','a',attempts(Array(8).fill(true),Array(8).fill(true)))).toBeNull();
  });
  it('stores a drawn match separately from penalty results and rejects a replayed kick', () => {
    const s=league('tanda');createPlayoffs(s);let playing=start(s);
    // Resolve all regulation chances to misses to force a shootout through a real command.
    for(const m of playing.pending!) for(const shot of m.shots) { shot.resolved=true;shot.goal=false; }
    const moment=playing.pending![0].shots[0];moment.resolved=false;moment.controlled=true;moment.kind='dt';
    playing=transition(playing,{type:'decide',season:1,round:15,eventId:moment.id,quality:50});
    const kick=nextShot(playing)!; expect(kick.id).toContain('-pen-');
    expect(publicView(playing).match!.shootout).not.toBeNull();
    const command={type:kick.kind==='attack'?'shoot':'defend',season:1,round:15,eventId:kick.id,direction:'left',precision:80} as const;
    const confirmed=transition(playing,command);
    expect(playing.pending!.find(m=>m.shootout)?.shootout!.attempts[0].resolved).toBe(false);
    expect(publicView(confirmed)).toEqual(publicView(structuredClone(confirmed)));
    expect(()=>transition(confirmed,command)).toThrow('STALE_EVENT');
    expect(JSON.stringify(publicView(confirmed))).not.toMatch(/"(roll|keeper|automaticDirection|seed)":/);
    const finished=auto(confirmed);
    const result=finished.playoffs!.results.find(r=>r.id===playing.pending!.find(m=>m.shootout)!.id)!;
    expect(result.homeGoals).toBe(0);expect(result.awayGoals).toBe(0);expect(result.homePenalties).toBeDefined();expect(result.winner).toBeTruthy();
  });
  it('rewards a title once, persists Continue and archives the cup on next season', () => {
    let winner: GameState | undefined;
    for(let i=0;i<50&&!winner;i++) {
      let s=league('win'+i);createPlayoffs(s);
      while(s.phase!=='finished') s=auto(start(s));
      if(s.playoffs!.champion===s.clubId) winner=s;
    }
    expect(winner).toBeDefined();const s=winner!;
    expect(s.reputation).toBe(20+seasonBonus(s.clubId,1)+5);
    expect(publicView(s).playoffTheme).toBe(true);
    expect(()=>transition(s,{type:'nextSeason',season:1,offerClubId:null})).toThrow('CELEBRATION_PENDING');
    const done=transition(s,{type:'celebrate',season:1});
    expect(publicView(done).playoffTheme).toBe(false);
    expect(transition(done,{type:'celebrate',season:1}).reputation).toBe(done.reputation);
    const next=transition(done,{type:'nextSeason',season:1,offerClubId:null});
    expect(next.playoffs).toBeUndefined();expect(next.history[0].playoffs!.champion).toBe(s.clubId);
  });
  it('preserves legacy finished careers and adds playoffs to a legacy league after its last round', () => {
    const old=league('legacy',8);old.phase='finished';delete old.playoffs;
    expect(publicView(old).playoffs).toBeNull();
    expect(transition(old,{type:'nextSeason',season:1,offerClubId:null}).season).toBe(2);
    old.phase='ready';old.round=14;old.results=old.results.filter(r=>r.round<14);
    expect(auto(start(old)).playoffs).toBeDefined();
  });
  it('makes quality and correct reads improve the respective penalty role', () => {
    const shot={attack:60,saves:60,keeper:'left',automaticDirection:'right',automaticPrecision:60,kind:'attack',roll:.8} as Shot;
    const good=structuredClone(shot),bad=structuredClone(shot);resolvePenalty(good,'right',100);resolvePenalty(bad,'left',0);
    expect(good.goal).toBe(true);expect(bad.goal).toBe(false);
    shot.kind='defense';shot.roll=.6;const save=structuredClone(shot),miss=structuredClone(shot);resolvePenalty(save,'right',100);resolvePenalty(miss,'left',0);
    expect(save.goal).toBe(false);expect(miss.goal).toBe(true);
  });
});
