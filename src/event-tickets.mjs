import {randomBytes,createHash} from 'node:crypto';
import {inScope} from './event-allocation.mjs';
export const credentialHash=value=>createHash('sha256').update(value).digest('hex');
export function rotateTicket(ticket,at){
 if(ticket.credential){ticket.credentialHistory.push({digest:credentialHash(ticket.credential),revokedAt:at});}
 ticket.credential='evt_'+randomBytes(32).toString('base64url');ticket.credentialVersion++;return ticket;
}
export function issueEventTickets(state,p,clock){
 const performance=state.eventPerformances?.find(x=>x.id===p.eventPerformanceId&&inScope(x,p));
 if(!performance||performance.status==='cancelled')throw Error('Performance requires reconciliation');
 const allocations=state.eventAllocations.filter(x=>x.purchaseId===p.id&&inScope(x,p));
 if(allocations.length!==p.terms.quantity||allocations.some(x=>!['held','payment_pending','committed'].includes(x.status)))throw Error('Allocation requires reconciliation');
 state.eventTickets||=[];
 const ids=[];
 for(const allocation of allocations){
  let ticket=state.eventTickets.find(t=>t.allocationId===allocation.id&&inScope(t,p));
  if(ticket&&ticket.purchaseId!==p.id)throw Error('Ticket lineage conflict');
  if(!ticket){
   ticket={id:clock.id(),tenantId:p.tenantId,businessId:p.businessId,performanceId:performance.id,purchaseId:p.id,purchaserId:p.buyerId,allocationId:allocation.id,categoryId:allocation.categoryId,areaId:allocation.areaId,seatId:allocation.seatId,holder:allocation.holder||'',origin:p.eventComplimentary?'complimentary':p.totalMinor===0?'free':'purchase',validity:'active',admittedAt:null,revision:1,credential:null,credentialVersion:0,credentialHistory:[],history:[],issuedAt:clock.now()};
   rotateTicket(ticket,clock.now());state.eventTickets.push(ticket);
  }
  allocation.status='committed';ids.push(ticket.id);
 }
 return {ticketIds:ids};
}
export function eventTicketProjection(ticket,{credential=false,operations=false}={}){
 const {id,performanceId,categoryId,areaId,seatId,holder,origin,validity,admittedAt,revision}=ticket;
 return {id,performanceId,categoryId,areaId,seatId,holder,origin,validity,admittedAt,revision,...(credential&&validity==='active'?{credential:ticket.credential}:{}),...(operations?{history:structuredClone(ticket.history)}:{})};
}
