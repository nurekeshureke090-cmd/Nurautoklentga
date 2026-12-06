import test from 'node:test';
import assert from 'node:assert/strict';
import {findRetentionDrops,parseTimestampedTranscript,retentionCurve,retentionTime} from '../src/lib/youtube/retention';
import type { RetentionReport } from '../src/lib/youtube/marketing-mcp';
const report:RetentionReport={videoId:'abcdef12345',title:'Test',durationSeconds:100,startDate:'2025-01-01',endDate:'2025-02-01',columnHeaders:[{name:'audienceWatchRatio'},{name:'elapsedVideoTimeRatio'}],rows:[[1.2,0],[1.18,0.2],[0.9,0.4],[0.88,0.6],[0.86,0.8],[0.84,1]]};
test('curve supports header order, replay above 100% and rejects invalid reports',()=>{
  const points=retentionCurve(report);assert.equal(points[0]!.watchRatio,1.2);assert.equal(points[2]!.seconds,40);
  assert.throws(()=>retentionCurve({...report,columnHeaders:[]}));
  assert.throws(()=>retentionCurve({...report,rows:[[1,0],[1,0],[1,1]]}));
  assert.throws(()=>retentionCurve({...report,rows:[[null as any,0],[1,0.5]]}));
});
test('drop segments use percentage points and align only local timestamped transcripts',()=>{
  const lines=parseTimestampedTranscript('1\n00:00:20,000 --> 00:00:22,000\nA line\n\n2\n00:00:38.000 --> 00:00:40.000\nAnother line');
  const drops=findRetentionDrops(retentionCurve(report),lines);
  assert.deepEqual(drops,[{from:20,to:40,lossPoints:28,excerpt:'A line Another line'}]);
  assert.equal(retentionTime(3661),'1:01:01');assert.deepEqual(parseTimestampedTranscript('no timestamps'),[]);
  assert.throws(()=>parseTimestampedTranscript('x'.repeat(200001)));
});
