import { generateLeagueTeams } from "@feat/league/autogen/generateLeagueTeams";
const t=(generateLeagueTeams({count:8,theme:"whimsical",parity:"balanced",masterSeed:`majors-0`,autogenSubSeed:"teams",rosterMinimums:{lineup:9,bench:4,startingPitchers:5,reliefPitchers:8}} as any) as any[]);
for(const x of t.slice(0,3)){console.log(x.name); for(const p of [...x.roster.lineup,...x.roster.bench]) console.log(p.position,p.handedness,JSON.stringify(p.batting??p.stats??p));
for(const p of x.roster.pitchers) console.log(p.position,p.handedness,p.pitchingRole,JSON.stringify(p.pitching))}
