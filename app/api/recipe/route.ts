import {createClient} from "@supabase/supabase-js";
import {parseRecipe,recipeSites} from "@/lib/recipeImport";

function allowed(url:URL){
  return url.protocol==="https:" && !url.port && !url.username && !url.password &&
    recipeSites.some(site=>url.hostname===site || url.hostname==="www."+site);
}

async function load(url:URL){
  const signal=AbortSignal.timeout(9000);
  for(let i=0;i<4;i++){
    if(!allowed(url)) throw Error();
    const res=await fetch(url,{redirect:"manual",signal,cache:"no-store",headers:{Accept:"text/html"}});
    const location=res.headers.get("location");
    if(res.status>=300 && res.status<400 && location){
      await res.body?.cancel();
      url=new URL(location,url);
      continue;
    }
    if(!res.ok || !res.body || !res.headers.get("content-type")?.includes("text/html")) throw Error();
    const reader=res.body.getReader(),decoder=new TextDecoder();
    let html="",bytes=0;
    try {
      while(true){
        const {value,done}=await reader.read();
        if(done) break;
        bytes+=value.length;
        if(bytes>4000000) throw Error();
        html+=decoder.decode(value,{stream:true});
      }
    } finally {await reader.cancel();}
    for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
      if(!/application\/ld\+json/i.test(match[1])) continue;
      let data;
      try {data=JSON.parse(match[2]);} catch {continue;}
      for(const block of [data].flat()){
        for(const item of [block,...(Array.isArray(block?.["@graph"])?block["@graph"]:[])]){
          if([item?.["@type"]].flat().includes("Recipe")) return parseRecipe(item,url.origin+url.pathname);
        }
      }
    }
    break;
  }
  throw Error();
}

export async function POST(request:Request){
  const token=request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if(!token || !(await createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!).auth.getUser(token)).data.user)
    return Response.json({error:"Sign in to import a link."},{status:401});
  try {
    const url=new URL((await request.json()).url);
    url.search="";url.hash="";
    if(!allowed(url)) throw Error();
    return Response.json(await load(url));
  } catch {
    return Response.json({error:"Couldn’t read a complete recipe and nutrition panel. Try the paste option."},{status:422});
  }
}
