const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const server=require('node:http').createServer(require('../src/api/app').createApp({}));
class Element {
  constructor(){this.value='';this.hidden=false;this.listeners={};this.inputs=[];this._html='';this.options=[];}
  set innerHTML(s){this._html=s;this.inputs=[];this.options=[...s.matchAll(/<option value="([^"]+)"/g)].map(m=>({value:m[1]}));}
  get innerHTML(){return this._html;}
  addEventListener(n,f){this.listeners[n]=f;}
  querySelectorAll(q){return q.includes(':checked')?this.inputs.filter(x=>x.checked):this.inputs;}
}
const elements={},el=k=>elements[k]??=new Element(),form=el('#planner-form'),out=el('#result'),retry=el('#retry');
const set=(k,v)=>el('#'+k).value=v;
const check=(id,condition,obs)=>{assert.ok(condition,id+' '+JSON.stringify(obs));console.log(new Date().toISOString(),id,'PASS',JSON.stringify(obs))};
async function run(){
 global.PLANNER_API_BASE_URL='http://127.0.0.1:'+server.address().port;
 const {client}=require('../frontend/src/api/planner-client');
 const sent=[];let parsed,fail=false,ready;
 const loaded=new Promise(r=>ready=r);
 const PlannerClient={...client,
 async getActivityPlaces(r){const a=await client.getActivityPlaces(r);ready();return a},
 async interpretPlannerText(...args){return parsed=await client.interpretPlannerText(...args)},
 async planTrip(q){sent.push(q);if(fail)throw Error('offline');return client.planTrip(q)}};
 const window={PlannerClient,PlannerUi:require('../frontend/src/client-utils')};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../frontend/src/app.js'),'utf8'),{window,document:{querySelector:el},FormData:class{get(k){return el('#'+k).value}}});
 await loaded;await new Promise(setImmediate);
 set('startLat','41.0056');set('startLng','28.9769');set('weather','clear');
 el('#interest-options').inputs=['history','museum'].map(value=>({value}));
 const parse=t=>{set('planner-text',t);return el('#interpret-button').listeners.click()};
 const plan=form.requestSubmit=()=>form.listeners.submit({preventDefault(){}});
 const t='Sultanahmet 5 saat 1000 TL tarih müze az yürüyüş';
 await parse(t);
 const i=parsed.intent;
 check('06.1',i.region==='sultanahmet-eminonu'&&i.availableMinutes===300&&i.budgetTRY===1000&&i.walkingPreference==='low'&&i.interests.join()==='history,museum',i);
 check('06.2',!sent.length&&el('#review').textContent.includes('300'),el('#review').textContent);
 await parse('');check('06.3',!sent.length&&el('#interpret-feedback').innerHTML.includes('Lütfen'),'blocked');
 for(const [s,k] of [['5 saat','region'],['Sultanahmet','availableMinutes']]){
 await parse(s);check('07.1',parsed.needsClarification&&parsed.missingFields.includes(k)&&!el('#'+k).value,parsed.missingFields)}
 set('availableMinutes','360');await plan();
 check('07.2',out.innerHTML.includes('Rota özeti'),sent[0]);
 check('08.3',!('budgetTRY'in sent[0])&&el('#review').textContent.includes('belirtilmedi'),'omitted');
 await parse(t+" Topkapı'da Mars'ı görmek istiyorum.");
 check('07.3',!parsed.resolvedActivities.length&&el('#interpret-feedback').innerHTML.includes('bulunamadı'),parsed.ambiguities);
 await parse(t);
 for(const [k,v] of [['availableMinutes','0'],['availableMinutes','-1'],['budgetTRY','-1']]){
 set(k,v);await plan();check('08.2',sent.length===1&&!el('#form-error').hidden,[k,v]);set(k,k==='budgetTRY'?'900':'360')}
 await plan();check('08.1',sent[1].budgetTRY===900&&sent[1].availableMinutes===360,sent[1]);
 check('09.1',el('#review').textContent.includes('ziyaret türü seçin')&&!sent[1].selectedActivities.length&&!out.innerHTML.includes('Topkapı'),'selection prompt, no default visit');
 const a=el('#activity-options'),m=a.innerHTML.match(/data-place-id="(topkapi-palace)" value="(harem[^"]+)"/);
 a.inputs=[{checked:true,value:m[2],dataset:{placeId:m[1]}}];await plan();
 check('09.2',sent[2].selectedActivities[0].activityId==='harem-bölümü-gezisi'&&out.innerHTML.includes('Harem'),sent[2].selectedActivities);
 set('availableMinutes','10');await plan();check('09.3',out.innerHTML.includes('alınamadı')&&!out.innerHTML.includes('class="stop"'),out.innerHTML);
 set('availableMinutes','360');await plan();fail=true;const pending=plan();const locked=el('#plan-button').disabled;const duplicate=plan();await Promise.all([pending,duplicate]);
 check('10.1',locked&&sent.length===6,'one request');
 check('10.2',!retry.hidden&&!out.innerHTML&&!el('#form-error').hidden,el('#form-error').textContent);
 fail=false;await retry.onclick();assert.deepEqual(sent[5],sent[6]);check('10.3',out.innerHTML.includes('Rota özeti'),sent[6]);
}
server.listen(0,'127.0.0.1',()=>run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close()));
