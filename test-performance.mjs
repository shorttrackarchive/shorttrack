import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const markup=fs.readFileSync('index.html','utf8');
const scripts=[...markup.matchAll(/<script[^>]*src="([^"?]+)(?:\?[^\"]*)?"[^>]*>/g)].map(m=>m[1]).filter(src=>!/^https?:/.test(src));
const html=markup+'\n'+scripts.map(src=>fs.readFileSync(src,'utf8')).join('\n');
for(const src of scripts)new vm.Script(fs.readFileSync(src,'utf8'),{filename:src});
let checked=0;
for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)){
  if(/application\/ld\+json|\bsrc=/.test(match[1])||!match[2].trim())continue;
  new vm.Script(match[2]);checked++;
}
const block=html.slice(html.indexOf('  let tierSummarySource'),html.indexOf('  function tierEscape'));
const source=[{skater_name:'A',medal:'Gold',gender:'Women'},{skater_name:'A',medal:'Silver',gender:'Women'},{skater_name:'B',medal:'Bronze',gender:'Men'}];
const context=vm.createContext({skaterMedals:source});
vm.runInContext(block,context);
assert.equal(vm.runInContext("tierSummary('A').gold",context),1);
assert.equal(vm.runInContext("tierSummary('A').total",context),2);
assert.equal(vm.runInContext("tierSummary('missing').total",context),0);
context.skaterMedals=[{skater_name:'A',medal:'Bronze',gender:'Women'}];
assert.equal(vm.runInContext("tierSummary('A').gold",context),0);
assert.equal(vm.runInContext("tierSummary('A').bronze",context),1);
assert.match(html,/if\(!tierMakerInitialized\) return;\s+const q = tierNorm/);
const refresh=fs.readFileSync('refresh-static-data.mjs','utf8');
assert.ok(!refresh.includes('return [key, previous];'),'Must not substitute historical data by array position');
console.log(`PASS: ${checked} inline scripts; medal cache, invalidation, lazy tier rendering and source-year preservation`);

const eventApply=html.match(/window\.archiveApplyEventSnapshot = function\(json\)\{([\s\S]*?)\n  \};/)[1];
let prepared=0,rendered=0;
const filters=vm.createContext({eventRecordsLoaded:false,eventRecordRows:[],
  prepareEventRecordRows:rows=>rows,extractRecordRowsFromJson:json=>json.event_records,
  populateEventRecordFilters:rows=>{prepared=rows.length;},syncPersonalBestRecordCache:()=>{},
  finishEventRecordLoadFromRows:()=>{rendered++;}});
vm.runInContext(`function applySnapshot(json){${eventApply}}`,filters);
vm.runInContext('applySnapshot({event_records:[{season:"2026-27"}]})',filters);
assert.equal(prepared,1,'Cold-start event filters must be populated before Load');
assert.equal(rendered,0,'Preparing filters must not display results');
vm.runInContext('eventRecordsLoaded=true; applySnapshot({event_records:[]})',filters);
assert.equal(rendered,1,'Loaded results must still refresh');
const live=fs.readFileSync('live-results.js','utf8');
const commit=live.slice(live.indexOf('async function archiveCommitSnapshot'),live.indexOf('function refreshLiveResults'));
let lapPrepared=0,lapRendered=null;
const boot=vm.createContext({window:{archiveApplyEventSnapshot:()=>{},dispatchEvent:()=>{}},
  archiveValidateSnapshot:()=>true,loadData:async()=>true,archiveRecordState:'idle',lapRankingLoaded:false,lapRankingRows:[],
  applyLoadedLapRankingsJson:(json,render)=>{lapPrepared=json.rows.length;lapRendered=render;},
  archivePrepareRankingFilterOptions:()=>{},refreshLiveDetailPanels:()=>{},CustomEvent:class{}});
vm.runInContext(commit,boot);
await vm.runInContext('archiveCommitSnapshot({data_version:"test",lap_rankings:[{season:"2026-27"}]})',boot);
assert.equal(lapPrepared,1,'Cold-start lap filters must be populated before Load');
assert.equal(lapRendered,false,'Cold-start lap preparation must not render results');
console.log('PASS: cold-start record/lap filters prepare options without showing results; loaded results refresh');

const recordOptionCode=html.slice(html.indexOf('function recordEventLabel'),html.indexOf('function recordEventsForGender'));
const langContext=vm.createContext({currentLang:'en',recordEscape:String});
vm.runInContext(recordOptionCode,langContext);
const englishOption=vm.runInContext('recordEventOption("Women 500 m")',langContext);
assert.match(englishOption,/value="Women 500 m"[^>]*data-ko="[^"]+" data-en="Women 500 m">Women 500 m<\/option>/);
langContext.currentLang='ko';
const koreanOption=vm.runInContext('recordEventOption("Women 500 m")',langContext);
assert.match(koreanOption,/data-en="Women 500 m">[^<]+<\/option>/);
assert.notEqual(englishOption,koreanOption);
assert.match(html,/seasonSel\.innerHTML\s*=\s*`<option value="all" data-i18n="allSeasons"[^\n]+escapeHtml/);
assert.match(html,/seasonSel\.innerHTML\s*=\s*`<option value="all" data-i18n="allSeasons"[^\n]+recordEscape/);
assert.match(html,/eventSel\.innerHTML=`<option value="all" data-i18n="allEvents"/);
const tierDefaults=html.slice(html.indexOf('const holdTierLabel'),html.indexOf('let tierMakerInitialized'));
vm.runInContext(tierDefaults,langContext);
assert.notEqual(vm.runInContext('defaultTierLabels().at(-1)',langContext),'Hold');
langContext.currentLang='en';
assert.equal(vm.runInContext('defaultTierLabels().at(-1)',langContext),'Hold');
console.log('PASS: record/lap filter labels remain translatable and tier defaults follow the current language');

const core=fs.readFileSync('archive-core.js','utf8');
const relayContext=vm.createContext({eventRankingEvent:'500',eventRankingGender:'all',isRelayEvent:event=>/relay|계주/i.test(event)});
vm.runInContext(core.slice(core.indexOf('function isEventRankingRelay'),core.indexOf('function updateEventGenderTabs')),relayContext);
const relayFixtures=[{event:'3000m Relay',gender:'Women'},{event:'5000m Relay',gender:'Men'},{event:'Mixed 2000m Relay',gender:'Mixed'},{event:'1500m',gender:'Women'},{event:'3000m Relay',gender:'Men'}];
for(const [mode,indices] of Object.entries({allRelays:[0,1,2,4],womenRelay:[0],menRelay:[1,4],mixedRelay:[2],womenMixedRelay:[0,2],menMixedRelay:[1,2,4]})){
  relayContext.eventRankingEvent=mode;
  assert.equal(vm.runInContext('isEventRankingRelay()',relayContext),true);
  const match=vm.runInContext('eventRankingMatch',relayContext);
  assert.deepEqual(relayFixtures.map((row,i)=>match(row)?i:-1).filter(i=>i>=0),indices);
}
console.log('PASS: all six relay filters match only the intended disciplines');
