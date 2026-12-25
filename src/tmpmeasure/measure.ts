import { SeasonTally, ManagingTally, testSetup, TEAM_KINDS, playGame } from "@blipit/engine/testing";
import { playerLooks } from "@blipit/league";
import { generateLeagueTeams } from "@feat/league/autogen/generateLeagueTeams";
import { customMatchup } from "@test/helpers/metricsTeams";
import { startNewEngineGame } from "@test/helpers/newEngine";
const [,, first="0", games="60", relief="8", bench="4"] = process.argv;
const mk=(league:number)=> (generateLeagueTeams({count:8,theme:"whimsical",parity:"balanced",masterSeed:`majors-${league}`,autogenSubSeed:"teams",
  rosterMinimums:{lineup:9,bench:+bench,startingPitchers:5,reliefPitchers:+relief}} as any) as any[]).map((team)=>{
  const {lineup,bench=[],pitchers}=team.roster; const looks=playerLooks(team.id,{hitters:[...lineup,...bench],pitchers});
  const w=(p:any)=>({...p,look:looks.get(p.id)});
  return {...team,roster:{...team.roster,lineup:lineup.map(w),bench:bench.map(w),pitchers:pitchers.map(w)}};});
const T=new ManagingTally(); const S=new SeasonTally(); const P:Record<string,number>={};
let teams=mk(Math.floor(+first/40));
for(let g=+first; g<+first + +games; g++){
  if(g%40===0) teams=mk(g/40);
  const day=Math.floor(g/8);
  const [a,h]=[teams[g%8],teams[(g+1+(day%7))%8]].map((team:any)=>{const p=[...team.roster.pitchers];const [s]=p.splice(day%5,1);return {...team,roster:{...team.roster,pitchers:[s,...p]}};});
  if(process.env.KIND){ const k=process.env.KIND; const su:any=structuredClone(testSetup(g+1,{spread:/^\d/.test(k)?+k:(TEAM_KINDS as any)[k]}));
    if(process.env.STYLE){const z=JSON.parse(process.env.STYLE); for(const t of su.teams) t.manager=z;} T.play(su); if(process.env.SEASON) S.play(su); continue; }
  const {setup,teams:sheets,pitcherRoles}=customMatchup(a,h);
  const s:any=startNewEngineGame(1+g,{...setup,teams:sheets,pitcherRoles}).session().running.game.setup;
  if(process.env.STYLE){const z=JSON.parse(process.env.STYLE); for(const t of s.teams) t.manager=z;}
  if(process.env.PERSON){ const r=playGame(s,{first:[{do:"takeSeat",seat:{side:1,role:"manager"}}],answer:(q:any)=>{P[q.kind]=(P[q.kind]??0)+1;return {question:q.id,by:"skip"} as any;}}); T.teams+=2; continue; }
  T.play(s);
  if(process.env.TIRED) {} if(process.env.SEASON) S.play(s);
}
process.stdout.write(JSON.stringify({teams:T.teams,counts:{...T.counts,...Object.fromEntries(Object.entries(P).map(([k,v])=>['ask '+k,v]))},sums:(T as any).sums,S:process.env.SEASON?{line:(S as any).line,more:(S as any).more,runs:(S as any).runs,counts:(S as any).counts}:null})+"\n");
