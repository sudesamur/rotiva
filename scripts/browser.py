from playwright.sync_api import sync_playwright
import json,datetime
with sync_playwright() as w:
 b=w.chromium.launch(args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1350,'height':880})
 p.set_default_timeout(3500)
 p.on('pageerror',lambda e:print(e))
 calls=[]
 p.on('request',lambda r:calls.append(r.post_data_json) if r.url.endswith('/plan') else None)
 p.goto('http://127.0.0.1:5177')
 p.wait_for_selector('summary')
 def check(id,ok,obs):
  assert ok,(id,obs)
  print(datetime.datetime.now().isoformat(),id,'PASS',obs,flush=True)
 def parse(t):
  p.fill('#planner-text',t)
  with p.expect_response('**/interpret') as res:p.click('#interpret-button')
  p.wait_for_function("!document.querySelector('#interpret-button').disabled")
  return res.value.json()
 v=p.input_value
 t='Sultanahmet 5 saat 1000 TL tarih müze az yürüyüş'
 a=parse(t)
 check('06.1',[v('#region'),v('#availableMinutes'),v('#budgetTRY'),v('#walkingPreference')]==['sultanahmet-eminonu','300','1000','low'] and a['intent']['interests']==['history','museum'],a['intent'])
 check('06.2',not calls and '300' in p.inner_text('#review'),'Preview only')
 p.screenshot(path='s2/form.png')
 p.fill('#planner-text','');p.click('#interpret-button')
 check('06.3',not calls and 'Lütfen' in p.inner_text('#interpret-feedback'),'Empty input blocked')
 for text,field in [('5 saat','region'),('Sultanahmet','availableMinutes')]:
  a=parse(text)
  check('07.1',a['needsClarification'] and field in a['missingFields'] and not v('#'+field),a['missingFields'])
 def plan():
  with p.expect_response('**/plan') as res:p.click('#plan-button')
  p.wait_for_function("!document.querySelector('#plan-button').disabled")
  return res.value.json()
 p.fill('#availableMinutes','360')
 a=plan()
 check('07.2',a['success'],calls[-1]['availableMinutes'])
 check('08.3','budgetTRY' not in calls[-1] and 'belirtilmedi' in p.inner_text('#review'),'Budget omitted')
 a=parse(t+" Topkapı'da Mars'ı görmek istiyorum.")
 check('07.3',not a['resolvedActivities'] and 'bulunamadı' in p.inner_text('#interpret-feedback'),a['ambiguities'])
 parse(t)
 for field,val in [('availableMinutes','0'),('availableMinutes','-1'),('budgetTRY','-1')]:
  p.fill('#'+field,val);n=len(calls);p.click('#plan-button')
  check('08.2',len(calls)==n and p.locator('#'+field).evaluate('e=>!!e.validationMessage'),field+val)
  p.fill('#'+field,'360' if field=='availableMinutes' else '900')
 a=plan()
 check('08.1',calls[-1]['budgetTRY']==900 and calls[-1]['availableMinutes']==360,calls[-1])
 check('09.1','ziyaret türü seçin' in p.inner_text('#review') and not calls[-1]['selectedActivities'] and not any(x['placeId']=='topkapi-palace' for x in a['itinerary']),'No automatic Topkapi visit')
 h=p.locator('input[value*="harem"]').first
 h.evaluate('e=>e.closest("details").open=true');h.check()
 a=plan()
 check('09.2',calls[-1]['selectedActivities']==[dict(placeId='topkapi-palace',activityId='harem-bölümü-gezisi')],calls[-1]['selectedActivities'])
 p.locator('#result').screenshot(path='s2/route.png')
 p.fill('#availableMinutes','10');a=plan()
 check('09.3','alınamadı' in p.inner_text('#result') and not a['itinerary'],'10 min excludes Harem')
 p.fill('#availableMinutes','360');plan()
 n=len(calls)
 def fail(route):
  check('10.1',p.is_disabled('#plan-button') and 'hazırlanıyor' in p.inner_text('#plan-button'),'Loading lock')
  route.abort()
 p.route('**/plan',fail)
 p.click('#plan-button');p.wait_for_selector('#retry')
 check('10.2',len(calls)==n+1 and not p.inner_text('#result') and p.is_visible('#form-error'),'Stale result cleared')
 p.locator('#retry').scroll_into_view_if_needed();p.screenshot(path='s2/retry.png')
 p.unroute('**/plan')
 with p.expect_response('**/plan'):p.click('#retry')
 p.wait_for_selector('.stop')
 check('10.3',calls[-1]==calls[-2],'Identical payload and restored itinerary')
 b.close()
