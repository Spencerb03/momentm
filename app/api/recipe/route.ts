import {createClient} from "@supabase/supabase-js";
import {parseRecipe,recipeSites} from "@/lib/recipeImport";

function allowed(url:URL){
  return url.protocol==="https:" && !url.port && !url.username && !url.password &&
    recipeSites.some(site=>url.hostname===site || url.hostname==="www."+site);
}

class ImportError extends Error {}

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
    if([401,403,429].includes(res.status)) throw new ImportError("This site declined the request. Copy the recipe from your browser and paste it below.");
    if(res.status===404) throw new ImportError("Page not found. Check the recipe link.");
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
    let found=false;
    for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
      if(!/application\/ld\+json/i.test(match[1])) continue;
      let data;
      try {data=JSON.parse(match[2]);} catch {continue;}
      for(const block of [data].flat()){
        for(const item of [block,...(Array.isArray(block?.["@graph"])?block["@graph"]:[])]){
          if([item?.["@type"]].flat().includes("Recipe")){
            found=true;
            try {return parseRecipe({...item,ingredients:undefined},url.origin+url.pathname);}
            catch {continue;}
          }
        }
      }
    }
    throw new ImportError(found?"The page is missing a clear serving count or nutrition panel. Paste the text and fill in the missing fields.":"No readable recipe data found. Paste the recipe text instead.");
  }
  throw Error();
}

export async function POST(request:Request){
  const token=request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if(!token || !(await createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!).auth.getUser(token)).data.user)
    return Response.json({error:"Sign in to import a link."},{status:401});
  try {
    const raw=String((await request.json()).url).trim();
    const link=raw.match(/https?:\/\/[^\s)<>]+/i)?.[0]??"https://"+raw;
    const url=new URL(link.replace(/^http:/i,"https:"));
    url.search="";url.hash="";
    if(!allowed(url)) throw new ImportError("This website isn’t supported for direct links. Paste the recipe text below.");
    return Response.json(await load(url));
  } catch (err) {
    return Response.json({error:err instanceof ImportError?err.message:"Couldn’t load the page. Check the link or paste the recipe text."},{status:422});
  }
}
