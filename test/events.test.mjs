import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {emptyState,transition} from '../src/application.mjs';
import {transition as refundTransition} from '../src/refund-application.mjs';
import {eventLayout,eventsView} from '../src/events.mjs';
import {requireStaffCommand,resolveStaffAccess} from '../src/staff-permissions.mjs';
import {qualifiedTransaction} from '../src/payment-contract.mjs';
const at='2030-01-01T10:00:00Z';
export const owner={userId:'owner',role:'staff',tenantId:'tenant',businessId:'business',participantIds:[]};
export const member={...owner,userId:'buyer',role:'member',participantIds:['person']};
export function fixture(){
 let state={...emptyState(),participants:[{id:'person',name:'Buyer'}],staffRoleAssignments:[{...owner,role:'owner'}]};let time=at;
 function command(action,body={},authority=owner,options={}){requireStaffCommand(state,{action,body},authority,resolveStaffAccess(state,authority),(m,s)=>{throw Object.assign(Error(m),{status:s})});const next=refundTransition(state,{action,body:{requestId:randomUUID(),...body}},authority,{now:()=>time,...options});state=next.state;return next.result;}
 const venue=command('events-venue',{name:'Theatre',location:'Main Hall',areas:[{id:'ga',name:'Floor',kind:'ga',capacity:4},{id:'seated',name:'Balcony',kind:'assigned',seats:[{id:'A1',row:'A',label:'1',accessible:true},{id:'A2',row:'A',label:'2'},{id:'A3',row:'A',label:'3',blocked:true}]}]});
 const event=command('events-definition',{title:'Evening performance',description:'A configurable event'});
 const performance=command('events-performance',{eventId:event.id,venueId:venue.id,layoutVersion:1,startsAt:'2030-02-01T18:00:00Z',endsAt:'2030-02-01T20:00:00Z',timeZone:'America/Los_Angeles',categories:[{id:'free',name:'Floor',areaId:'ga',quota:4,priceMinor:0,currency:'USD',salesStart:at,salesEnd:'2030-02-01T18:00:00Z'},{id:'paid',name:'Balcony',areaId:'seated',quota:2,priceMinor:2500,currency:'USD',salesStart:at,salesEnd:'2030-02-01T18:00:00Z'}]});
 command('events-publish',{performanceId:performance.id,expectedRevision:1,published:true});
 const hold=(selections,authority=member,extra={})=>command('events-hold',{performanceId:performance.id,selections,...extra},authority);
 const checkout=(h,authority=member)=>command('events-checkout',{holdId:h.holdId},authority);
 return {command,hold,checkout,venue,event,performance,get state(){return state},set time(x){time=x}};
}
function pay(f,purchaseId){
 const integrationRef={id:'test',version:1,tenantId:'tenant',businessId:'business',provider:'offline-fixture',environment:'sandbox'};
 const options={trustedPayment:true,integrationRef};
 const prepared=f.command('payment-prepare',{purchaseId,sourceDigest:'a'.repeat(64)},member,options);
 const paymentId=randomUUID(),evidence={status:'succeeded',verified:true,normalizationVersion:1,integrationRef,referenceId:prepared.attemptId,paymentId,transactionRef:qualifiedTransaction(integrationRef,paymentId),amount:f.state.purchaseDrafts.find(p=>p.id===purchaseId).totalMinor,currency:'USD',verification:{method:'authenticated_lookup',observedAt:at,evidenceDigest:'b'.repeat(64)}};
 f.command('payment-observe',{purchaseId,attemptId:prepared.attemptId,evidence},member,options);
 return {prepared,options,evidence,fulfill:()=>f.command('payment-fulfill',{purchaseId,attemptId:prepared.attemptId},member,options)};
}
test('operational groups use frozen Events seats, hold atomically and issue one ticket per seat',()=>{
 const f=fixture();
 const area={id:'tables',name:'Dining',kind:'assigned',seats:['A','B','C','D'].map(id=>({id,label:id})),seatingGroups:[
  {id:'pair',name:'Banquet',kind:'tables',tableIds:['west','east']},
  {id:'west',name:'West',kind:'table',seatIds:['A','B']},
  {id:'east',name:'East',kind:'table',seatIds:['C','D']},
  {id:'aisle',name:'Aisle pair',kind:'seats',seatIds:['B','D']}
 ]};
 const venue=f.command('events-venue',{name:'Dinner',location:'Dining room',areas:[area]});
 const terms={...f.state.eventPerformances[0].categories[0],id:'dinner',areaId:'tables',quota:4};
 const performance=f.command('events-performance',{eventId:f.event.id,venueId:venue.id,layoutVersion:1,startsAt:'2030-02-01T18:00:00Z',endsAt:'2030-02-01T20:00:00Z',timeZone:'UTC',categories:[terms]});
 f.command('events-publish',{performanceId:performance.id,expectedRevision:1,published:true});
 const select=(selections,actor=member)=>f.command('events-hold',{performanceId:performance.id,selections},actor);
 const second={...member,userId:'second'};
 const competing=select([{categoryId:'dinner',groupId:'aisle'}],second);
 assert.throws(()=>select([{categoryId:'dinner',groupId:'pair'}]),/already held/);
 assert.deepEqual(f.state.eventAllocations.map(a=>a.seatId),['B','D']);
 f.command('events-release',{holdId:competing.holdId},second);
 const hold=select([{categoryId:'dinner',groupId:'pair',holders:['One','Two','Three','Four']}]);
 const purchase=f.checkout(hold);
 f.command('events-issue-free',{purchaseId:purchase.purchaseId},member);
 const tickets=structuredClone(f.state.eventTickets);
 assert.deepEqual(tickets.map(t=>t.seatId),['A','B','C','D']);
 assert.equal(new Set(tickets.map(t=>t.credential)).size,4);
 assert.deepEqual(tickets.map(t=>t.holder),['One','Two','Three','Four']);
 f.command('events-venue',{id:venue.id,expectedRevision:1,name:'Dinner',location:'Dining room',areas:[{...area,seatingGroups:[]}]});
 const frozen=f.state.eventPerformances.find(p=>p.id===performance.id);
 assert.deepEqual(frozen.layout.areas[0].seatingGroups[0].seatIds,['A','B','C','D']);
 assert.deepEqual(f.state.eventTickets,tickets);
 assert.throws(()=>select([{categoryId:'dinner',seatId:'A'}],second),/full/);
 assert.throws(()=>select([{categoryId:'dinner',groupId:'missing'}]),/group from this category/);
 for(const bad of [
  {...area,seatingGroups:[{id:'x',name:'X',kind:'seats',seatIds:['missing']}]},
  {...area,seatingGroups:[{id:'x',name:'X',kind:'tables',tableIds:['west','east']}]},
  {...area,seatingGroups:[...area.seatingGroups,{...area.seatingGroups[1]}]},
  {...area,seatingGroups:area.seatingGroups.map(g=>g.id==='east'?{...g,seatIds:['A','C']}:g)},
  {...area,kind:'ga',capacity:4}
 ]) assert.throws(()=>eventLayout([bad]));
});
test('EV1 versioned layouts preserve performance snapshots; tenant and publication isolation',()=>{
 const f=fixture(),snapshot=structuredClone(f.state.eventPerformances[0].layout);
 f.command('events-venue',{id:f.venue.id,expectedRevision:1,name:'Renamed theatre',location:'Main Hall',areas:[{id:'new',name:'New area',kind:'standing',capacity:10}]});
 assert.deepEqual(f.state.eventPerformances[0].layout,snapshot);
 assert.throws(()=>f.command('events-publish',{performanceId:f.performance.id,expectedRevision:2,published:false},{...owner,businessId:'other'}));
 assert.equal(eventsView(f.state,{...member,businessId:'other'}).performances.length,0);
 assert.throws(()=>f.command('events-venue',{name:'Unauthorized'},member),/Staff/);
});
test('EV2 GA, blocked seats, quotas, complimentary capacity and expiry',()=>{
 const f=fixture();f.hold([{categoryId:'paid',seatId:'A1'}]);assert.throws(()=>f.hold([{categoryId:'paid',seatId:'A1'}]),/already held/);assert.throws(()=>f.hold([{categoryId:'paid',seatId:'A3'}]),/unavailable/);
 f.hold(Array.from({length:4},()=>({categoryId:'free'})),owner,{complimentary:true});assert.throws(()=>f.hold([{categoryId:'free'}]),/full/);
 f.time='2030-01-01T10:11:00Z';assert.ok(f.hold([{categoryId:'paid',seatId:'A1'}]).holdId);
});
test('EV2 both directions of class/event exclusive room conflict',()=>{
 const f=fixture();assert.throws(()=>f.command('class',{title:'Class',instructor:'Teacher',location:' MAIN HALL ',capacity:2,duration:60,startsAt:'2030-02-01T19:00:00Z'}),/allocated to an event/);
 f.command('class',{title:'Later',instructor:'Teacher',location:'Main Hall',capacity:2,duration:60,startsAt:'2030-02-01T21:00:00Z'});
 assert.throws(()=>f.command('events-performance-change',{performanceId:f.performance.id,expectedRevision:2,operation:'reschedule',startsAt:'2030-02-01T21:00:00Z',endsAt:'2030-02-01T22:00:00Z',reason:'Move'}),/allocated to a class/);
});
test('EV3 free multi-ticket Commerce fulfillment and independent QR/manual admission',()=>{
 const f=fixture(),h=f.hold([{categoryId:'free',holder:'Guest One'},{categoryId:'free',holder:'Guest Two'}]),p=f.checkout(h);
 f.command('events-issue-free',{purchaseId:p.purchaseId},member);f.command('events-issue-free',{purchaseId:p.purchaseId},member);
 assert.equal(f.state.eventTickets.length,2);assert.equal(f.state.entitlementIssuances,undefined);
 const [one,two]=f.state.eventTickets;assert.notEqual(one.credential,two.credential);
 f.command('events-admit',{performanceId:f.performance.id,credential:one.credential});assert.throws(()=>f.command('events-admit',{performanceId:f.performance.id,ticketId:one.id}),/Already/);
 f.command('events-admit',{performanceId:f.performance.id,ticketId:two.id});assert.equal(eventsView(f.state,owner,['events.manage']).reports[0].admissions,2);
});
test('EV3 paid issuance uses confirmed Commerce evidence and selected refund leaves sibling valid',()=>{
 const f=fixture(),p=f.checkout(f.hold([{categoryId:'paid',seatId:'A1'},{categoryId:'paid',seatId:'A2'}])),payment=pay(f,p.purchaseId);
 payment.fulfill();payment.fulfill();assert.equal(f.state.eventTickets.length,2);
 const [one,two]=f.state.eventTickets,op=f.command('events-refund-request',{ticketId:one.id,reason:'One guest cannot attend'});
 assert.equal(f.state.eventTickets[0].validity,'refund_pending');assert.equal(f.state.eventTickets[1].validity,'active');
 f.command('refund-event-observe',{operationId:op.refundId,purchaseId:p.purchaseId},owner,{trustedRefund:true,refundEvidence:{...payment.evidence,status:'completed',referenceId:op.refundId,amountMinor:2500,refundId:'refund-one'}});
 assert.equal(f.state.eventTickets[0].validity,'refunded');assert.equal(f.state.eventTickets[1].validity,'active');
 f.command('events-admit',{performanceId:f.performance.id,ticketId:two.id});assert.throws(()=>f.command('events-admit',{performanceId:f.performance.id,ticketId:one.id}),/Invalid/);
});
test('EV3 unresolved payment keeps seats beyond hold expiry and denies caller-forged payment',()=>{
 const f=fixture(),p=f.checkout(f.hold([{categoryId:'paid',seatId:'A1'}]));
 const integrationRef={id:'test',version:1,tenantId:'tenant',businessId:'business',provider:'offline-fixture',environment:'sandbox'};
 f.command('payment-prepare',{purchaseId:p.purchaseId,sourceDigest:null},member,{trustedPayment:true,integrationRef});f.time='2030-01-02T10:00:00Z';
 assert.throws(()=>f.hold([{categoryId:'paid',seatId:'A1'}]),/already held/);
 assert.throws(()=>f.command('events-release',{holdId:f.state.eventAllocations[0].holdId},member),/reconciled/);
 assert.throws(()=>f.command('payment-observe',{purchaseId:p.purchaseId},member),/Internal payment/);
});
test('EV4 rotation, staff reassignment and scoped credential privacy',()=>{
 const f=fixture(),p=f.checkout(f.hold([{categoryId:'free'}]));f.command('events-issue-free',{purchaseId:p.purchaseId},member);const t=f.state.eventTickets[0],old=t.credential;
 f.command('events-ticket-change',{ticketId:t.id,expectedRevision:1,operation:'reassign',holder:'New attendee',reason:'Owner approved'});
 assert.throws(()=>f.command('events-admit',{performanceId:f.performance.id,credential:old}),/Invalid/);
 const doorView=eventsView(f.state,owner,['events.admit']);assert.equal(doorView.tickets[0].credential,undefined);assert.equal(doorView.purchases.length,0);assert.equal(doorView.tickets[0].purchaserId,undefined);
 assert.equal(eventsView(f.state,member).tickets[0].credential,f.state.eventTickets[0].credential);
});
test('EV5 door role denies finances and corrections; authorized reversal retains history',()=>{
 const f=fixture(),p=f.checkout(f.hold([{categoryId:'free'}]));f.command('events-issue-free',{purchaseId:p.purchaseId},member);const t=f.state.eventTickets[0];
 const door={...owner,userId:'door'};f.state.staffRoleAssignments.push({...door,role:'door'});
 f.command('events-admit',{performanceId:f.performance.id,ticketId:t.id},door);
 assert.throws(()=>f.command('events-ticket-change',{ticketId:t.id,operation:'reverse-admission'},door),/does not allow/);
 assert.throws(()=>f.command('events-refund-request',{ticketId:t.id},door),/does not allow/);
 f.command('events-ticket-change',{ticketId:t.id,expectedRevision:2,operation:'reverse-admission',reason:'Scanned the wrong ticket'});
 f.command('events-admit',{performanceId:f.performance.id,ticketId:t.id},door);assert.equal(f.state.eventTickets[0].history.length,3);
});
test('EV6 cancellation invalidates tickets, releases inventory, preserves admission history',()=>{
 const f=fixture(),p=f.checkout(f.hold([{categoryId:'free'}]));f.command('events-issue-free',{purchaseId:p.purchaseId},member);f.command('events-performance-change',{performanceId:f.performance.id,expectedRevision:2,operation:'cancel',reason:'Venue unavailable'});
 assert.equal(f.state.eventTickets[0].validity,'cancelled');assert.equal(f.state.eventAllocations[0].status,'released');assert.throws(()=>f.command('events-admit',{performanceId:f.performance.id,ticketId:f.state.eventTickets[0].id}),/cancelled/);
});

test('EV2 inventory edits cannot displace holds; checkout retains held prices',()=>{
 const f=fixture(),h=f.hold([{categoryId:'paid',seatId:'A1'}]);
 assert.throws(()=>f.command('events-inventory',{performanceId:f.performance.id,expectedRevision:2,areaId:'seated',seatId:'A1',blocked:true}),/held or assigned/);
 const category={...f.state.eventPerformances[0].categories[1],priceMinor:5000};f.command('events-inventory',{performanceId:f.performance.id,expectedRevision:2,category});
 const p=f.checkout(h);assert.equal(p.totalMinor,2500);
});
test('EV3 confirmed payment survives failed issuance and recovers without duplicate rights',()=>{
 const f=fixture(),p=f.checkout(f.hold([{categoryId:'paid',seatId:'A1'}])),payment=pay(f,p.purchaseId);
 f.state.eventAllocations[0].status='released';payment.fulfill();assert.equal(f.state.purchaseDrafts[0].paymentStatus,'succeeded');assert.equal(f.state.purchaseDrafts[0].fulfillmentStatus,'pending');assert.equal(f.state.eventTickets.length,0);assert.equal(f.state.fulfillmentActions[0].status,'failed');
 f.state.eventAllocations[0].status='payment_pending';payment.fulfill();payment.fulfill();assert.equal(f.state.eventTickets.length,1);assert.equal(f.state.fulfillmentActions[0].attempts,2);assert.equal(f.state.purchaseDrafts[0].fulfillmentStatus,'issued');
});
test('EV3 one-of-four refund leaves three independently usable tickets; forged evidence rejected',()=>{
 const f=fixture();f.command('events-inventory',{performanceId:f.performance.id,expectedRevision:2,category:{...f.state.eventPerformances[0].categories[0],priceMinor:1500}});
 const p=f.checkout(f.hold(Array.from({length:4},()=>({categoryId:'free'})))),payment=pay(f,p.purchaseId);payment.fulfill();const tickets=structuredClone(f.state.eventTickets),op=f.command('events-refund-request',{ticketId:tickets[0].id,reason:'One attendee cancelled'});
 const evidence={...payment.evidence,status:'completed',referenceId:op.refundId,amountMinor:1500,refundId:'one-of-four'};
 assert.throws(()=>f.command('refund-event-observe',{operationId:op.refundId,purchaseId:p.purchaseId},owner,{trustedRefund:true,refundEvidence:{...evidence,amountMinor:6000}}),/does not match/);
 f.command('refund-event-observe',{operationId:op.refundId,purchaseId:p.purchaseId},owner,{trustedRefund:true,refundEvidence:evidence});
 for(const t of tickets.slice(1))f.command('events-admit',{performanceId:f.performance.id,credential:t.credential});assert.equal(f.state.eventTickets.filter(t=>t.admittedAt).length,3);assert.equal(f.state.eventTickets.filter(t=>t.validity==='refunded').length,1);
});
test('EV6 assigned seat move, reschedule and complimentary issuance preserve identities',()=>{
 const f=fixture(),p=f.checkout(f.hold([{categoryId:'paid',seatId:'A1',holder:'Invited guest'}],owner,{complimentary:true}),owner);f.command('events-issue-free',{purchaseId:p.purchaseId});const t=structuredClone(f.state.eventTickets[0]);
 f.command('events-ticket-change',{ticketId:t.id,expectedRevision:1,operation:'move',seatId:'A2',reason:'Accessibility adjustment'});
 f.command('events-performance-change',{performanceId:f.performance.id,expectedRevision:2,operation:'reschedule',startsAt:'2030-02-02T18:00:00Z',endsAt:'2030-02-02T20:00:00Z',reason:'Rescheduled performance'});
 assert.equal(f.state.eventTickets[0].id,t.id);assert.equal(f.state.eventTickets[0].seatId,'A2');assert.equal(f.state.eventTickets[0].origin,'complimentary');f.command('events-admit',{performanceId:f.performance.id,credential:t.credential});
});
