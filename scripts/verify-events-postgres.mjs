import assert from 'node:assert/strict';
import {prepareBookingEmails,deliverBookingEmail} from '../src/runtime/booking-email.mjs';
import {qualifiedTransaction} from '../src/payment-contract.mjs';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {localEventsDatabase,identities as ids} from './events-local-database.mjs';
const db=await localEventsDatabase(),checks=[];
const {store,admin,command,snapshot}=db;
async function check(name,fn){await fn();checks.push(name);console.log('PASS '+name);}
async function overlap(fns){const lock=await admin.connect();await lock.query('begin');await lock.query("select * from vega_private.app_state where business_id='theatre' for update");const pending=Promise.allSettled(fns.map(f=>f()));try{let count=0;for(let i=0;i<100;i++){count=Number((await admin.query("select count(*) from pg_stat_activity where application_name='acrux-events-local-test' and wait_event_type='Lock'")).rows[0].count);if(count===fns.length)break;await new Promise(r=>setTimeout(r,20));}assert.equal(count,fns.length);}finally{await lock.query('rollback');lock.release();}return pending;}
try{
 await check('restricted runtime, forced RLS and recovery readiness',()=>store.check());
 const v=await store.command(ids.owner,command('events-venue',{name:'Local Hall',location:'Main hall',areas:[{id:'main',name:'Main',kind:'assigned',seats:[{id:'A1',row:'A',label:'1'},{id:'A2',row:'A',label:'2'}],seatingGroups:[{id:'pair',name:'Front pair',kind:'seats',seatIds:['A1','A2']}]},{id:'ga',name:'Floor',kind:'ga',capacity:1}]}));
 const e=await store.command(ids.owner,command('events-definition',{title:'Local performance',description:'Restricted database proof'}));
 const p=await store.command(ids.owner,command('events-performance',{eventId:e.id,venueId:v.id,layoutVersion:1,startsAt:'2099-01-01T20:00:00Z',endsAt:'2099-01-01T22:00:00Z',timeZone:'America/Los_Angeles',categories:['main','ga'].map(areaId=>({id:areaId,name:areaId,areaId,quota:areaId==='ga'?1:2,priceMinor:0,currency:'USD',salesStart:'2020-01-01T00:00:00Z',salesEnd:'2099-01-01T20:00:00Z'}))}));
 await store.command(ids.owner,command('events-publish',{performanceId:p.id,expectedRevision:1,published:true}));
 let hold;
 await check('overlapping seat holds: one winner, no oversell',async()=>{const r=await overlap([()=>store.command(ids.member,command('events-hold',{performanceId:p.id,selections:[{categoryId:'main',seatId:'A1'}]})),()=>store.command(ids.member,command('events-hold',{performanceId:p.id,selections:[{categoryId:'main',seatId:'A1'}]}))]);assert.equal(r.filter(r=>r.status==='fulfilled').length,1);hold=r.find(r=>r.status==='fulfilled').value;assert.equal(r.find(r=>r.status==='rejected').reason.status,409);});
 await check('overlapping final GA holds: one winner',async()=>{const r=await overlap([ids.member,ids.rival].map(actor=>()=>store.command(actor,command('events-hold',{performanceId:p.id,selections:[{categoryId:'ga'}]}))));assert.equal(r.filter(r=>r.status==='fulfilled').length,1);assert.equal(r.find(r=>r.status==='rejected').reason.status,409);});
 const purchase=await store.command(ids.member,command('events-checkout',{holdId:hold.holdId}));
 await check('concurrent fulfillment retries issue once and atomically enqueue notices',async()=>{const cmd=command('events-issue-free',{purchaseId:purchase.purchaseId});const r=await overlap([()=>store.command(ids.member,cmd),()=>store.command(ids.member,cmd)]);assert.ok(r.every(r=>r.status==='fulfilled'));assert.deepEqual(r[0].value,r[1].value);assert.equal((await snapshot()).state.eventTickets.length,1);const notices=(await admin.query("select kind,status from vega_private.booking_email_intents where kind like 'event_%'")).rows;assert.equal(notices.length,2);assert.ok(notices.every(n=>n.status==='intent_created'));});
 const ticket=(await snapshot()).state.eventTickets[0];
 await check('Events status projection preserves Core grants and isolates same-business accounts',async()=>{
  const {rows:[rights]}=await admin.query(`select
   has_column_privilege('vega_app_runtime','vega_private.booking_email_intents','snapshot','SELECT') as snapshot,
   has_column_privilege('vega_app_runtime','vega_private.booking_email_intents','account_id','SELECT') as account,
   has_any_column_privilege('vega_app_runtime','auth.users','SELECT') as contacts,
   has_any_column_privilege('vega_app_runtime','vega_private.booking_email_intents','INSERT') as inserts,
   has_function_privilege('anon','vega_private.event_notice_status(text,text,boolean)','EXECUTE') as anon,
   has_function_privilege('authenticated','vega_private.event_notice_status(text,text,boolean)','EXECUTE') as authenticated`);
  assert.ok(Object.values(rights).every(value=>value===false));
  assert.equal((await store.eventsRead(ids.owner)).notices.length,2);
  const buyer=await store.eventsRead(ids.member);
  assert.deepEqual(Object.keys(buyer.notices[0]).sort(),['createdAt','id','kind','performanceId','status']);
  assert.equal(buyer.notices[0].performanceId,p.id);
  for(const actor of [ids.rival,ids.other,ids.door]) {
   const view=await store.eventsRead(actor);
   assert.equal(view.notices.length,0);
   if(actor!==ids.door) assert.equal(view.tickets.length,0);
  }
  const client=await db.runtime.connect();
  try{
   await client.query('begin');
   await client.query("select set_config('vega.actor_id',$1,true)",[ids.owner]);
   const legacy=await client.query("select id from vega_private.booking_email_intents where starts_with(kind,'event_')");
   assert.equal(legacy.rowCount,0);
  }finally{await client.query('rollback');client.release();}
 });
 await check('disabled Events deliveries do not stall an existing booking for the same participant',async()=>{
  const client=await admin.connect();
  try{
   await client.query('begin');
   await client.query(`update vega_private.app_state set state=jsonb_set(state,'{customerProfiles}',$1::jsonb) where tenant_id='local' and business_id='theatre'`,[JSON.stringify([{tenantId:'local',businessId:'theatre',participantId:'buyer-person',accountId:ids.member}])]);
   await client.query("update vega_private.booking_email_configuration set enabled=true,recipient_allowlist=array['member@local.test'] where tenant_id='local' and business_id='theatre'");
   await client.query(`insert into vega_private.booking_email_intents(id,tenant_id,business_id,reservation_id,participant_id,kind,snapshot,configuration,recipient,account_id,message)
    values('legacy-booking','local','theatre','booking-1','buyer-person','booking_confirmation','{}','{}','member@local.test',$1,'{}')`,[ids.member]);
   const claim=await client.query('select id from vega_private.claim_booking_email(gen_random_uuid())');
   assert.deepEqual(claim.rows,[{id:'legacy-booking'}]);
  }finally{await client.query('rollback');client.release();}
 });
 await check('concurrent QR and manual attempts record one admission',async()=>{const r=await overlap([()=>store.command(ids.door,command('events-admit',{performanceId:p.id,credential:ticket.credential})),()=>store.command(ids.door,command('events-admit',{performanceId:p.id,ticketId:ticket.id}))]);assert.equal(r.filter(r=>r.status==='fulfilled').length,1);assert.equal(r.find(r=>r.status==='rejected').reason.status,409);assert.equal((await snapshot()).state.eventTickets[0].history.length,1);});
 await check('door projection and cross-business isolation',async()=>{const door=await store.eventsRead(ids.door);assert.equal(door.tickets[0].credential,undefined);assert.equal(door.purchases.length,0);assert.equal(door.notices.length,0);assert.equal((await store.eventsRead(ids.other)).tickets.length,0);await assert.rejects(store.command(ids.door,command('events-refund-request',{ticketId:ticket.id})),e=>e.status===403);await assert.rejects(store.command(ids.other,command('events-admit',{performanceId:p.id,ticketId:ticket.id})),e=>e.status===403);});
 await check('receipt insert failure rolls back ticket correction, state and notices',async()=>{await admin.query("create function vega_private.fail_events_receipt() returns trigger language plpgsql as $$begin raise exception 'synthetic receipt failure';end$$;create trigger fail_events_receipt before insert on vega_private.app_commands for each row execute function vega_private.fail_events_receipt()");const before=await snapshot(),count=(await admin.query('select count(*) from vega_private.booking_email_intents')).rows;try{await assert.rejects(store.command(ids.owner,command('events-ticket-change',{ticketId:ticket.id,expectedRevision:2,operation:'rotate',reason:'Test rollback'})),/synthetic receipt failure/);assert.deepEqual(await snapshot(),before);assert.deepEqual((await admin.query('select count(*) from vega_private.booking_email_intents')).rows,count);}finally{await admin.query('drop trigger fail_events_receipt on vega_private.app_commands');}});
 await check('public discovery publishes metadata without credentials or attendees',async()=>{const publicView=await store.publicEvents('local-theatre');assert.equal(publicView.events.length,1);assert.ok(!JSON.stringify(publicView).includes(ticket.credential));assert.ok(!JSON.stringify(publicView).includes(ids.member));});
 await check('delivery remains disabled; no queued intent falsely claims delivery',async()=>{assert.equal((await admin.query('select * from vega_private.claim_booking_email(gen_random_uuid())')).rows.length,0);const view=await store.eventsRead(ids.member);assert.equal(view.notices.length,2);assert.ok(view.notices.every(n=>n.status==='intent_created'));});
 await check('class creation rejects event room conflict under same lock',async()=>{await assert.rejects(store.command(ids.owner,command('class',{title:'Conflicting class',instructor:'Teacher',location:'Main hall',capacity:2,duration:60,startsAt:'2099-01-01T21:00:00Z'})),/allocated to an event/);});
 await check('existing application projections remain compatible after Events issuance',async()=>{await store.read(ids.owner);await store.read(ids.member);const door=await store.read(ids.door);assert.equal(door.purchaseDrafts.length,0);assert.equal(door.participants.length,0);});
 await check('durable event messages reuse existing claim/prepare/finish with synthetic adapter only',async()=>{
  await admin.query("update vega_private.booking_email_configuration set enabled=true,events_enabled=true,recipient_allowlist=array['member@local.test'] where tenant_id='local' and business_id='theatre'");
  await prepareBookingEmails(db.runtime);let sends=0;
  const adapter={send:async(message,key)=>{sends++;assert.deepEqual(message.to,['member@local.test']);assert.match(message.text,/events.html/);return {state:'provider_accepted',providerId:'synthetic-'+sends};}};
  await deliverBookingEmail(db.runtime,adapter);await deliverBookingEmail(db.runtime,adapter);assert.equal(sends,2);
  const rows=(await admin.query("select status from vega_private.booking_email_intents where kind like 'event_%'")).rows;assert.ok(rows.every(r=>r.status==='provider_accepted'));
  await admin.query("update vega_private.booking_email_configuration set enabled=false,events_enabled=false");
 });
 await check('paid one-of-four fulfillment and selected-ticket refund through restricted runtime',async()=>{
  const venue=await store.command(ids.owner,command('events-venue',{name:'Paid GA room',location:'Paid GA room',areas:[{id:'floor',name:'Floor',kind:'ga',capacity:4}]}));
  const perf=await store.command(ids.owner,command('events-performance',{eventId:e.id,venueId:venue.id,layoutVersion:1,startsAt:'2099-02-01T20:00:00Z',endsAt:'2099-02-01T22:00:00Z',timeZone:'UTC',categories:[{id:'standard',name:'Standard',areaId:'floor',quota:4,priceMinor:2500,currency:'USD',salesStart:'2020-01-01T00:00:00Z',salesEnd:'2099-02-01T20:00:00Z'}]}));
  await store.command(ids.owner,command('events-publish',{performanceId:perf.id,expectedRevision:1,published:true}));
  const h=await store.command(ids.member,command('events-hold',{performanceId:perf.id,selections:Array.from({length:4},()=>({categoryId:'standard'}))}));const purchase=await store.command(ids.member,command('events-checkout',{holdId:h.holdId}));
  const prepared=await store.paymentCommand(ids.member,command('payment-prepare',{purchaseId:purchase.purchaseId,sourceDigest:'a'.repeat(64)}));
  const evidence={status:'succeeded',verified:true,normalizationVersion:1,integrationRef:db.integrationRef,referenceId:prepared.attemptId,paymentId:'synthetic-payment',transactionRef:qualifiedTransaction(db.integrationRef,'synthetic-payment'),amount:10000,currency:'USD',verification:{method:'authenticated_lookup',observedAt:new Date().toISOString(),evidenceDigest:'b'.repeat(64)}};
  await store.paymentCommand(ids.member,command('payment-observe',{purchaseId:purchase.purchaseId,attemptId:prepared.attemptId,evidence}));
  const fulfill=command('payment-fulfill',{purchaseId:purchase.purchaseId,attemptId:prepared.attemptId});await store.paymentCommand(ids.member,fulfill);await store.paymentCommand(ids.member,fulfill);
  const tickets=(await snapshot()).state.eventTickets.filter(t=>t.purchaseId===purchase.purchaseId);assert.equal(tickets.length,4);
  const refund=await store.command(ids.owner,command('events-refund-request',{ticketId:tickets[0].id,reason:'Local selected-ticket refund proof'}));
  await store.refundCommand(ids.owner,command('refund-event-observe',{purchaseId:purchase.purchaseId,operationId:refund.refundId}),{...evidence,status:'completed',referenceId:refund.refundId,amountMinor:2500,refundId:'synthetic-refund'});
  for(const ticket of tickets.slice(1))await store.command(ids.door,command('events-admit',{performanceId:perf.id,ticketId:ticket.id}));
  const after=(await snapshot()).state.eventTickets.filter(t=>t.purchaseId===purchase.purchaseId);assert.equal(after.filter(t=>t.validity==='refunded').length,1);assert.equal(after.filter(t=>t.admittedAt).length,3);
 });
 await check('competing buyers cannot partially allocate a group or oversell an overlapping seat',async()=>{
  const perf=await store.command(ids.owner,command('events-performance',{eventId:e.id,venueId:v.id,layoutVersion:1,startsAt:'2099-03-01T20:00:00Z',endsAt:'2099-03-01T22:00:00Z',timeZone:'UTC',categories:[{id:'front',name:'Front',areaId:'main',quota:2,priceMinor:0,currency:'USD',salesStart:'2020-01-01T00:00:00Z',salesEnd:'2099-03-01T20:00:00Z'}]}));
  await store.command(ids.owner,command('events-publish',{performanceId:perf.id,expectedRevision:1,published:true}));
  const hold=(actor,selection)=>store.command(actor,command('events-hold',{performanceId:perf.id,selections:[{categoryId:'front',...selection}]}));
  const results=await overlap([()=>hold(ids.member,{groupId:'pair'}),()=>hold(ids.rival,{seatId:'A2'})]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(results.find(r=>r.status==='rejected').reason.status,409);
  const rows=(await snapshot()).state.eventAllocations.filter(a=>a.performanceId===perf.id);
  assert.deepEqual(rows.map(a=>a.seatId),results[0].status==='fulfilled'?['A1','A2']:['A2']);
  assert.equal(new Set(rows.map(a=>a.buyerId)).size,1);
 });
 const reportPath=process.env.EVENTS_EVIDENCE_DIR?join(process.env.EVENTS_EVIDENCE_DIR,'database-verification.json'):new URL('../docs/events/database-verification.json',import.meta.url);
 await writeFile(reportPath,JSON.stringify({passed:true,classification:'Local native PostgreSQL 18.4, fresh synthetic cluster, restricted runtime with forced RLS; no hosted or provider operations',checks},null,2));
}finally{await db.close();}
