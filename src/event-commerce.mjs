import {createOwnedPurchaseDraft} from './commerce.mjs';
import {fulfillPurchase} from './fulfillment.mjs';
import {inScope,activeAllocation} from './event-allocation.mjs';
import {qualifiedTransaction,sameIntegration} from './payment-contract.mjs';

export function createEventPurchase(s,b,a,clock,fail){
 const allocations=(s.eventAllocations||[]).filter(x=>x.holdId===b.holdId&&inScope(x,a)&&x.buyerId===a.userId);
 if(!allocations.length)fail('Hold unavailable',404);
 if(allocations.some(x=>x.purchaseId)){
  const p=s.purchaseDrafts?.find(p=>p.id===allocations[0].purchaseId&&inScope(p,a)&&p.buyerId===a.userId);
  if(!p||allocations.some(x=>x.purchaseId!==p.id))fail('Checkout linkage needs review',409);return {purchaseId:p.id};
 }
 if(allocations.some(x=>x.status!=='held'||!activeAllocation(x,clock.now())))fail('Hold expired or unavailable',409);
 const p=s.eventPerformances.find(x=>x.id===allocations[0].performanceId&&inScope(x,a));
 if(!p||p.status!=='published')fail('Performance not on sale',409);
 const complimentary=allocations.every(x=>x.complimentary);
 if(complimentary&&a.role!=='staff')fail('Staff authority required',403);
 if(!complimentary&&a.role!=='member')fail('Authenticated purchaser required',403);
 const participantId=a.participantIds?.length===1&&s.participants.some(p=>p.id===a.participantIds[0])?a.participantIds[0]:null;
 const lines=allocations.map(x=>{const c=x.categoryTerms;return {allocationId:x.id,categoryId:c.id,seatId:x.seatId,priceMinor:complimentary?0:c.priceMinor,currency:c.currency};});
 const offerId='event-checkout:'+b.holdId,productId='event-performance:'+p.id;
 s.commerceProducts||=[];if(!s.commerceProducts.some(x=>x.id===productId))s.commerceProducts.push({id:productId,name:'Event admission',type:'event_ticket'});
 const terms={id:offerId,version:1,tenantId:a.tenantId,businessId:a.businessId,environment:'development',productId,productName:'Event admission',productType:'event_ticket',quantity:lines.length,currency:lines[0].currency,priceMinor:lines.reduce((n,l)=>n+l.priceMinor,0),tax:{amountMinor:0,treatment:'development_zero_tax',productionReconfirmationRequired:true},lines,fulfillmentPlan:{version:1,actions:[{id:'event-tickets',type:'EVENT_TICKETS'}]}};
 const draft=createOwnedPurchaseDraft(s,{requestId:b.requestId,offerId},a,clock,fail,terms,{buyerId:a.userId,participantId});
 draft.eventPerformanceId=p.id;draft.eventComplimentary=complimentary;draft.quoteExpiresAt=allocations[0].expiresAt;
 for(const x of allocations)x.purchaseId=draft.id;
 return {purchaseId:draft.id,totalMinor:draft.totalMinor,currency:draft.currency};
}
export function completeFreeEventPurchase(s,b,a,clock,fail){
 const p=s.purchaseDrafts?.find(p=>p.id===b.purchaseId&&inScope(p,a)&&p.buyerId===a.userId&&p.eventPerformanceId);
 if(!p||p.totalMinor!==0)fail('Zero-total event purchase required',403);
 if(p.fulfillmentStatus==='issued')return {purchaseId:p.id,status:'issued'};
 const rows=s.eventAllocations.filter(x=>x.purchaseId===p.id&&inScope(x,a));
 if(!rows.length||rows.some(x=>x.status!=='held'||!activeAllocation(x,clock.now())))fail('Hold expired',409);
 const performance=s.eventPerformances.find(x=>x.id===p.eventPerformanceId);if(performance.status==='cancelled')fail('Performance cancelled',409);
 p.status='paid';p.paymentStatus='succeeded';p.paymentConfirmedAt=clock.now();p.paymentBasis=p.eventComplimentary?'staff_complimentary':'zero_total';p.fulfillmentStatus='pending';
 return fulfillPurchase(s,p.id,a,{...clock,requestId:b.requestId});
}
// Called by Commerce payment transitions, never by client-supplied evidence.
export function guardEventPayment(s,p,action,at,fail){
 if(!p.eventPerformanceId)return;
 const rows=(s.eventAllocations||[]).filter(x=>x.purchaseId===p.id&&inScope(x,p));
 if(action==='payment-prepare'){
  const perf=s.eventPerformances.find(x=>x.id===p.eventPerformanceId&&inScope(x,p));
  if(!perf||perf.status!=='published'||rows.length!==p.terms.quantity||rows.some(x=>!activeAllocation(x,at)||!['held','payment_pending'].includes(x.status)))fail('Event allocation unavailable',409);
  for(const x of rows)x.status='payment_pending';
 }
}
export function settleEventPayment(s,p,status){
 if(!p.eventPerformanceId)return;
 // Failed and cancelled are authoritative terminal observations. Uncertainty,
 // including a lost provider response, never expires reserved payment capacity.
 if(['failed','cancelled'].includes(status))for(const x of s.eventAllocations.filter(x=>x.purchaseId===p.id))x.status='released';
}
export function requestTicketRefund(s,b,a,clock,fail){
 const t=s.eventTickets?.find(t=>t.id===b.ticketId&&inScope(t,a));
 const p=s.purchaseDrafts?.find(p=>p.id===t?.purchaseId&&inScope(p,a));
 if(!t||!p||p.paymentStatus!=='succeeded'||p.totalMinor<=0)fail('A paid ticket is required',409);
 if(t.admittedAt)fail('Correct admission before requesting a refund',409);
 if(!['active','cancelled','revoked'].includes(t.validity)||typeof b.reason!=='string'||!b.reason.trim()||b.reason.length>1000)fail('Refund reason and eligible ticket required',409);
 s.refundOperations||=[];
 if(s.refundOperations.some(r=>r.ticketId===t.id&&r.status!=='released'))fail('This ticket already has a refund obligation',409);
 const line=p.terms.lines.find(l=>l.allocationId===t.allocationId);
 const op={id:clock.id(),contract:'event-ticket-refund/1',tenantId:a.tenantId,businessId:a.businessId,purchaseId:p.id,ticketId:t.id,amountMinor:line.priceMinor,currency:p.currency,status:'prepared',executionAuthorized:false,previousValidity:t.validity,reason:b.reason,createdBy:a.userId,createdAt:clock.now(),history:[]};
 s.refundOperations.push(op);t.validity='refund_pending';t.revision++;
 s.activity.push({id:clock.id(),action:'events-refund-request',subjectId:t.id,actorId:a.userId,tenantId:a.tenantId,businessId:a.businessId,createdAt:clock.now(),requestId:b.requestId,refundId:op.id});
 return {refundId:op.id,ticketId:t.id,status:op.status,executionAuthorized:false};
}
export function observeTicketRefund(s,b,a,{evidence,now},fail){
 const op=s.refundOperations?.find(r=>r.id===b.operationId&&r.contract==='event-ticket-refund/1'&&inScope(r,a));
 const p=s.purchaseDrafts?.find(p=>p.id===op?.purchaseId&&inScope(p,a));
 const payment=s.paymentAttempts?.find(x=>x.purchaseId===p?.id&&x.id===p.activeAttemptId&&x.status==='succeeded');
 if(!op||!payment)fail('Canonical paid refund obligation required',409);
 if(op.status==='completed')return {refundId:op.id,status:'completed'};
 const e=evidence;
 if(!e||e.verified!==true||e.normalizationVersion!==1||e.paymentId!==payment.paymentId||e.amountMinor!==op.amountMinor||e.currency!==op.currency||e.referenceId!==op.id||!sameIntegration(e.integrationRef,payment.integrationRef)||!sameIntegration(e.transactionRef,qualifiedTransaction(payment.integrationRef,payment.paymentId))||e.verification?.method!=='authenticated_lookup'||!/^[a-f0-9]{64}$/.test(e.verification?.evidenceDigest||'')||!Number.isFinite(Date.parse(e.verification?.observedAt))||!['pending','unresolved','completed','failed'].includes(e.status))fail('Refund evidence does not match the selected financial obligation',409);
 if(e.status==='completed'&&(typeof e.refundId!=='string'||!e.refundId||s.refundOperations.some(r=>r.id!==op.id&&r.providerRefundId===e.refundId&&sameIntegration(r.integrationRef,e.integrationRef))))fail('Refund identity conflict',409);
 op.status=e.status==='failed'?'released':e.status;op.providerRefundId=e.refundId||null;op.integrationRef=e.integrationRef;op.history.push({status:op.status,at:now(),evidence:structuredClone(e)});
 const t=s.eventTickets.find(x=>x.id===op.ticketId&&inScope(x,a));
 if(op.status==='completed'){t.validity='refunded';t.credential=null;t.revision++;s.eventAllocations.find(x=>x.id===t.allocationId).status='released';}
 if(op.status==='released'){const perf=s.eventPerformances.find(x=>x.id===t.performanceId);t.validity=perf.status==='cancelled'?'cancelled':op.previousValidity;t.revision++;}
 return {refundId:op.id,ticketId:t.id,status:op.status};
}
