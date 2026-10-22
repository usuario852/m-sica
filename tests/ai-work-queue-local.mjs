import assert from 'node:assert/strict';
import { enqueueAlbumJob, claimAiJob, completeAiJob, retryAiJob } from '../src/lib/ai/workQueue.ts';
const statements=[];
const db={
  async query(sql,params=[]){
    statements.push({sql,params});
    if(sql.includes('SELECT id,group_id,album_id,actor_id,kind,attempts')) return this.next ? [this.next] : [];
    return [];
  },
  async tx(fn){return fn(this)}
};
await enqueueAlbumJob(db,'group','album','owner','album_research');
assert.match(statements.at(-1).sql,/ON CONFLICT\(job_key\) DO NOTHING/);
assert.equal(statements.at(-1).params[0],'album_research:group:album');
assert.equal(await claimAiJob(db),null);
db.next={id:1,group_id:'group',album_id:'album',actor_id:'owner',kind:'album_research',attempts:0};
const claimed=await claimAiJob(db);
assert.equal(claimed.attempts,1);
assert.match(statements.at(-1).sql,/locked_until=now\(\)\+interval/);
assert.match(statements.at(-2).sql,/FOR UPDATE SKIP LOCKED/);
await retryAiJob(db,claimed,'transient');
assert.equal(statements.at(-1).params[1],'pending');
assert.equal(statements.at(-1).params[2],5);
await retryAiJob(db,{...claimed,attempts:4},'persistent');
assert.equal(statements.at(-1).params[1],'failed');
await completeAiJob(db,1);
assert.match(statements.at(-1).sql,/status='done'/);
console.log('AI work queue: 9 assertions passed');
