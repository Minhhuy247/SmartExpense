import test from "node:test";
import assert from "node:assert/strict";
import { collectNewNotifications, createNotificationSound } from "../src/notification-live.js";
test("Chỉ hiện/phát âm báo cho thông báo chưa từng nhận và chưa đọc",()=>{
  const seen=new Set(["old"]);
  const rows=[{id:"new",is_read:false},{id:"old",is_read:false},{id:"read",is_read:true}];
  assert.deepEqual(collectNewNotifications(seen,rows).map(x=>x.id),["new"]);
  assert.deepEqual(collectNewNotifications(seen,rows),[]);
  assert.deepEqual(collectNewNotifications(seen,[{id:"read",is_read:false}]),[]);
});
test("Âm báo không phát trước thao tác mở khóa của trình duyệt",async()=>{
  const sound=createNotificationSound();
  assert.equal(sound.play(),false);
  await sound.unlock();
  sound.close();
});

test("Âm báo phát hai nốt sau khi AudioContext được mở khóa", async () => {
  const previous=globalThis.AudioContext;
  const frequencies=[], starts=[];
  globalThis.AudioContext=class {
    state="suspended";
    currentTime=2;
    destination={};
    async resume(){this.state="running";}
    async close(){this.state="closed";}
    createOscillator(){return {frequency:{setValueAtTime:(v)=>frequencies.push(v)},connect(g){return g;},start:(t)=>starts.push(t),stop(){}};}
    createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}
  };
  try {
    const sound=createNotificationSound();
    assert.equal(sound.play(),false);
    await sound.unlock();
    assert.equal(sound.play(),true);
    assert.deepEqual(frequencies,[700,950]);
    assert.deepEqual(starts,[2,2.13]);
    sound.close();
    assert.equal(sound.play(),false);
  } finally {
    if (previous === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext=previous;
  }
});
