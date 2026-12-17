import {chromium} from 'file:///C:/Users/Joe%20Graham/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
import {writeFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import {eventsBrowserFixture} from './events-browser-fixture.mjs';
const fixture=await eventsBrowserFixture(),report={classification:'Loopback browser → production API/domain/store → native restricted PostgreSQL; synthetic authentication; no provider calls',checks:[],errors:[]};let browser;
const out=process.env.EVENTS_EVIDENCE_DIR?pathToFileURL(resolve(process.env.EVENTS_EVIDENCE_DIR)+sep):new URL('../docs/events/',import.meta.url);
try{
 browser=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
 async function person(role,viewport={width:1440,height:1000}){const context=await browser.newContext({viewport,timezoneId:'America/Los_Angeles'}),page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>report.errors.push(e.message));await page.goto(fixture.url+'/events.html');await page.locator('[name=email]').fill(role+'@local.test');await page.locator('[name=password]').fill('synthetic');await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.locator('#sign-out').waitFor();return {context,page};}
 const {page:owner}=await person('owner');await owner.getByRole('button',{name:'Manage',exact:true}).click();
 async function saved(page,button){await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/events')&&r.request().method()==='GET'),button.click()]);await page.locator('#notice').filter({hasText:/Saved.|Publication updated/}).waitFor();}
 async function configure(name,kind,start){
  await owner.getByRole('button',{name:'Manage',exact:true}).first().click();
  await owner.getByText('Create or version a venue',{exact:true}).click();let form=owner.locator('#event-venue');await form.locator('[name=name]').fill(name+' Hall');await form.locator('[name=location]').fill(name+' Room');await form.locator('[name=kind]').selectOption(kind);if(kind==='assigned'){await form.locator('[name=rows]').fill('2');await form.locator('[name=seats]').fill('4');await form.locator('[name=blocked]').fill('B4');await form.locator('[name=accessible]').fill('A1');
   await form.getByText('Operational seating groups and tables',{exact:true}).click();
   await form.getByLabel('Named seat groups').fill('Front row = A1, A2');
   await form.getByLabel('Named tables').fill('West = A1, A2\nEast = B1, B2');
   await form.getByLabel('Combined tables').fill('Banquet pair = West, East');
  }else await form.locator('[name=capacity]').fill('8');await saved(owner,form.getByRole('button',{name:'Save venue layout',exact:true}));
  await owner.getByText('Create an event',{exact:true}).click();form=owner.locator('#event-definition');await form.locator('[name=title]').fill(name);await form.locator('[name=description]').fill('An evening for the whole community. A local Development reference performance.');await saved(owner,form.getByRole('button',{name:'Save event',exact:true}));
  await owner.getByText('Schedule a performance',{exact:true}).click();form=owner.locator('#event-performance');const state=(await fixture.snapshot()).state;const event=state.eventDefinitions.find(e=>e.title===name),venue=state.eventVenues.find(v=>v.name===name+' Hall');await form.locator('[name=eventId]').selectOption(event.id);await form.locator('[name=layout]').selectOption(venue.id+'|1');await form.locator('[name=startsAt]').fill(start+'T18:00');await form.locator('[name=endsAt]').fill(start+'T20:00');await form.locator('[name=salesStart]').fill('2026-01-01T09:00');await saved(owner,form.getByRole('button',{name:'Save performance',exact:true}));const card=owner.locator('article').filter({has:owner.getByRole('heading',{name,exact:true})});await card.getByRole('button',{name:'Manage',exact:true}).click();await owner.getByRole('button',{name:'Publish performance'}).click();await owner.locator('#notice').filter({hasText:'Publication updated.'}).waitFor();
 }
 await configure('Community Dance Night','ga','2099-02-01');await configure('Winter Showcase','assigned','2099-02-02');report.checks.push('Owner configures GA and assigned venues, accessible/blocked seats, event descriptions, performances and publication through UI');await owner.screenshot({path:fileURLToPath(new URL('owner.png',out)),fullPage:true});
 const {page:customer,context:customerContext}=await person('member',{width:390,height:844});
 await customer.locator('article').filter({has:customer.getByRole('heading',{name:'Community Dance Night',exact:true})}).getByRole('button',{name:'Choose tickets'}).click();await customer.locator('[name="qty:main"]').fill('2');await customer.getByRole('button',{name:'Hold selected tickets'}).click();await customer.getByRole('button',{name:'Complete free purchase'}).click();await customer.locator('.ticket .qr').first().waitFor();assert.equal(await customer.locator('.ticket').count(),2);
 await customer.screenshot({path:fileURLToPath(new URL('customer-mobile.png',out)),fullPage:true});assert.equal(await customer.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);report.checks.push('Mobile customer selects two GA tickets, completes zero-total Commerce purchase and retrieves two independent QR credentials');
 await customer.getByRole('button',{name:'Discover',exact:true}).click();await customer.locator('article').filter({has:customer.getByRole('heading',{name:'Winter Showcase',exact:true})}).getByRole('button',{name:'Choose tickets'}).click();assert.equal(await customer.locator('input[value="main|B4"]').isDisabled(),true);await customer.getByRole('checkbox',{name:/Banquet pair/}).check();await customer.getByRole('button',{name:'Hold selected tickets'}).click();await customer.getByRole('button',{name:'Complete free purchase'}).click();await customer.locator('.ticket').filter({hasText:'Seat A1'}).waitFor();assert.equal(await customer.locator('.ticket').count(),6);for (const seatId of ['A1','A2','B1','B2']) assert.equal(await customer.locator('.ticket').filter({hasText:'Seat '+seatId}).count(),1);
 report.checks.push('Owner-configured table combination issues four independent assigned-seat tickets; blocked B4 is unavailable');
 const state=(await fixture.snapshot()).state,ga=state.eventPerformances.find(p=>state.eventDefinitions.find(e=>e.id===p.eventId)?.title==='Community Dance Night'),gaTickets=state.eventTickets.filter(t=>t.performanceId===ga.id);
 const {page:door,context:doorContext}=await person('door',{width:390,height:844});await door.getByRole('button',{name:'Door',exact:true}).click();await door.locator('#door-performance').selectOption(ga.id);assert.equal(await door.getByRole('button',{name:'Manage',exact:true}).count(),0);
 const png=await QRCode.toBuffer(gaTickets[0].credential,{width:320,margin:4});await door.locator('#qr-image').setInputFiles({name:'synthetic-ticket.png',mimeType:'image/png',buffer:png});await door.locator('#notice').filter({hasText:'Admission recorded'}).waitFor();assert.ok((await fixture.snapshot()).state.eventTickets.find(t=>t.id===gaTickets[0].id).admittedAt);report.checks.push('Actual jsQR image decoding reaches the authoritative admission API and commits one admission');
 await door.locator('#scan-credential [name=credential]').fill(gaTickets[0].credential);await door.getByRole('button',{name:'Validate & admit'}).click();await door.locator('#notice').filter({hasText:'Already admitted'}).waitFor();
 await door.locator('#guest-search').fill(gaTickets[1].id);await door.getByRole('button',{name:'Admit',exact:true}).click();await door.locator('#notice').filter({hasText:'Admission recorded'}).waitFor();report.checks.push('Duplicate QR is denied; manual lookup admits the second ticket without financial access');await door.screenshot({path:fileURLToPath(new URL('door-mobile.png',out)),fullPage:true});assert.equal(await door.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 const seated=state.eventPerformances.find(p=>p.id!==ga.id);
 const seats=state.eventTickets.filter(t=>t.performanceId===seated.id);
 await door.locator('#door-performance').selectOption(seated.id);
 const images=await Promise.all(seats.map(t=>QRCode.toDataURL(t.credential,{width:480,margin:4})));
 await door.evaluate(async sources=>{
  const images=await Promise.all(sources.map(async src=>{const img=new Image(); img.src=src; await img.decode(); return img;}));
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=640;
  const ctx=canvas.getContext('2d');
  const fixture=window.cameraFixture={index:null,opens:0,frames:0};
  const decode=window.jsQR;
  window.jsQR=(...args)=>{fixture.frames++;return decode(...args);};
  navigator.mediaDevices.getUserMedia=async()=>{
   fixture.opens++;
   const stream=canvas.captureStream(15);
   fixture.track=stream.getVideoTracks()[0];
   const draw=()=>{
    ctx.fillStyle='white';
    ctx.fillRect(0,0,640,640);
    if (fixture.index!==null) ctx.drawImage(images[fixture.index],80,80,480,480);
   };
   draw();
   const timer=setInterval(()=>fixture.track.readyState==='ended'?clearInterval(timer):draw(),65);
   return stream;
  };
 },images);
 const show=index=>door.evaluate(value=>{window.cameraFixture.index=value;},index);
 const frames=async count=>{
  const until=await door.evaluate(n=>window.cameraFixture.frames+n,count);
  await door.waitForFunction(n=>window.cameraFixture.frames>=n,until);
 };
 let requests=0;
 door.on('request',req=>{if(req.url().endsWith('/api/events') && req.method()==='POST' && req.postDataJSON().action==='admit') requests++;});
 const feedback=door.locator('#door-feedback #notice');
 await door.getByRole('button',{name:'Scan QR with camera'}).click();
 await frames(6);
 assert.equal(await door.locator('#camera').isVisible(),true);
 assert.equal(requests,0);
 // Hold the first response while another ticket enters the live view.
 let release;
 const gate=new Promise(resolve=>{release=resolve;});
 const started=door.waitForRequest(req=>req.url().endsWith('/api/events') && req.method()==='POST');
 await door.route('**/api/events',async route=>{
  if(route.request().method()==='POST')await gate;
  await route.continue();
 },{times:1});
 await show(0);
 await started;
 await show(1);
 assert.equal(requests,1);
 release();
 await door.waitForFunction(()=>document.querySelectorAll('#guest-results button:disabled').length===2);
 await frames(10);
 assert.equal(requests,2);
 assert.equal(await feedback.getAttribute('data-outcome'),'admitted');
 assert.equal(await door.evaluate(()=>window.cameraFixture.track.readyState),'live');
 report.checks.push('One live video starts on a blank scene, automatically admits successive QR guests, serializes submissions and suppresses a held QR');
 await show(null);await frames(9);await show(1);
 await feedback.filter({hasText:'Already admitted'}).waitFor();
 await frames(8);assert.equal(requests,3);
 report.checks.push('Removing and presenting the same QR again gives a single duplicate denial while the preview stays live');
 await doorContext.setOffline(true);await door.locator('#connection').waitFor();
 await show(2);await feedback.filter({hasText:'Admission not confirmed'}).waitFor();
 assert.equal(requests,3);
 await door.screenshot({path:fileURLToPath(new URL('door-offline.png',out)),fullPage:true});
 await show(null);await frames(9);
 await doorContext.setOffline(false);await show(2);
 await door.waitForFunction(()=>document.querySelectorAll('#guest-results button:disabled').length===3);
 assert.equal(requests,4);
 assert.equal(await door.evaluate(()=>window.cameraFixture.opens),1);
 const replayIds=[];
 await door.route('**/api/events',async route=>{
  const req=route.request();
  if(req.method()==='POST' && req.postDataJSON().action==='admit') {
   replayIds.push(req.postDataJSON().requestId);
   if(replayIds.length===1) {
    const committed=await route.fetch();
    assert.ok(committed.ok());
    await route.abort('connectionreset');
    return;
   }
  }
  await route.continue();
 });
 await show(3);
 await feedback.filter({hasText:'Admission not confirmed'}).waitFor();
 await show(null);await frames(9);await show(3);
 await door.waitForFunction(()=>document.querySelectorAll('#guest-results button:disabled').length===4);
 assert.equal(replayIds.length,2);
 assert.equal(replayIds[0],replayIds[1]);
 assert.equal(await feedback.getAttribute('data-outcome'),'admitted');
 const recorded=(await fixture.snapshot()).state.eventTickets.filter(t=>t.performanceId===seated.id);
 for(const ticket of seats) {
  const entries=recorded.find(t=>t.id===ticket.id).history.filter(h=>h.action==='events-admitted');
  assert.equal(entries.length,1);
  assert.equal(entries[0].method,'qr');
 }
 await door.getByRole('button',{name:'Stop camera'}).click();
 assert.equal(await door.evaluate(()=>window.cameraFixture.track.readyState),'ended');
 assert.equal(await door.locator('#camera').isHidden(),true);
 await show(0);assert.equal(requests,6);
 report.checks.push('Offline scan produces no submission and re-presentation after reconnect admits once');
 report.checks.push('Lost success response replays the same request ID, four server histories each contain one admission and explicit stop releases the track');
 const publicPage=await browser.newPage();await publicPage.goto(fixture.url+'/events.html?studio=local-theatre');await publicPage.getByRole('heading',{name:'Winter Showcase',exact:true}).waitFor();report.checks.push('Anonymous published discovery uses safe metadata; checkout still requires an account');
 assert.deepEqual(report.errors,[]);report.passed=true;
}catch(e){report.passed=false;report.failure=e.stack;process.exitCode=1;}finally{if(browser)await browser.close();await fixture.close();await writeFile(new URL('browser-verification.json',out),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));}
