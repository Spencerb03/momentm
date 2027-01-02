import {supabase} from "@/lib/supabase";

export type AwardSnapshot={
  history:{id:string;date:string;seen:boolean}[];
  summary:boolean;
  metrics:{series:Record<string,number>;week:number;month:number};
};
export async function loadAwards(markSeen:boolean):Promise<AwardSnapshot>{
  if(!supabase)throw Error("Account unavailable");
  const {data,error}=await supabase.rpc("momentm_awards",{
    zone_name:Intl.DateTimeFormat().resolvedOptions().timeZone,mark_seen:markSeen
  });
  if(error)throw Error(error.code==="PGRST202"?"Award tracking needs the Phase 2 database update.":"Couldn’t sync awards. Reconnect and try again.");
  return data as AwardSnapshot;
}
