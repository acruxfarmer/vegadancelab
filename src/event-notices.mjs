import {createHash} from 'node:crypto';
import {validEmail} from './booking-email.mjs';
export function eventNoticeIntents(before,after,a){
 const intents=[];
 const add=(p,kind,subject,version)=>{
  const performance=after.eventPerformances?.find(x=>x.id===p.eventPerformanceId),event=after.eventDefinitions?.find(x=>x.id===performance?.eventId);
  if(!performance||!event)return;
  const id=createHash('sha256').update(JSON.stringify(['event-notice/1',a.tenantId,a.businessId,p.id,kind,subject,version])).digest('hex');
  intents.push({id,kind,reservationId:'event:'+id,participantId:p.participantId||'account:'+p.buyerId,purchaseId:p.id,accountId:p.buyerId,snapshot:{performanceId:performance.id,title:event.title,startsAt:performance.startsAt,timeZone:performance.timeZone,status:performance.status,purchaseId:p.id}});
 };
 for(const p of after.purchaseDrafts||[]){
  if(!p.eventPerformanceId||p.tenantId!==a.tenantId||p.businessId!==a.businessId)continue;
  const old=before.purchaseDrafts?.find(x=>x.id===p.id);
  if(p.paymentStatus==='succeeded'&&old?.paymentStatus!=='succeeded')add(p,'event_purchase',p.id,1);
  if(p.fulfillmentStatus==='issued'&&old?.fulfillmentStatus!=='issued')add(p,'event_tickets',p.id,1);
  const performance=after.eventPerformances.find(x=>x.id===p.eventPerformanceId),previous=before.eventPerformances?.find(x=>x.id===performance.id);
  if(previous&&performance.revision!==previous.revision&&p.fulfillmentStatus==='issued'){
   if(performance.status==='cancelled'&&previous.status!=='cancelled')add(p,'event_cancelled',performance.id,performance.revision);
   else if(performance.startsAt!==previous.startsAt||performance.endsAt!==previous.endsAt)add(p,'event_rescheduled',performance.id,performance.revision);
  }
  for(const t of after.eventTickets||[]){
   if(t.purchaseId!==p.id)continue;const prev=before.eventTickets?.find(x=>x.id===t.id);
   if(prev&&t.revision!==prev.revision&&(t.holder!==prev.holder||t.seatId!==prev.seatId||t.credentialVersion!==prev.credentialVersion||t.validity!==prev.validity))add(p,'event_ticket_changed',t.id,t.revision);
  }
 }
 return intents;
}
export function eventNoticeMessage(intent,configuration){
 const titles={event_purchase:'Your event purchase is confirmed',event_tickets:'Your event tickets are ready',event_cancelled:'Your event has been cancelled',event_rescheduled:'Your event time has changed',event_ticket_changed:'Your ticket has changed'};
 const title=titles[intent.kind],s=intent.snapshot;
 if(!title||!validEmail(intent.recipient)||!validEmail(configuration.sender)||!configuration.name)throw Error('Verified contact and sender required');
 const link=new URL('/events.html',configuration.origin);if(link.protocol!=='https:'||link.origin!==configuration.origin)throw Error('Invalid ticket retrieval origin');link.searchParams.set('tenant',configuration.tenantId);link.searchParams.set('business',configuration.businessId);
 return {from:`${configuration.name.replace(/[<>\r\n"]/g,'')} <${configuration.sender}>`,to:[intent.recipient],subject:`${configuration.name}: ${title}`,text:[title,s.title,new Intl.DateTimeFormat('en',{timeZone:s.timeZone,dateStyle:'full',timeStyle:'short'}).format(new Date(s.startsAt)),`Status: ${s.status}`,`Retrieve your individual tickets and review current details: ${link.href}`,'Financial refunds, where needed, have a separate confirmation. This notice does not confirm a refund.'].join('\n\n')};
}
