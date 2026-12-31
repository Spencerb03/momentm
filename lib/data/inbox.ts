import {supabase} from "@/lib/supabase";
export type Notice={id:string;category:string;title:string;body:string;path:string;sent:string;seen:boolean;detail?:string;actionable:boolean};
export async function inbox(cmd="list",key="",delay=0){
 if(!supabase)throw Error("Offline");
 const {data,error}=await supabase.rpc("momentm_inbox",{cmd,item:key,delay});
 if(error)throw Error(error.message);
 return data as {entries:Notice[];badge:number};
}
