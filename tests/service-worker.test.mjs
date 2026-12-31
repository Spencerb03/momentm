import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const code = readFileSync(new URL("../public/sw.js",import.meta.url),"utf8");
const origin = "https://example.org";
const handlers = {};
const calls = [];
const fallback = new Response("offline");
const self = {location:{origin},addEventListener:(name,fn)=>{ handlers[name]=fn; }};
runInNewContext(code,{
  self, URL, Response,
  caches:{match:async key=>key==="/offline.html"?fallback:undefined},
  fetch:async (request,opts)=>{
    calls.push(opts.cache);
    if(request.url.endsWith("/offline")) throw Error("No connection");
    return new Response("current");
  },
});
function request(url,method="GET",mode="navigate") {
  let response;
  handlers.fetch({request:{url,method,mode},respondWith:r=>{response=r;}});
  return response;
}

test("never intercept database, API, POST or client navigation data",()=>{
  assert.equal(request("https://example.net/data"),undefined);
  assert.equal(request(origin+"/api/food"),undefined);
  assert.equal(request(origin+"/today","POST"),undefined);
  assert.equal(request(origin+"/today?_rsc=1","GET","cors"),undefined);
});
test("online documents use the network and failed navigation gets the public fallback",async()=>{
  assert.equal(await (await request(origin+"/today")).text(),"current");
  assert.equal(await request(origin+"/offline"),fallback);
  assert.deepEqual(calls,["no-store","no-store"]);
});

test("test alert preserves an open draft or opens notification settings", async()=>{
  let action;
  self.clients = {matchAll:async()=>[{focus:()=>{action="focus";}}],openWindow:url=>{action=url;}};
  const click=()=>new Promise(resolve=>handlers.notificationclick({
    notification:{tag:"momentm-device-test",close(){}},waitUntil:resolve,
  }));
  await click();
  assert.equal(action,"focus");
  self.clients.matchAll=async()=>[];
  await click();
  assert.equal(action,"/settings#notifications");
});

test("background push displays an alert without an open window and taps open settings", async()=>{
  let shown, action;
  self.registration={showNotification:async(title,options)=>{shown={title,...options};}};
  self.clients={matchAll:async()=>[],openWindow:url=>{action=url;}};
  await new Promise(resolve=>handlers.push({waitUntil:resolve}));
  assert.equal(shown.title,"MOMENTM");
  assert.equal(shown.tag,"momentm-background-test");
  await new Promise(resolve=>handlers.notificationclick({
    notification:{tag:shown.tag,close(){}},waitUntil:resolve,
  }));
  assert.equal(action,"/settings#notifications");
});
