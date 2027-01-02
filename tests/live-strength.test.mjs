import test from "node:test";
import assert from "node:assert/strict";
import {blankRow,completed,editSet,priorRows,validSet} from "../lib/liveStrength.ts";

const lift={id:"a",name:"Press",unit:"lb",paired:true,rows:[blankRow(),blankRow(),blankRow()]};
test("only checked sets contribute, and paired weights round-trip",()=>{
  const filled=editSet(editSet(lift,0,"weight","25"),0,"reps","8");
  assert.deepEqual(completed(filledArray(filled)),[]);
  filled.rows[0].done=true;
  const saved=completed(filledArray(filled));
  assert.equal(saved.length,1);
  assert.equal(saved[0].weight*saved[0].reps,400);
  assert.equal(priorRows(saved,"lb",true)[0].weight,"25");
});
function filledArray(value){return JSON.parse(JSON.stringify([value]));}
test("upcoming suggestions and manually adjusted sets remain independent",()=>{
  const history=priorRows([{sets:1,reps:6,weight:80,unit:"lb"}],"lb",true);
  const changed=editSet({...lift,rows:[...lift.rows,...history]},1,"weight","35");
  const result=editSet(changed,0,"weight","30");
  assert.deepEqual(result.rows.map(r=>r.weight),["30","35","30","40"]);
});
test("bodyweight needs positive whole reps and negative loads are rejected",()=>{
  assert.equal(validSet({...blankRow(),reps:"8"}),true);
  assert.equal(validSet({...blankRow(),reps:"8.5"}),false);
  assert.equal(validSet({...blankRow(),reps:"8",weight:"-10"}),false);
});
test("timed holds save seconds without adding repetitions or volume",()=>{
  const rows=[{weight:"",reps:"45",done:true}];
  const [set]=completed([{...lift,name:"Plank",timed:true,paired:false,rows}]);
  assert.equal(set.seconds,45);
  assert.equal(set.reps,0);
  assert.equal(set.weight,0);
});
