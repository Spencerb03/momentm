import { after } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import * as webpush from "web-push";
import { appleSubscription } from "@/lib/pushTest";

const dev = "https://nnyjgksukpklobtmcqwt.supabase.co";
const recent = new Map<string,number>();

export async function POST(request: Request) {
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (process.env.VERCEL_ENV !== "preview" || process.env.VERCEL_GIT_COMMIT_REF !== "feat/iphone-pwa" ||
      process.env.NEXT_PUBLIC_SUPABASE_URL !== dev || !key) return new Response(null,{status:404});
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return new Response(null,{status:401});
  const client = createClient(dev,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error} = await client.auth.getUser(token);
  if (error || !user) return new Response(null,{status:401});
  if (Number(request.headers.get("content-length")) > 4096) return new Response(null,{status:413});
  const input = await request.json().catch(()=>null);
  const vapid = JSON.parse(await readFile(join(process.cwd(), ".preview-vapid.json"),"utf8"));
  if (input?.action === "prepare") return Response.json({publicKey:vapid.publicKey});
  if (input?.action !== "test" || input.publicKey !== vapid.publicKey)
    return new Response(null,{status:409});
  const sub = appleSubscription(input.subscription);
  if (!sub) return new Response(null,{status:400});
  const now = Date.now();
  for (const [id,expires] of recent) if (expires <= now) recent.delete(id);
  if (recent.has(user.id)) return new Response(null,{status:429});
  recent.set(user.id,now+60000);
  after(async()=>{
    await delay(30000);
    try {
      await webpush.sendNotification(sub, JSON.stringify({type:"closed-app-test"}), {
        TTL:120, urgency:"high", timeout:10000,
        vapidDetails:{...vapid,subject:"https://momentm-git-feat-iphone-pwa-momentm1.vercel.app"},
      });
      console.info("Apple accepted the MOMENTM test push");
    } catch (err) {
      // Never log endpoint URLs, authorization headers or subscription keys.
      console.error("Test push failed",err instanceof webpush.WebPushError ? err.statusCode : "transport");
    }
  });
  return Response.json({accepted:true},{status:202});
}
