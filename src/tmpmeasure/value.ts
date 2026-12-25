import { playGame, testSetup } from "@blipit/engine/testing";
const [,,mode,n]=process.argv; let d=0,d2=0,r=0;
for(let s=1;s<=+n;s++){ const setup:any=structuredClone(testSetup(s,{spread:3}));
 for(const t of [0,1]){ const side=(s%2===t); for(const p of Object.values(setup.teams[t].players) as any[]){ p.throws="R"; p.bats="R";
   if(mode==="hand"&&side)p.bats="L"; if(mode==="contact"&&side)p.ratings.contact+=8; if(mode==="power"&&side)p.ratings.power+=8; if(mode==="speed"&&side)p.ratings.speed+=8;
   if(mode==="field"&&side)p.ratings.fielding+=8; } }
 const sc=playGame(setup).game.now.score; const x=s%2===0? sc[0]-sc[1]:sc[1]-sc[0]; d+=x;d2+=x*x;r+=sc[0]+sc[1]; }
console.log(mode,"runs per game gained",(d/+n).toFixed(3),"se",Math.sqrt((d2/+n)/+n).toFixed(3),"runs",(r/2/+n).toFixed(2));
