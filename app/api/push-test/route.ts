import { createClient } from "@supabase/supabase-js";
import { appleSubscription } from "@/lib/pushTest";

const dev = "https://nnyjgksukpklobtmcqwt.supabase.co";

// Use the caller's Dev JWT so Postgres performs the ownership checks.
// No signing keys or elevated database credentials belong in Vercel.
export async function POST(request: Request) {
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (process.env.VERCEL_ENV !== "preview" || process.env.VERCEL_GIT_COMMIT_REF !== "feat/iphone-pwa" ||
      process.env.NEXT_PUBLIC_SUPABASE_URL !== dev || !key) return new Response(null,{status:404});
  const authorization = request.headers.get("authorization");
  if (!authorization?.match(/^Bearer \S+$/i)) return new Response(null,{status:401});
  const client = createClient(dev,key,{
    global:{headers:{Authorization:authorization}},
    auth:{persistSession:false,autoRefreshToken:false},
  });
  if (Number(request.headers.get("content-length")) > 4096) return new Response(null,{status:413});
  const input = await request.json().catch(()=>null);
  const cmd = input?.action;
  let args = {};
  if (cmd === "register") {
    const sub = appleSubscription(input.subscription);
    if (!sub) return new Response(null,{status:400});
    args = {...sub,publicKey:input.publicKey,label:"iPhone"};
  } else if (cmd === "remove" || cmd === "test") {
    args = {id:input.id,occurrence:input.occurrence};
  } else if (cmd !== "list") return new Response(null,{status:400});
  const {data,error,status} = await client.rpc("momentm_devices",{cmd,args});
  if (error) return new Response(null,{status:status===401?401:409});
  if (data?.limited) return new Response(null,{status:429});
  return Response.json(data,{headers:{"Cache-Control":"no-store"}});
}
