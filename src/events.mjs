import {randomUUID} from 'node:crypto';
import {ApplicationError} from './application.mjs';
import {inScope,roomKey,assertSpaceAvailable,assertSelection,expireEventHolds,eventAvailability,activeAllocation} from './event-allocation.mjs';
import {rotateTicket,credentialHash,eventTicketProjection} from './event-tickets.mjs';
import {createEventPurchase,completeFreeEventPurchase,requestTicketRefund} from './event-commerce.mjs';
const fail=(m,s=400)=>{throw new ApplicationError(m,s);};
const text=(v,max=160)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\x00-\x1f]/.test(v);
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const find=(rows,id,a)=>{const x=(rows||[]).find(x=>x.id===id&&inScope(x,a));if(!x)fail('Record unavailable',404);return x;};
const revision=(x,b)=>{if(x.revision!==b.expectedRevision)fail('This record changed. Refresh before continuing.',409);};
function seatingGroups(groups, seats, areaKind) {
 if (groups === undefined) return [];
 if (!Array.isArray(groups) || groups.length > 100 || (groups.length && areaKind !== 'assigned')) fail('Groups require an assigned seating area');
 const ids = new Set(), seatIds = new Set(seats.map(seat => seat.id));
 const tables = new Map();
 for (const group of groups) {
  if (!text(group?.id,80) || ids.has(group.id) || !text(group.name) || !['seats','table','tables'].includes(group.kind)) fail('Invalid or duplicate seating group');
  ids.add(group.id);
  if (group.kind === 'table') tables.set(group.id, group);
 }
 function members(values, allowed) {
  if (!Array.isArray(values) || !values.length || values.length > 20 || new Set(values).size !== values.length || values.some(id => !allowed.has(id))) fail('Choose 1–20 distinct members of this seating area');
  return [...values];
 }
 return groups.map(({id,name,kind,seatIds:assigned,tableIds}) => {
  if (kind !== 'tables') return {id,name,kind,seatIds:members(assigned,seatIds)};
  const selectedTables = members(tableIds,tables);
  if (selectedTables.length < 2) fail('Choose at least two tables to group');
  const combinedSeats = selectedTables.flatMap(table => members(tables.get(table).seatIds,seatIds));
  return {id,name,kind,tableIds:selectedTables,seatIds:members(combinedSeats,seatIds)};
 });
}

function selectedSeats(performance, selections) {
 if (!Array.isArray(selections) || !selections.length || selections.length > 20) fail('Choose 1–20 tickets');
 const expanded = selections.flatMap(selection => {
  if (!selection || typeof selection !== 'object') fail('Choose a valid selection');
  if (selection.groupId === undefined) return [selection];
  const category = performance.categories.find(c => c.id === selection.categoryId);
  const area = performance.layout.areas.find(a => a.id === category?.areaId);
  const group = area?.seatingGroups?.find(g => g.id === selection.groupId);
  if (!group || selection.seatId !== undefined) fail('Choose a group from this category');
  const holders = selection.holders ?? [];
  if (!Array.isArray(holders) || holders.length > group.seatIds.length) fail('Provide one holder per seat');
  return group.seatIds.map((seatId,i) => ({categoryId:category.id,seatId,holder:holders[i],groupId:group.id}));
 });
 if (expanded.length > 20) fail('Choose at most 20 tickets');
 return expanded;
}

export function eventLayout(input){
 if(!Array.isArray(input)||!input.length||input.length>30)fail('Provide 1–30 venue areas');
 const keys=new Set(),seats=new Set();
 return input.map(x=>{
  if(!text(x.id,80)||keys.has(x.id)||!text(x.name)||!['assigned','ga','standing'].includes(x.kind))fail('Invalid or duplicate area');keys.add(x.id);
  const rows=x.kind==='assigned'?x.seats:[];
  if(!Array.isArray(rows)||rows.length>1000||(x.kind==='assigned'&&!rows.length))fail('Provide identified seats');
  const mapped=rows.map(s=>{if(!text(s.id,80)||seats.has(s.id)||!text(s.label,80)||(s.row!==undefined&&(typeof s.row!=='string'||s.row.length>80)))fail('Invalid or duplicate seat');seats.add(s.id);return {id:s.id,row:s.row||'',label:s.label,accessible:s.accessible===true,blocked:s.blocked===true};});
  const capacity=x.kind==='assigned'?mapped.length:x.capacity,blockedCapacity=x.kind==='assigned'?mapped.filter(s=>s.blocked).length:(x.blockedCapacity??0);
  if(!integer(capacity,1,10000)||!integer(blockedCapacity,0,capacity))fail('Invalid area capacity');
  const groups=seatingGroups(x.seatingGroups,mapped,x.kind);
  return {id:x.id,name:x.name,kind:x.kind,capacity,blockedCapacity,seats:mapped,...(groups.length?{seatingGroups:groups}:{})};
 });
}
function imageValue(value){
 if(!value)return null;
 if(typeof value!=='string'||value.length>270000||!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(value))fail('Use a PNG or JPEG image under 190 KB');
 const bytes=Buffer.from(value.split(',')[1],'base64');
 if(bytes.length>194560||!(value.startsWith('data:image/png')?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):bytes[0]===255&&bytes[1]===216&&bytes[2]===255))fail('Invalid image content');return value;
}
export function eventsTransition(original,command,a,{id=randomUUID,now=()=>new Date().toISOString()}={}){
 const s=structuredClone(original),b=command.body||{},at=now(),scope={tenantId:a.tenantId,businessId:a.businessId};
 if(!text(b.requestId,128)||!a.userId||!a.tenantId||!a.businessId)fail('Authenticated business request required',403);
 for(const k of ['eventVenues','eventDefinitions','eventPerformances','eventAllocations','eventTickets'])s[k]||=[];
 expireEventHolds(s,at);
 const staff=()=>{if(a.role!=='staff')fail('Staff access required',403);};
 const audit=(subject,action,extra={})=>{const entry={id:id(),action,subjectId:subject.id,...scope,actorId:a.userId,requestId:b.requestId,createdAt:at,...extra};(s.activity??=[]).push(entry);if(subject.history)subject.history.push(entry);};
 let result;
 switch(command.action){
 case 'events-venue': {
  staff();if(!text(b.name)||!text(b.location))fail('Venue name and shared room/location are required');
  const areas=eventLayout(b.areas),spaceKey=roomKey(b.location);
  let v=b.id?find(s.eventVenues,b.id,a):null;
  if(v){revision(v,b);if(v.spaceKey!==spaceKey)fail('Create a new venue to change the physical room identity',409);v.revision++;v.name=b.name;}
  else {if(s.eventVenues.some(v=>v.spaceKey===spaceKey))fail('Use the existing venue for this physical room',409);v={id:id(),...scope,name:b.name,location:b.location,spaceKey,revision:1,layouts:[]};s.eventVenues.push(v);}
  v.layouts.push({version:v.revision,areas,createdAt:at});audit(v,'events-venue');result={id:v.id,revision:v.revision};break;
 }
 case 'events-definition': {
  staff();if(!text(b.title)||typeof b.description!=='string'||b.description.length>4000)fail('Event title and description are required');
  let e=b.id?find(s.eventDefinitions,b.id,a):null;const data={title:b.title,description:b.description,image:imageValue(b.image)};
  if(e){revision(e,b);Object.assign(e,data);e.revision++;}else{e={id:id(),...scope,...data,revision:1};s.eventDefinitions.push(e);}audit(e,'events-definition');result={id:e.id,revision:e.revision};break;
 }
 case 'events-performance': {
  staff();find(s.eventDefinitions,b.eventId,a);const venue=find(s.eventVenues,b.venueId,a),layout=venue.layouts.find(l=>l.version===b.layoutVersion);
  if(!layout||!text(b.timeZone,80))fail('Choose a layout version and time zone');try{new Intl.DateTimeFormat('en',{timeZone:b.timeZone});}catch{fail('Invalid time zone');}
  const start=Date.parse(b.startsAt),end=Date.parse(b.endsAt);if(start<=Date.parse(at)||!Number.isFinite(start)||!Number.isFinite(end)||end<=start)fail('Choose future start and end times');
  if(!Array.isArray(b.categories)||!b.categories.length||b.categories.length>30||new Set(b.categories.map(c=>c.id)).size!==b.categories.length)fail('Configure ticket categories');
  const categories=b.categories.map(c=>{const area=layout.areas.find(x=>x.id===c.areaId);if(!text(c.id,80)||!text(c.name)||!area||!integer(c.quota,1,area.capacity)||!integer(c.priceMinor,0,10000000)||!['USD','CAD','EUR','GBP','AUD','NZD'].includes(c.currency)||!Number.isFinite(Date.parse(c.salesStart))||!Number.isFinite(Date.parse(c.salesEnd))||Date.parse(c.salesStart)>=Date.parse(c.salesEnd)||Date.parse(c.salesEnd)>start)fail('Invalid category, price, quota or sales window');return {id:c.id,name:c.name,areaId:c.areaId,quota:c.quota,priceMinor:c.priceMinor,currency:c.currency,salesStart:c.salesStart,salesEnd:c.salesEnd};});
  if(new Set(categories.map(c=>c.currency)).size!==1)fail('Use one currency per performance');
  const p={id:id(),...scope,eventId:b.eventId,venueId:venue.id,layout:structuredClone(layout),spaceKey:venue.spaceKey,location:venue.location,startsAt:new Date(start).toISOString(),endsAt:new Date(end).toISOString(),timeZone:b.timeZone,categories,status:'draft',revision:1,history:[]};
  assertSpaceAvailable(s,p,fail);s.eventPerformances.push(p);audit(p,'events-performance');result={id:p.id,revision:p.revision};break;
 }
 case 'events-publish': {
  staff();const p=find(s.eventPerformances,b.performanceId,a);revision(p,b);if(p.status==='cancelled')fail('Cancelled performance cannot be published',409);assertSpaceAvailable(s,p,fail);p.status=b.published===true?'published':'draft';p.revision++;audit(p,'events-publish');result={id:p.id,revision:p.revision};break;
 }
 case 'events-inventory': {
  staff();const p=find(s.eventPerformances,b.performanceId,a);revision(p,b);if(p.status==='cancelled')fail('Performance cancelled',409);
  const active=s.eventAllocations.filter(x=>x.performanceId===p.id&&activeAllocation(x,at));
  if(b.category){
   const c=b.category,area=p.layout.areas.find(x=>x.id===c.areaId),old=p.categories.find(x=>x.id===c.id);
   if(!area||!text(c.id,80)||!text(c.name)||!integer(c.quota,1,area.capacity)||c.quota<active.filter(x=>x.categoryId===c.id).length||!integer(c.priceMinor,0,10000000)||c.currency!==p.categories[0].currency||!Number.isFinite(Date.parse(c.salesStart))||!Number.isFinite(Date.parse(c.salesEnd))||Date.parse(c.salesStart)>=Date.parse(c.salesEnd)||Date.parse(c.salesEnd)>Date.parse(p.startsAt))fail('Invalid category or quota below current allocations',409);
   if(old&&old.areaId!==c.areaId)fail('Existing category must keep its physical area',409);
   const updated={id:c.id,name:c.name,areaId:c.areaId,quota:c.quota,priceMinor:c.priceMinor,currency:c.currency,salesStart:c.salesStart,salesEnd:c.salesEnd};
   if(old)Object.assign(old,updated);else{if(p.categories.length>=30)fail('Maximum 30 categories');p.categories.push(updated);}
  }else{
   const area=p.layout.areas.find(x=>x.id===b.areaId);if(!area)fail('Area unavailable',404);
   if(area.kind==='assigned'){
    const seat=area.seats.find(x=>x.id===b.seatId);if(!seat||typeof b.blocked!=='boolean')fail('Choose a seat and availability');
    if(b.blocked&&active.some(x=>x.seatId===seat.id))fail('Cannot block a held or assigned seat',409);
    seat.blocked=b.blocked;area.blockedCapacity=area.seats.filter(x=>x.blocked).length;
   }else{
    if(!integer(b.blockedCapacity,0,area.capacity)||area.capacity-b.blockedCapacity<active.filter(x=>x.areaId===area.id).length)fail('Blocked capacity would displace current allocations',409);
    area.blockedCapacity=b.blockedCapacity;
   }
  }
  p.revision++;audit(p,'events-inventory');result={id:p.id,revision:p.revision};break;
 }
 case 'events-hold': {
  if(a.role!=='member'&&!(a.role==='staff'&&b.complimentary===true))fail('Sign in as a customer to purchase',403);
  const p=find(s.eventPerformances,b.performanceId,a);if(p.status!=='published'||Date.parse(p.startsAt)<=Date.parse(at))fail('Performance is not on sale',409);
  if(b.complimentary===true && a.role!=='staff')fail('Staff authority required for complimentary tickets',403);
  const group=id();
  for(const selection of selectedSeats(p,b.selections)){
   const {category,area}=assertSelection(s,p,selection.categoryId,selection.seatId,at,fail);
   if(Date.parse(category.salesStart)>Date.parse(at)||Date.parse(category.salesEnd)<=Date.parse(at))fail('Sales window is closed',409);
   if(selection.holder!==undefined&&(typeof selection.holder!=='string'||selection.holder.length>160))fail('Invalid attendee name');
   s.eventAllocations.push({id:id(),...scope,holdId:group,performanceId:p.id,categoryId:category.id,categoryTerms:structuredClone(category),areaId:area.id,seatId:selection.seatId||null,...(selection.groupId?{groupId:selection.groupId}:{}),holder:selection.holder||'',buyerId:a.userId,status:'held',complimentary:b.complimentary===true,createdAt:at,expiresAt:new Date(Date.parse(at)+600000).toISOString()});
  }
  result={holdId:group,expiresAt:new Date(Date.parse(at)+600000).toISOString()};audit({id:group},'events-hold');break;
 }
 case 'events-release': {
  const rows=s.eventAllocations.filter(x=>x.holdId===b.holdId&&inScope(x,a)&&x.buyerId===a.userId);if(!rows.length)fail('Hold unavailable',404);
  if(rows.some(x=>!['held','expired','released'].includes(x.status)))fail('Payment or issuance must be reconciled before release',409);
  for(const x of rows)x.status='released';audit({id:b.holdId},'events-release');result={released:true};break;
 }
 case 'events-checkout': result=createEventPurchase(s,b,a,{id,now},fail);break;
 case 'events-issue-free': result=completeFreeEventPurchase(s,b,a,{id,now},fail);break;
 case 'events-refund-request': staff();result=requestTicketRefund(s,b,a,{id,now},fail);break;
 case 'events-admit': {
  staff();const p=find(s.eventPerformances,b.performanceId,a);if(p.status==='cancelled')fail('Performance cancelled',409);
  let t;if(b.credential){if(typeof b.credential!=='string'||!/^evt_[A-Za-z0-9_-]{43}$/.test(b.credential))fail('Invalid ticket credential',403);t=s.eventTickets.find(t=>inScope(t,a)&&t.credential&&credentialHash(t.credential)===credentialHash(b.credential));}else t=s.eventTickets.find(t=>t.id===b.ticketId&&inScope(t,a));
  if(!t||t.performanceId!==p.id||t.validity!=='active')fail('Invalid, revoked, refunded or wrong-performance ticket',403);
  if(t.admittedAt)fail('Already admitted',409);
  t.admittedAt=at;t.revision++;audit(t,'events-admitted',{method:b.credential?'qr':'manual'});result={ticketId:t.id,holder:t.holder,seatId:t.seatId,admittedAt:at,status:'admitted'};break;
 }
 case 'events-ticket-change': {
  staff();const t=find(s.eventTickets,b.ticketId,a),p=find(s.eventPerformances,t.performanceId,a);revision(t,b);
  if(!text(b.reason,1000))fail('A recorded reason is required');
  if(t.validity!=='active'||p.status==='cancelled')fail('Only active tickets can be changed',409);
  if(b.operation==='reverse-admission'){if(!t.admittedAt)fail('No admission to reverse',409);audit(t,'events-admission-reversed',{reason:b.reason,previousAdmission:t.admittedAt});t.admittedAt=null;}
  else if(b.operation==='rotate'){rotateTicket(t,at);audit(t,'events-credential-rotated',{reason:b.reason});}
  else if(b.operation==='reassign'){if(t.admittedAt)fail('Correct admission before reassignment',409);if(!text(b.holder))fail('Attendee name required');const before=t.holder;t.holder=b.holder;rotateTicket(t,at);audit(t,'events-reassigned',{reason:b.reason,before,after:t.holder});}
  else if(b.operation==='move'){if(t.admittedAt)fail('Correct admission before moving a seat',409);const allocation=find(s.eventAllocations,t.allocationId,a);assertSelection(s,p,t.categoryId,b.seatId,at,fail,allocation.id);const before=t.seatId;allocation.seatId=b.seatId||null;t.seatId=allocation.seatId;audit(t,'events-seat-moved',{reason:b.reason,before,after:t.seatId});}
  else if(b.operation==='revoke'){t.validity='revoked';t.credential=null;const allocation=find(s.eventAllocations,t.allocationId,a);allocation.status='released';audit(t,'events-revoked',{reason:b.reason});}
  else fail('Unsupported ticket correction');
  t.revision++;result={ticketId:t.id,revision:t.revision};break;
 }
 case 'events-performance-change': {
  staff();const p=find(s.eventPerformances,b.performanceId,a);revision(p,b);if(!text(b.reason,1000)||p.status==='cancelled')fail('Active performance and reason required',409);
  if(b.operation==='cancel'){
   p.status='cancelled';for(const t of s.eventTickets.filter(t=>t.performanceId===p.id)){t.validity='cancelled';t.credential=null;t.revision++;audit(t,'events-cancelled',{reason:b.reason});}
   for(const x of s.eventAllocations.filter(x=>x.performanceId===p.id&&x.status!=='payment_pending'))x.status='released';
  }else if(b.operation==='reschedule'){
   if(Date.parse(b.startsAt)<=Date.parse(at))fail('Choose an upcoming time');const proposed={...p,startsAt:b.startsAt,endsAt:b.endsAt};assertSpaceAvailable(s,proposed,fail);const before={startsAt:p.startsAt,endsAt:p.endsAt};p.startsAt=new Date(b.startsAt).toISOString();p.endsAt=new Date(b.endsAt).toISOString();audit(p,'events-rescheduled',{reason:b.reason,before,after:{startsAt:p.startsAt,endsAt:p.endsAt}});
  }else fail('Unsupported event change');
  p.revision++;audit(p,'events-performance-change',{operation:b.operation,reason:b.reason});result={id:p.id,revision:p.revision};break;
 }
 default:fail('Events operation unavailable',404);
 }
 return {state:s,result};
}
export function eventsView(s,a,permissions=[],at=new Date().toISOString()){
 const manage=a.role==='staff'&&permissions.includes('events.manage'),door=a.role==='staff'&&permissions.includes('events.admit'),correct=a.role==='staff'&&permissions.includes('events.correct'),finance=a.role==='staff'&&permissions.includes('finance.read');
 const performances=(s.eventPerformances||[]).filter(p=>inScope(p,a)&&(manage||door||p.status==='published'||s.eventTickets?.some(t=>t.performanceId===p.id&&t.purchaserId===a.userId)));
 const tickets=(s.eventTickets||[]).filter(t=>inScope(t,a)&&(manage||door||t.purchaserId===a.userId));
 return {permissions:{manage,door,correct,refund:a.role==='staff'&&permissions.includes('refunds.manage')},venues:manage?(s.eventVenues||[]).filter(v=>inScope(v,a)):[],definitions:(s.eventDefinitions||[]).filter(e=>inScope(e,a)&&(manage||performances.some(p=>p.eventId===e.id))),performances:performances.map(p=>({...p,history:manage?p.history:[],availability:eventAvailability(s,p,at)})),tickets:tickets.map(t=>({...eventTicketProjection(t,{credential:t.purchaserId===a.userId,operations:correct}),ownedByViewer:t.purchaserId===a.userId})),holds:(s.eventAllocations||[]).filter(x=>inScope(x,a)&&x.buyerId===a.userId&&activeAllocation(x,at)),purchases:(s.purchaseDrafts||[]).filter(p=>p.eventPerformanceId&&inScope(p,a)&&(finance||p.buyerId===a.userId)).map(p=>({id:p.id,performanceId:p.eventPerformanceId,totalMinor:p.totalMinor,currency:p.currency,paymentStatus:p.paymentStatus,fulfillmentStatus:p.fulfillmentStatus,quantity:p.terms.quantity})),reports:manage?performances.map(p=>{
 const ts=tickets.filter(t=>t.performanceId===p.id),alloc=(s.eventAllocations||[]).filter(x=>x.performanceId===p.id&&activeAllocation(x,at)),purchases=(s.purchaseDrafts||[]).filter(x=>x.eventPerformanceId===p.id);
 return {performanceId:p.id,sold:ts.filter(t=>t.origin==='purchase').length,issued:ts.length,complimentary:ts.filter(t=>t.origin==='complimentary').length,activeHolds:alloc.filter(x=>x.status==='held').length,paymentPending:alloc.filter(x=>x.status==='payment_pending').length,remaining:eventAvailability(s,p,at).reduce((n,a)=>n+a.remaining,0),admissions:ts.filter(t=>t.admittedAt).length,invalidated:ts.filter(t=>t.validity!=='active').length,recoveryExceptions:purchases.filter(p=>['pending','unresolved'].includes(p.paymentStatus)||(p.paymentStatus==='succeeded'&&p.fulfillmentStatus!=='issued')).length,refundExceptions:(s.refundOperations||[]).filter(r=>purchases.some(p=>p.id===r.purchaseId)&&!['completed','released'].includes(r.status)).length};
 }):[]};
}
