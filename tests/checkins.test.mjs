import test from "node:test";
import assert from "node:assert/strict";
import { decision } from "../lib/checkins.ts";

const item={user:"a",habit:"water",date:"2026-12-28",value:28,base:null};
const row={user_id:"a",habit_id:"water",log_date:item.date,value:16,id:"one",updated_at:"v1"};
const edit={...item,base:{id:row.id,updated_at:row.updated_at}};

test("replay after an interrupted acknowledgement is idempotent",()=>{
  assert.equal(decision(item,null),"insert");
  assert.equal(decision(item,{...row,value:"28"}),"done");
  assert.equal(decision(item,row),"conflict");
});
test("only update an unchanged original row",()=>{
  assert.equal(decision(edit,row),"update");
  assert.equal(decision(edit,{...row,updated_at:"v2"}),"conflict");
  assert.equal(decision(edit,{...row,id:"new"}),"conflict");
  assert.equal(decision(edit,null),"conflict");
});
test("never accept another account or day as a replay",()=>{
  assert.equal(decision(edit,{...row,user_id:"b",value:28}),"conflict");
  assert.equal(decision(edit,{...row,log_date:"2026-12-27",value:28}),"conflict");
});
