import test from "node:test";
import assert from "node:assert/strict";
import { swipeTarget } from "../lib/tabSwipe.ts";

test("swipes follow tab order, move one step and stop at either end",()=>{
  for(let i=0;i<7;i++){
    assert.equal(swipeTarget(i,7,-260,10,300,390),i===6?null:i+1);
    assert.equal(swipeTarget(i,7,105,4,200,390),i===0?null:i-1);
  }
  assert.equal(swipeTarget(-1,7,-120,0,200,390),null);
});
test("ignore small, vertical, diagonal and slow drags",()=>{
  for(const [x,y,t] of [[30,0,180],[80,220,200],[-100,82,400],[150,0,950]]) {
    assert.equal(swipeTarget(3,7,x,y,t,390),null);
  }
});
