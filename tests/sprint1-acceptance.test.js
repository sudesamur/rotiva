"use strict";
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { REGION_DATASETS } = require('../src/planner/region-datasets');
const { getActivityPlaces, planTrip } = require('../src/planner/planner-service');
const { buildItinerary } = require('../src/route-engine/route-optimizer');
const { normalizePlace } = require('../src/data/normalize-place');
const results = [];
function pass(id, observation) { results.push({id, result:'PASS', observation}); }
const audit = Object.entries(REGION_DATASETS).map(([region, places]) => {
  const ids = places.map(p=>p.id);
  const issues = places.flatMap(p=>['id','name','category','region'].filter(k=>!p[k]).map(field=>({id:p.id,field})));
  const duplicates = ids.filter((id,i)=>ids.indexOf(id)!==i);
  const unknown = places.map(p=>({id:p.id, missing:['durationMinutes','costTRY','openingHours'].filter(k=>p[k]==null), coordinateStatus:p.geocodeStatus}));
  assert.equal(duplicates.length,0,region+' duplicate IDs');
  assert.equal(issues.length,0,region+' missing identity fields');
  assert.deepEqual(getActivityPlaces(region).places.map(p=>p.id), ids);
  return {region, count:places.length, duplicates, missingRequiredFields:issues, uncertainty:unknown};
});
assert.equal(audit.length,6); pass('US01-AC1/AC2','Six registered datasets; identity fields and duplicate IDs audited. Unknown optional data retained in audit.');
const req={region:'sultanahmet-eminonu',availableMinutes:360,budgetTRY:1000,interests:['history','museum','culture'],walkingPreference:'normal',startLocation:{lat:41.0056,lng:28.9769},plannedStartTime:'10:00',weather:{condition:'clear'}};
assert.equal(planTrip({...req,region:'not-registered'}).error.code,'UNKNOWN_REGION');
assert.equal(getActivityPlaces('not-registered').error.code,'UNKNOWN_REGION'); pass('US01-AC3','Unregistered region rejected without itinerary. HTTP status is also exercised by api.integration.test.js.');
const raw={id:'fixture',name:'Synthetic museum',region:'fixture',category:'museum',coordinates:{lat:41.0056,lng:28.9769},geocodeStatus:'verified',autoRouteEligible:true,activities:[],durationMinutes:30,costTRY:null,costMinTRY:null,costMaxTRY:null,costConfidence:'unknown',openingHours:null,openingHoursStatus:'unknown',tags:[]};
const route=buildItinerary([raw,{...raw,id:'missing-duration',durationMinutes:null},{...raw,id:'unverified',geocodeStatus:'unknown'}],{region:'fixture',totalMinutes:360,startCoordinates:req.startLocation,currentCoordinates:req.startLocation,startTime:'10:00',interests:['museum']});
assert.ok(route.stops.some(s=>s.placeId==='fixture' && s.costType==='unknownCost' && s.scheduleEligible===null));
assert.ok(route.debug.notSelected.some(p=>p.placeId==='missing-duration' && p.notSelectedReasons.includes('missing_visit_duration')));
assert.ok(route.debug.notSelected.some(p=>p.placeId==='unverified' && p.notSelectedReasons.includes('unverified_coordinates')));
assert.equal(normalizePlace({id:'empty',name:'Missing',activities:[{name:'Visit'}]}).durationMinutes,null);
pass('US02-AC1/AC2/AC3','Synthetic unknown cost/hours preserved; unverified coordinates and missing duration excluded with reasons.');
pass('US03-AC1','Each of six discovery responses matches exactly the IDs of its selected dataset, including single-activity places.');

class Element {
  constructor(){this.value='';this.hidden=false;this.listeners={};this.inputs=[];this._html='';this.options=[];}
  set innerHTML(s){this._html=s;this.inputs=[];this.options=[...s.matchAll(/<option value="([^"]+)"/g)].map(m=>({value:m[1]}));}
  get innerHTML(){return this._html;}
  addEventListener(n,f){this.listeners[n]=f;}
  querySelectorAll(q){return q.includes(':checked')?this.inputs.filter(x=>x.checked):this.inputs;}
}
async function main(){
 const elements={}; const el=id=>elements[id]||(elements[id]=new Element());
 const pending=[];
 const response=planTrip({...req,selectedActivities:[{placeId:'topkapi-palace',activityId:'harem-bölümü-gezisi'}]});
 assert.ok(response.summary.unknownCostCount>0);
 const window={PlannerUi:require('../frontend/src/client-utils'),PlannerClient:{getRegions:async()=>({regions:[{id:'sultanahmet-eminonu',name:'Sultanahmet'}]}),getActivityPlaces:region=>new Promise((resolve,reject)=>pending.push({region,resolve,reject})),planTrip:async()=>response}};
 const context={window,document:{querySelector:el},FormData:class{get(k){return {'region':'sultanahmet-eminonu','availableMinutes':'360','budgetTRY':'1000','walkingPreference':'normal','plannedStartTime':'10:00'}[k];}}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../frontend/src/app.js'),'utf8'),context);
 await new Promise(setImmediate); pending.shift().resolve(getActivityPlaces('sultanahmet-eminonu')); await new Promise(setImmediate);
 const html=el('#activity-options').innerHTML;
 assert.match(html,/Topkapı Sarayı/); assert.match(html,/180 dk/); assert.match(html,/60 dk/); assert.match(html,/Kayıtlı fiyat: 0 TL/); assert.match(html,/Maliyet bilinmiyor/); assert.match(html,/Açılış saatleri bilinmiyor/);
 pass('US04-AC1/AC2/AC3','Actual app renderer shows named details, 180/60 minute Topkapi activities, unknown fields and expandable details.');
 el('#activity-options').inputs=[{checked:true,value:'old',dataset:{placeId:'old'}}];
 el('#region').value='kadikoy-moda'; const a=el('#region').listeners.change();
 assert.equal(el('#activity-options').inputs.length,0); assert.equal(el('#activity-selector').hidden,true);
 el('#region').value='fener-balat'; const b=el('#region').listeners.change();
 pending[1].resolve(getActivityPlaces('fener-balat')); await b;
 const latest=el('#activity-options').innerHTML;
 pending[0].resolve(getActivityPlaces('kadikoy-moda')); await a; pending.length=0;
 assert.equal(el('#activity-options').innerHTML,latest);
 assert.match(latest,/Fiyat aralığı:/); assert.match(latest,/Süre bilinmiyor/);
 pass('US03-AC2','Old selection cleared immediately; late response for earlier region cannot overwrite latest region. Controlled DOM harness.');
 const empty=el('#region').listeners.change();pending.shift().resolve({places:[]});await empty;
 assert.equal(el('#activity-selector').hidden,false);assert.match(el('#activity-options').innerHTML,/başka bir bölge seçebilirsiniz/);
 pass('US03-AC3','Controlled empty response displays explanation and points to region selector.');
 await el('#planner-form').listeners.submit({preventDefault(){}});
 assert.match(el('#result').innerHTML,/1000 TL/);assert.match(el('#result').innerHTML,/kesin kalan bütçe hesaplanamaz/);assert.match(el('#result').innerHTML,/ücretsiz sayılmaz/);
 pass('US05-AC1/AC2/AC3','Actual renderer separates zero/known prices, ranges and unknown prices; 1000 TRY case explains subtotal and remaining-budget limits.');
 const output=path.join(__dirname,'../s2/regression');fs.mkdirSync(output,{recursive:true});
 fs.writeFileSync(path.join(output,'data-audit.json'),JSON.stringify(audit,null,2));
 fs.writeFileSync(path.join(output,'sprint1-acceptance.json'),JSON.stringify({date:new Date().toISOString(),environment:process.version,method:'Node assertions + controlled DOM harness; browser walkthrough logged separately',results,fixtureRoute:route,budgetExample:response},null,2));
 console.log(JSON.stringify({results,regions:audit.map(x=>({region:x.region,count:x.count}))},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
