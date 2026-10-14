// One allocation set inside the existing locked business aggregate. All counts
// below are projections; no cached capacity counter is authoritative.
export const inScope=(x,a)=>x?.tenantId===a.tenantId&&x?.businessId===a.businessId;
export const roomKey=v=>String(v||'').trim().toLocaleLowerCase('en-US').replace(/\s+/g,' ');
export function assertSpaceAvailable(state,{id,spaceKey,startsAt,endsAt},fail,kind='event'){
 const start=Date.parse(startsAt),end=Date.parse(endsAt);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)fail('A valid start and end time are required');
 const overlaps=(s,e)=>start<Date.parse(e)&&end>Date.parse(s);
 const performances=(state.eventPerformances||[]).filter(p=>p.status!=='cancelled'&&(kind!=='event'||p.id!==id));
 if(performances.some(p=>p.spaceKey===spaceKey&&overlaps(p.startsAt,p.endsAt)))fail('This space is already allocated to an event',409);
 if(kind!=='class'&&(state.classes||[]).some(c=>c.status==='open'&&(kind!=='class'||c.id!==id)&&roomKey(c.location)===spaceKey&&overlaps(c.startsAt,new Date(Date.parse(c.startsAt)+c.duration*60000).toISOString())))fail('This space is already allocated to a class',409);
}
export function assertClassSpace(state,c,fail){
 assertSpaceAvailable(state,{id:c.id,spaceKey:roomKey(c.location),startsAt:c.startsAt,endsAt:new Date(Date.parse(c.startsAt)+c.duration*60000).toISOString()},fail,'class');
}
export function activeAllocation(x,at){return ['committed','payment_pending'].includes(x.status)||(x.status==='held'&&Date.parse(x.expiresAt)>Date.parse(at));}
export function expireEventHolds(state,at){
 for(const x of state.eventAllocations||[])if(x.status==='held'&&Date.parse(x.expiresAt)<=Date.parse(at))x.status='expired';
}
export function assertSelection(state,p,categoryId,seatId,at,fail,excluding){
 const category=p.categories.find(x=>x.id===categoryId),area=p.layout.areas.find(x=>x.id===category?.areaId);
 if(!area||!category)fail('Ticket category unavailable',404);
 const all=(state.eventAllocations||[]).filter(x=>x.performanceId===p.id&&x.id!==excluding&&activeAllocation(x,at));
 if(all.filter(x=>x.categoryId===categoryId).length>=category.quota)fail('Ticket category allocation is full',409);
 if(all.filter(x=>x.areaId===area.id).length>=area.capacity-area.blockedCapacity)fail('This area is full',409);
 if(area.kind==='assigned'){
  const seat=area.seats.find(x=>x.id===seatId);
  if(!seat||seat.blocked)fail('This seat is unavailable',409);
  if(all.some(x=>x.seatId===seatId))fail('This seat is already held or assigned',409);
 }else if(seatId)fail('General admission does not have seat assignments');
 return {category,area};
}
export function eventAvailability(state,p,at){
 const allocations=(state.eventAllocations||[]).filter(x=>x.performanceId===p.id&&activeAllocation(x,at));
 return p.layout.areas.map(area=>({...area,remaining:area.capacity-area.blockedCapacity-allocations.filter(x=>x.areaId===area.id).length,seats:area.seats.map(s=>({...s,available:!s.blocked&&!allocations.some(x=>x.seatId===s.id)}))}));
}
