// The database validates a short-lived, one-use dispatch ticket.
// No client-supplied message, destination, or signing identity is accepted.
import * as push from "npm:web-push@4.0.0";

const url = Deno.env.get("SUPABASE_URL");
const subject = url === "https://ccsmcwzkebypdcyscupc.supabase.co"
  ? "https://momentm-ten.vercel.app"
  : url === "https://nnyjgksukpklobtmcqwt.supabase.co"
    ? "https://momentm-git-feat-iphone-pwa-momentm1.vercel.app"
    : null;
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
async function rpc(method: string, data: object) {
  const res = await fetch(url + "/rest/v1/rpc/momentm_" + method, {
    method: "POST", redirect: "error",
    headers: {apikey:key!, Authorization:"Bearer "+key, "Content-Type":"application/json"},
    body: JSON.stringify(data),
  });
  if (!res.ok) throw Error(method+" failed "+res.status);
  return method === "claim" ? res.json() : null;
}

Deno.serve(async req => {
  if (req.method !== "POST" || !key || !subject)
    return new Response(null,{status:403});
  const body = await req.json().catch(()=>null);
  if (typeof body?.ticket !== "string" || !/^[0-9a-f-]{36}$/.test(body.ticket))
    return new Response(null,{status:403});
  try {
    const batch = await rpc("claim",{nonce:body.ticket,candidate:push.generateVAPIDKeys()});
    if (!batch) return new Response(null,{status:403});
    await Promise.all(batch.jobs.map(async (job: {payload?:object;id:string;endpoint:string;keys:{auth:string;p256dh:string}})=>{
      let code=0;
      try {
        if (!/^https:\/\/web\.push\.apple\.com\/[A-Za-z0-9_./~%+=-]+$/.test(job.endpoint))
          throw Error("Invalid destination");
        const details = push.generateRequestDetails(job, JSON.stringify(job.payload??{type:"closed-app-test"}), {
          TTL:120, urgency:"high", topic:job.id.replaceAll("-",""),
          vapidDetails:{...batch.identity,subject},
        });
        const response = await fetch(job.endpoint,{method:"POST",headers:details.headers,
          body:new Uint8Array(details.body),redirect:"error",signal:AbortSignal.timeout(10000)});
        code=response.status;
        await response.body?.cancel();
      } catch { /* Ambiguous sends are not retried. */ }
      await rpc("finish",{job:job.id,code});
    }));
    return Response.json({processed:batch.jobs.length});
  } catch {
    return new Response("Dispatch failed",{status:500});
  }
});
