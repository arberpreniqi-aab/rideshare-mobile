const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { spawn, spawnSync } = require("node:child_process");
const { randomBytes, randomInt, randomUUID } = require("node:crypto");
const { setTimeout: pause } = require("node:timers/promises");
const root = path.resolve(__dirname, "..");
// Use the configured Neon database with fixture rows and a local test server.
require("@next/env").loadEnvConfig(root);
const { neon } = require("@neondatabase/serverless");
const { encode } = require("next-auth/jwt");
if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL in the local environment.");
const sql = neon(process.env.DATABASE_URL);
const run = randomUUID();
const trips = ["java12-f6-a-"+run,"java12-f6-b-"+run];
const roles = ["shofer","udhetar","udhetar","udhetar"];
const identities = roles.map((role,i)=>({
  id:String(600000000000+i*100000000000+randomInt(1000000000,99000000000)),
  name:"Java12-F6-"+i+"-"+run,
  role
}));
const [driver,...riders] = identities;
const secret = randomBytes(32).toString("hex");
const directory = fs.mkdtempSync(path.join(os.tmpdir(),"rideshare-phase6-"));
const evidence = {timestamp:new Date().toISOString(),profiles:identities,trips,rounds:[]};
let server, logs="", stage="startup", committed=false;
async function portNumber() {
  const listener=net.createServer();
  await new Promise((resolve,reject)=>listener.once("error",reject).listen(0,"127.0.0.1",resolve));
  const port=listener.address().port;
  await new Promise(resolve=>listener.close(resolve));
  return port;
}
async function snapshot(trip) {
  const [rows]=await sql.transaction([sql.query(
    "SELECT k.id::text AS id,k.udhetari_id,k.statusi,u.vende,COALESCE((SELECT json_agg(n.id::text ORDER BY n.id) FROM public.njoftimet n WHERE n.kerkesa_id=k.id AND n.lloji='e_pranuar'),'[]'::json) AS njoftimet FROM public.udhetimet u JOIN public.kerkesat k ON k.udhetimi_id=u.id WHERE u.id=$1 AND u.shofer_id=$2 ORDER BY k.id",
    [trip,driver.id])],{readOnly:true});
  return rows;
}
async function sessionCookie(person) {
  return "next-auth.session-token="+await encode({token:{sub:person.id,name:person.name},secret,maxAge:600});
}
function safeError(e) {
  return {name:e.name, code:e.code ?? e.sourceError?.cause?.code ?? null,
    message:e.name === "AssertionError" ? e.message.split("\n")[0].slice(0,200) : undefined};
}
(async () => {
 try {
  for (const part of ["src", "package.json", "tsconfig.json", "aplikacioni/src"]) {
    fs.cpSync(path.join(root,part),path.join(directory,part),{recursive:true});
  }
  fs.symlinkSync(path.join(root,"node_modules"),path.join(directory,"node_modules"),process.platform === "win32" ? "junction" : "dir");
  const port = await portNumber();
  const base = "http://127.0.0.1:" + port;
  server = spawn(process.execPath,[path.join(root,"node_modules/next/dist/bin/next"),"dev","--webpack","--hostname","127.0.0.1","--port",String(port)],{
    cwd:directory, windowsHide:true,
    env:{...process.env,NEXTAUTH_SECRET:secret,NEXTAUTH_URL:base,GITHUB_ID:"phase6-local",GITHUB_SECRET:"phase6-local",NEXT_TELEMETRY_DISABLED:"1"},
    stdio:["ignore","pipe","pipe"]
  });
  for (const stream of [server.stdout,server.stderr]) stream.on("data", buf => { logs = (logs + buf.toString()).slice(-6000); });
  stage = "health";
  let ready = false;
  for (let i=0;i<80;i++) {
    if (server.exitCode !== null) throw Error("local server exited");
    try {
      const res = await fetch(base + "/api/auth/session", {signal:AbortSignal.timeout(3000)});
      if (res.status===200) { ready=true; break; }
    } catch {}
    await pause(400);
  }
  assert.equal(ready,true,"local Next server did not become ready");
  // Insert unique fixture rows in one transaction, before starting any HTTP tests.
  stage="fixture";
  await sql.transaction([
    ...identities.map(p=>sql.query("INSERT INTO public.profilet(github_id,emri,roli) VALUES ($1,$2,$3)",[p.id,p.name,p.role])),
    ...trips.flatMap(trip=>[sql.query("INSERT INTO public.udhetimet(id,nisja,destinacioni,ora,vendtakimi,vende,shofer_id) VALUES ($1,'TEST Java 12 Faza 6','Destinacion fiktiv','08:00','Piketakim fiktiv',1,$2)",[trip,driver.id]),
      ...riders.slice(0,2).map(person=>sql.query("INSERT INTO public.kerkesat(udhetimi_id,udhetari_id,statusi) VALUES ($1,$2,'ne_pritje')",[trip,person.id]))])
  ]);
  committed=true;
  const cookies=await Promise.all(identities.map(sessionCookie));
  const pathFor=trip=>base+"/api/udhetimet/"+trip+"/gjendja";
  async function get(trip,i) {
    const response=await fetch(pathFor(trip),{headers:{Cookie:cookies[i]},cache:"no-store",signal:AbortSignal.timeout(40000)});
    const data=await response.json();
    return {http:response.status,role:data.roli,vende:data.vende,kerkesat:data.kerkesat?.map(({id,statusi})=>({id,statusi}))};
  }
  async function post(trip,id) {
    const start=Date.now(), timer=performance.now();
    const response=await fetch(pathFor(trip),{method:"POST",headers:{Cookie:cookies[0],"Content-Type":"application/json"},body:JSON.stringify({veprimi:"prano",kerkesaId:id}),signal:AbortSignal.timeout(40000)});
    const body=await response.json();
    return {id,started:new Date(start).toISOString(),ended:new Date().toISOString(),durationMs:Math.round(performance.now()-timer),http:response.status,body};
  }
  stage="warmup";
  assert.equal((await get(trips[0],0)).http,200);
  async function observe(gatePid) {
    const [rows]=await sql.transaction([sql.query(
      "WITH RECURSIVE waiting(pid,ancestor,depth) AS (SELECT a.pid, unnest(pg_blocking_pids(a.pid)), 1 FROM pg_stat_activity a WHERE a.datname=current_database() AND a.wait_event_type='Lock' AND a.query LIKE '%public.prano_kerkesen(k.id,%' UNION ALL SELECT w.pid, unnest(pg_blocking_pids(w.ancestor)), w.depth+1 FROM waiting w WHERE w.depth < 8 AND w.ancestor <> $1::int) SELECT clock_timestamp() AS at, COALESCE(array_agg(DISTINCT pid), ARRAY[]::int[]) AS pids FROM waiting WHERE ancestor=$1::int",
      [gatePid])],{readOnly:true});
    return rows[0];
  }
  for (const [i,trip] of trips.entries()) {
    const before=await snapshot(trip);
    assert.equal(before.length,2);
    assert.ok(before.every(k=>k.statusi==="ne_pritje"&&k.vende===1&&k.njoftimet.length===0));
    const byRider=riders.slice(0,2).map(rider=>before.find(row=>row.udhetari_id===rider.id).id);
    const order=i===0?byRider:[...byRider].reverse();
    const round={trip,before,order};
    evidence.rounds.push(round);
    stage="gate-"+i;
    const marker="/* java12-f6-gate-"+run+"-"+i+" */";
    // Hold the fixture row until both acceptance calls can be observed waiting.
    const gate=sql.transaction([
      sql.query("SELECT id FROM public.udhetimet WHERE id=$1 AND shofer_id=$2 FOR UPDATE",[trip,driver.id]),
      sql.query("SELECT pg_sleep(9) "+marker,[])
    ]).then(()=>({ok:true}),e=>({ok:false,error:safeError(e)}));
    let gatePid;
    for (let j=0;j<30 && !gatePid;j++) {
      const [rows]=await sql.transaction([sql.query(
        "SELECT pid FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid() AND wait_event='PgSleep' AND query LIKE $1",
        ["%"+marker+"%"])],{readOnly:true});
      gatePid=rows[0]?.pid;
      if(!gatePid) await pause(150);
    }
    if(!gatePid){round.gate=await gate;throw Error("gate not observed");}
    round.gatePid=gatePid;
    stage="parallel-"+i;
    const parallel=Promise.all(order.map(id=>post(trip,id))).then(results=>({results}),e=>({error:safeError(e)}));
    for (let j=0;j<35;j++) {
      const sample=await observe(gatePid);
      if (sample.pids.length>=2) {round.overlap=sample;break;}
      await pause(125);
    }
    round.gate=await gate;
    Object.assign(round,await parallel);
    assert.equal(round.gate.ok,true);
    assert.equal(round.overlap?.pids.length,2,"both server requests must wait simultaneously in Neon");
    assert.equal(round.results?.length,2);
    assert.deepEqual(round.results.map(x=>x.http).sort(),[200,409]);
    assert.ok(Date.parse(round.overlap.at)>=Math.max(...round.results.map(x=>Date.parse(x.started)))-1000);
    assert.ok(Date.parse(round.overlap.at)<=Math.min(...round.results.map(x=>Date.parse(x.ended)))+1000);
    round.after=await snapshot(trip);
    const winner=round.results.find(x=>x.http===200);
    const loser=round.results.find(x=>x.http===409);
    assert.deepEqual(winner.body,{sukses:true});
    assert.equal(round.after.find(k=>k.id===winner.id).statusi,"e_pranuar");
    assert.equal(round.after.find(k=>k.id===loser.id).statusi,"ne_pritje");
    assert.ok(round.after.every(k=>k.vende===0));
    assert.equal(round.after.find(k=>k.id===winner.id).njoftimet.length,1);
    assert.equal(round.after.find(k=>k.id===loser.id).njoftimet.length,0);
    stage="fresh-reads-"+i;
    round.reads=await Promise.all([0,1,2].map(j=>get(trip,j)));
    for(const [j,read] of round.reads.entries()) {
      assert.equal(read.http,200);
      assert.equal(read.role,roles[j]);
      assert.equal(read.vende,0);
      const visible=round.after.filter(k=>j===0||k.udhetari_id===identities[j].id).map(({id,statusi})=>({id,statusi}));
      assert.deepEqual(read.kerkesat,visible);
    }
  }
  stage="third-request-at-zero";
  const trip=trips[1];
  const created=await sql.query("INSERT INTO public.kerkesat(udhetimi_id,udhetari_id,statusi) SELECT id,$2,'ne_pritje' FROM public.udhetimet WHERE id=$1 AND shofer_id=$3 AND vende=0 RETURNING id::text",[trip,riders[2].id,driver.id]);
  assert.equal(created.length,1);
  const id=created[0].id;
  const before=await snapshot(trip);
  const attempt=await post(trip,id);
  const after=await snapshot(trip);
  const thirdRead=await get(trip,3);
  evidence.zero={trip,id,before,attempt,after,thirdRead};
  assert.equal(attempt.http,409);
  assert.deepEqual(after,before);
  assert.deepEqual(thirdRead,{http:200,role:"udhetar",vende:0,kerkesat:[{id,statusi:"ne_pritje"}]});
  evidence.passed=true;
 } catch (e) {
  evidence.failure={stage,...safeError(e)};
  const safeLines=logs.split(/\r?\n/).filter(line=>/Ready|Compil|Error|GET |POST /.test(line))
    .map(line=>line.replace(/postgres(?:ql)?:\/\/\S+/gi,"[redacted]"))
    .filter(line=>!line.includes(process.env.DATABASE_URL) && !line.includes(secret));
  evidence.serverDiagnostics=safeLines.slice(-8);
  process.exitCode=1;
 } finally {
  // Limit cleanup to the generated fixture trips and profiles.
  if (committed) {
   try {
    const [n,k,u,...p]=await sql.transaction([
     sql.query("DELETE FROM public.njoftimet n USING public.kerkesat k, public.udhetimet u WHERE n.kerkesa_id=k.id AND n.marresi_id=k.udhetari_id AND k.udhetimi_id=u.id AND u.id=ANY($1::text[]) AND u.shofer_id=$2 AND k.udhetari_id=ANY($3::text[]) RETURNING n.id",[trips,driver.id,riders.map(r=>r.id)]),
     sql.query("DELETE FROM public.kerkesat k USING public.udhetimet u WHERE k.udhetimi_id=u.id AND u.id=ANY($1::text[]) AND u.shofer_id=$2 AND k.udhetari_id=ANY($3::text[]) RETURNING k.id",[trips,driver.id,riders.map(r=>r.id)]),
     sql.query("DELETE FROM public.udhetimet WHERE id=ANY($1::text[]) AND shofer_id=$2 AND nisja='TEST Java 12 Faza 6' RETURNING id",[trips,driver.id]),
     ...identities.map(p=>sql.query("DELETE FROM public.profilet WHERE github_id=$1 AND emri=$2 RETURNING github_id",[p.id,p.name]))
    ]);
    evidence.cleanup={njoftimet:n.length,kerkesat:k.length,udhetimet:u.length,profilet:p.flat().length};
    assert.equal(u.length,2);assert.equal(p.flat().length,4);
   }catch(e){evidence.cleanupFailure=safeError(e);process.exitCode=1;}
  }
  if (server?.pid && server.exitCode === null) {
    if (process.platform === "win32") {
      spawnSync("taskkill.exe", ["/PID", String(server.pid), "/T", "/F"], {
        windowsHide: true,
        stdio: "ignore",
      });
    } else {
      server.kill();
    }
  }
  const nodeModules = path.join(directory,"node_modules");
  if (fs.existsSync(nodeModules)) fs.unlinkSync(nodeModules);
  if (path.dirname(directory) === os.tmpdir() && path.basename(directory).startsWith("rideshare-phase6-")) {
    try { fs.rmSync(directory,{recursive:true,force:true,maxRetries:3,retryDelay:150}); } catch {}
  }
  console.log(JSON.stringify(evidence,null,2));
 }
})().catch(e => { console.log(JSON.stringify({fatal:safeError(e)})); process.exitCode=1; });
