import {createSession} from './session.js';
import {createRequestJournal} from './request-journal.js';
const root=document.querySelector('#event-workspace'),notice=document.querySelector('#notice'),connection=document.querySelector('#connection');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const field=(name,label,value='',type='text',extra='')=>`<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const money=(amount,currency)=>new Intl.NumberFormat(undefined,{style:'currency',currency}).format(amount/100);
const date=p=>new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:p.timeZone}).format(new Date(p.startsAt));
const journal=createRequestJournal(sessionStorage);let data,tab='discover',selected,busy=false,admissionPending=false,stream,frame,scope,cameraGeneration=0;
const session=createSession({storage:sessionStorage,onLost:()=>{stopCamera();resetNotice();scope=null;data=null;login();},onReady:()=>load(),onPending:()=>{stopCamera();resetNotice();root.textContent='Checking your session…';}});
function login(){document.querySelector('#sign-out').hidden=true;root.innerHTML='<form id="event-login" class="card"><h2>Sign in to your business</h2><p>Use your existing account to discover events and retrieve your tickets.</p>'+field('email','Email','','email','required autocomplete="username"')+field('password','Password','','password','required autocomplete="current-password"')+'<button type="submit">Sign in</button></form>';publicDiscovery();}
async function request(path,body){const token=await session.access(),generation=session.generation();const response=await fetch(path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(scope?{'x-vega-tenant':scope.tenantId,'x-vega-business':scope.businessId}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',signal:AbortSignal.timeout(20000)});const result=await response.json();if(generation!==session.generation())throw Error('Session changed.');if(response.status===401)session.clear();if(!response.ok)throw Object.assign(Error(result.error||'Please try again.'),{status:response.status});return result;}
async function load(){try{if(!scope){const choices=(await request('/api/businesses')).businesses;const params=new URLSearchParams(location.search);scope=choices.find(b=>b.tenantId===params.get('tenant')&&b.businessId===params.get('business'))||(choices.length===1?choices[0]:null);if(!scope){root.innerHTML='<section class="card"><h2>Choose your business</h2>'+choices.map((b,i)=>`<button data-business="${i}">${esc(b.name)}</button>`).join('')+'</section>';root.querySelectorAll('[data-business]').forEach(b=>b.onclick=()=>{scope=choices[Number(b.dataset.business)];load();});return;}}data=await request('/api/events');document.querySelector('#sign-out').hidden=false;render();}catch(e){notice.textContent=e.message;}}
async function mutate(action,body){if(!navigator.onLine)throw Error('Connection unavailable. No admission or change can be confirmed.');const entry=await journal.acquire(scope,'/api/events',{action,...body});try{const result=await request('/api/events',{action,...body,requestId:entry.requestId});journal.complete(entry);return result;}catch(e){if(e.status>=400&&e.status<500)journal.complete(entry);throw e;}}
function performanceCards(){return data.performances.map(p=>{const e=data.definitions.find(e=>e.id===p.eventId);return `<article class="card">${e?.image?`<img class="event-art" src="${esc(e.image)}" alt="">`:'<div class="event-placeholder" aria-hidden="true">✦</div>'}<p class="eyebrow">${esc(p.status)} · ${esc(p.location)}</p><h2>${esc(e?.title)}</h2><p>${esc(e?.description)}</p><p>${esc(date(p))} · ${esc(p.timeZone)}</p><p class="muted">${p.availability.reduce((n,a)=>n+a.remaining,0)} available · ${p.categories.map(c=>`${esc(c.name)} ${money(c.priceMinor,c.currency)}`).join(' / ')}</p>${p.status==='published'?`<button class="primary" data-select="${esc(p.id)}">Choose tickets</button>`:''}${data.permissions.manage?` <button data-manage="${esc(p.id)}">Manage</button>`:''}</article>`;}).join('')||'<section class="card"><h2>No published events yet</h2><p>Events will appear here when your business publishes them.</p></section>';}
function groupChoices(area, category) {
 const available = new Set(area.seats.filter(seat => seat.available).map(seat => seat.id));
 return (area.seatingGroups || []).map(group => {
  const ready = group.seatIds.every(id => available.has(id));
  const value = esc(JSON.stringify([category.id, group.id]));
  return `<label><input type="checkbox" name="group" value="${value}" data-size="${group.seatIds.length}" ${ready?'':'disabled'}> ${esc(group.name)} · ${group.seatIds.length} seats · ${esc(group.seatIds.join(', '))}</label>`;
 }).join('');
}
function groupEditor() {
 return '<details><summary>Operational seating groups and tables</summary><p>For assigned seating, enter one grouping per line. Use Name = A1, A2 for seats and tables. For combined tables, use Group name = Table one, Table two.</p>' +
  [['seats','Named seat groups'],['table','Named tables'],['tables','Combined tables']].map(([kind,label]) => `<label>${label}<textarea name="groups-${kind}" maxlength="8000"></textarea></label>`).join('') + '</details>';
}
function readGroups(form, seats) {
 const ids = new Map(seats.flatMap(s => [[s.row+s.label,s.id],[s.id,s.id]]));
 const groups = [];
 for (const kind of ['seats','table','tables']) {
  for (const line of form.get('groups-'+kind).split(/\r?\n/).filter(line => line.trim())) {
   const parts = line.split('=').map(value => value.trim());
   if (parts.length !== 2 || !parts[0]) throw Error('Use Name = members on each grouping line.');
   const values = parts[1].split(',').map(value => value.trim());
   groups.push({id:parts[0],name:parts[0],kind,...(kind==='tables'?{tableIds:values}:{seatIds:values.map(value=>ids.get(value)??value)})});
  }
 }
 return groups;
}
function restoreGroupFields(form, venue) {
 const area = venue?.layouts.at(-1).areas.find(area => area.id === form.elements.areaCode.value);
 for (const kind of ['seats','table','tables']) {
  const groups = form.elements.appendArea.checked ? [] : (area?.seatingGroups||[]).filter(group => group.kind === kind);
  form.elements['groups-'+kind].value = groups.map(group => group.id+' = '+(group.tableIds||group.seatIds).join(', ')).join('\n');
 }
}
function selection(p){return `<button data-back>Back to events</button><form id="event-select" class="card"><h2>${esc(data.definitions.find(e=>e.id===p.eventId)?.title)}</h2><p>${esc(date(p))} · ${esc(p.location)}</p><p>Choose up to 20 tickets. Seats are held for ten minutes while you review checkout.</p>${p.categories.map(c=>{const area=p.availability.find(a=>a.id===c.areaId);return `<fieldset><legend>${esc(c.name)} · ${money(c.priceMinor,c.currency)}</legend><p>${esc(area.name)} · ${area.remaining} available</p>${area.kind==='assigned'?`${groupChoices(area,c)}<div class="seat-grid">${area.seats.map(s=>`<label><input type="checkbox" name="seat" value="${esc(c.id+'|'+s.id)}" ${s.available?'':'disabled'}> ${esc(s.row)} ${esc(s.label)}${s.accessible?' ♿':''}</label>`).join('')}</div>`:field('qty:'+c.id,'Quantity',0,'number','min="0" max="20"')} </fieldset>`;}).join('')}${data.permissions.manage?'<label><input type="checkbox" name="complimentary" checked required> Complimentary staff allocation</label>':''}${field('holders','Optional attendee names (comma separated)')}<button type="submit">Hold selected tickets</button></form>`;}
function notices(){return '<section class="card"><h3>Ticket delivery & notices</h3><p class="muted">Provider acceptance does not confirm inbox delivery. Retrieve tickets here if delivery needs review.</p>'+((data.notices||[]).map(n=>'<p>'+esc(n.kind.replaceAll('_',' '))+' · '+esc(({intent_created:'Queued',sending:'Processing',provider_accepted:'Accepted by provider',delivered:'Delivered',failed:'Failed — needs attention',uncertain:'Confirmation pending',needs_review:'Needs review'})[n.status]||n.status)+'</p>').join('')||'<p>No delivery status recorded yet.</p>')+'</section>';}
function tickets(){return '<h2>Your tickets</h2><p>Each QR code admits one person. You can present or print these tickets for your guests.</p><div class="event-grid">'+data.tickets.filter(t=>t.ownedByViewer).map(t=>{const p=data.performances.find(p=>p.id===t.performanceId),e=data.definitions.find(e=>e.id===p?.eventId);return `<article class="card ticket"><p class="eyebrow">${esc(t.validity)}${t.admittedAt?' · ADMITTED':''}</p><h2>${esc(e?.title)}</h2><p>${p?esc(date(p)):''}</p><h3>${esc(t.holder||'Unassigned attendee')}</h3><p>${t.seatId?'Seat '+esc(t.seatId):'General admission'}</p>${t.qr&&!t.admittedAt?`<img class="qr" src="data:image/svg+xml,${encodeURIComponent(t.qr)}" alt="Admission QR code for ${esc(t.holder||'this ticket')}">`:''}<p class="muted">Ticket ${esc(t.id)}</p>${t.admittedAt?'<p>Admission recorded. This ticket cannot be used again.</p>':''}</article>`;}).join('')+'</div>'+notices()+'<h2>Purchases & recovery</h2>'+data.purchases.map(p=>`<section class="card"><p>${p.quantity} tickets · ${money(p.totalMinor,p.currency)} · Payment ${esc(p.paymentStatus)} · Tickets ${esc(p.fulfillmentStatus)}</p>${p.paymentStatus==='not_started'&&p.totalMinor===0?`<button data-issue="${esc(p.id)}">Complete free purchase</button>`:''}<p class="muted">${esc(p.id)}</p>${p.totalMinor>0&&p.paymentStatus!=='succeeded'?'<p>Paid checkout is prepared through Commerce. Financial execution is disabled in this Development preview. Your hold can expire unless a payment attempt has started.</p>':''}</section>`).join('');}
function venueForm(){return `<details><summary>Create or version a venue</summary><form id="event-venue" class="card"><label>Existing venue (leave blank to create)<select name="id"><option value="">New venue</option>${data.venues.map(v=>`<option value="${esc(v.id)}">${esc(v.name)} · version ${v.revision}</option>`).join('')}</select></label>${field('name','Venue name','','text','required maxlength="160"')}${field('location','Shared physical room / existing class location','','text','required maxlength="160"')}<p class="muted">Use the same location name as class scheduling to protect exclusive occupancy. Each save creates a new layout version.</p>${field('areaName','Area / section name','Main area','text','required')}${field('areaCode','Section code','main','text','required maxlength="40"')}<label><input name="appendArea" type="checkbox"> Add this section to the existing venue layout</label><label>Area type<select name="kind"><option value="assigned">Assigned seating</option><option value="ga">General admission</option><option value="standing">Standing room</option></select></label><div class="row-fields">${field('rows','Assigned rows',3,'number','min="1" max="25"')}${field('seats','Seats per row',8,'number','min="1" max="40"')}${field('capacity','GA / standing capacity',50,'number','min="1" max="10000"')}${field('blockedCapacity','GA blocked / reserved capacity',0,'number','min="0"')}</div>${field('blocked','Blocked / reserved seats (comma separated)','')}${field('accessible','Accessible seats (comma separated)','')}<p class="muted">Seats use A1, A2, B1… Save another version to change the chart. Existing performances retain their chart.</p>${groupEditor()}<button type="submit">Save venue layout</button></form></details>`;}
function ownerForms(){return `<h2>Event operations</h2>${venueForm()}<details><summary>Create an event</summary><form id="event-definition" class="card"><label>Event to edit<select name="eventDefinitionId"><option value="">New event</option>${data.definitions.map(e=>`<option value="${esc(e.id)}">${esc(e.title)}</option>`).join('')}</select></label>${field('title','Event title','','text','required maxlength="160"')}<label>Description<textarea name="description" maxlength="4000" required></textarea></label><label>Event image · PNG or JPEG, maximum 190 KB<input name="image" type="file" accept="image/png,image/jpeg"></label><button type="submit">Save event</button></form></details><details><summary>Schedule a performance</summary><form id="event-performance" class="card"><label>Event<select name="eventId" required>${data.definitions.map(e=>`<option value="${esc(e.id)}">${esc(e.title)}</option>`).join('')}</select></label><label>Venue layout<select name="layout" required>${data.venues.flatMap(v=>v.layouts.map(l=>`<option value="${esc(v.id+'|'+l.version)}">${esc(v.name)} · version ${l.version}</option>`)).join('')}</select></label><div class="row-fields">${field('startsAt','Start (this device’s time)','','datetime-local','required')}${field('endsAt','End (this device’s time)','','datetime-local','required')}</div>${field('timeZone','Display time zone',Intl.DateTimeFormat().resolvedOptions().timeZone,'text','required')}${field('categoryName','Ticket category','Admission','text','required')}<div class="row-fields">${field('priceMinor','Ticket price',0,'number','min="0" max="100000" step="0.01" required')}${field('currency','Currency','USD','text','required maxlength="3"')}</div>${field('salesStart','Sales open (this device’s time)','','datetime-local','required')}<p class="muted">One category is created for each layout area, sharing that area’s physical capacity.</p><button type="submit">Save performance</button></form></details><div class="event-grid">${performanceCards()}</div>`;}
function inventoryForms(p){return '<details><summary>Ticket categories & inventory</summary><form id="event-category" class="card"><h3>Add or update a category</h3><p>Existing holds and purchase prices stay frozen.</p>'+field('categoryId','Category code (use an existing code to edit)','', 'text','required')+field('name','Category name','','text','required')+'<label>Physical area<select name="areaId">'+p.layout.areas.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join('')+'</select></label>'+field('quota','Category quota',1,'number','min="1" required')+field('priceMinor','Ticket price',0,'number','min="0" step="0.01" required')+field('salesStart','Sales start (device time)','','datetime-local','required')+field('salesEnd','Sales end (device time)','','datetime-local','required')+'<button type="submit">Save category</button><p>'+p.categories.map(c=>esc(c.id)+': '+esc(c.name)+' · '+c.quota+' quota').join(' / ')+'</p></form><form id="event-block" class="card"><h3>Block / reserve inventory</h3><label>Area<select name="areaId">'+p.layout.areas.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join('')+'</select></label>'+field('seatId','Assigned seat to change')+'<label><input name="blocked" type="checkbox" checked> Block assigned seat</label>'+field('blockedCapacity','GA blocked capacity',0,'number','min="0"')+'<button type="submit">Update availability</button></form></details>';}
function manage(p){const report=data.reports.find(r=>r.performanceId===p.id);return `<button data-back>Back to events</button><section class="card"><h2>${esc(data.definitions.find(e=>e.id===p.eventId)?.title)}</h2><p>${esc(date(p))} · ${esc(p.status)}</p><button data-publish="${esc(p.id)}">${p.status==='published'?'Unpublish':'Publish performance'}</button><form id="event-change"><h3>Reschedule or cancel</h3><label>Action<select name="operation"><option value="reschedule">Reschedule</option><option value="cancel">Cancel performance</option></select></label><div class="row-fields">${field('startsAt','New start (device time)','','datetime-local')}${field('endsAt','New end (device time)','','datetime-local')}</div>${field('reason','Reason','','text','required maxlength="1000"')}<button type="submit">Apply event change</button></form></section>${inventoryForms(p)}${report?'<section class="card"><h3>Performance report</h3><div class="event-grid">'+Object.entries(report).filter(([k])=>k!=='performanceId').map(([k,v])=>`<div><span class="stat">${v}</span><p>${esc(k.replace(/([A-Z])/g,' $1'))}</p></div>`).join('')+'</div></section>':''}${data.permissions.correct?'<section class="card"><h3>Ticket operations</h3>'+data.tickets.filter(t=>t.performanceId===p.id).map(t=>`<details><summary>${esc(t.holder||'Unassigned attendee')} · ${esc(t.seatId||'GA')} · ${esc(t.validity)}</summary><form data-ticket-change="${esc(t.id)}"><label>Correction<select name="operation"><option value="reassign">Reassign holder</option><option value="rotate">Replace QR credential</option><option value="move">Move seat in same category</option><option value="reverse-admission">Reverse admission</option><option value="revoke">Revoke ticket</option>${data.permissions.refund?'<option value="refund">Request selected-ticket refund</option>':''}</select></label>${field('holder','New holder')}${field('seatId','New seat ID')}${field('reason','Reason','','text','required')}<button type="submit">Apply ticket operation</button></form><p class="muted">${esc(t.id)} · ${t.history?.length||0} audit entries</p></details>`).join('')+'</section>':''}`;}
function door(){return `<section class="card"><h2>Door admission</h2><label>Performance<select id="door-performance"><option value="">Choose performance</option>${data.performances.map(p=>`<option value="${esc(p.id)}" ${selected===p.id?'selected':''}>${esc(data.definitions.find(e=>e.id===p.eventId)?.title)} · ${esc(date(p))}</option>`).join('')}</select></label><p>One confirmed admission per ticket. Scans and manual admission use the same record.</p><div class="toolbar"><button id="start-camera">Scan QR with camera</button><button id="stop-camera" disabled>Stop camera</button></div><video id="camera" playsinline muted hidden></video><div id="door-feedback"></div><label>Scan a ticket image<input id="qr-image" type="file" accept="image/*"></label><form id="scan-credential">${field('credential','Scanner input (QR reader)','','text','required autocomplete="off"')}<button type="submit">Validate & admit</button></form><label>Find guest or ticket<input id="guest-search" type="search" placeholder="Name, seat or ticket ID"></label><div id="guest-results"></div><details><summary>Connection-loss procedure</summary><p>Pause admission when confirmation is unavailable. Keep the ticket and retry the same scan or manual request after connectivity returns. A retry retrieves any earlier committed result. Never admit based on a queued scan or screenshot of success. Ask the event lead to resolve uncertain cases against the guest list. Any physical admission outside the system must be documented by staff and reconciled by an authorized lead; do not mark it successful offline.</p></details></section>`;}
function resetNotice(){root.before(notice);notice.textContent='';delete notice.dataset.outcome;}
function render(){stopCamera();resetNotice();const extras=document.querySelectorAll('[data-extra-nav]');extras.forEach(e=>e.remove());for(const [key,label,allowed] of [['manage','Manage',data.permissions.manage],['door','Door',data.permissions.door]])if(allowed){const b=document.createElement('button');b.dataset.tab=key;b.dataset.extraNav='';b.textContent=label;document.querySelector('.event-header nav').prepend(b);}if(tab==='manage')root.innerHTML=selected?manage(data.performances.find(p=>p.id===selected)):ownerForms();else if(tab==='tickets')root.innerHTML=tickets();else if(tab==='door'){root.innerHTML=door();root.querySelector('#door-feedback').append(notice);guestList();}else root.innerHTML=selected?selection(data.performances.find(p=>p.id===selected)):'<div class="event-grid">'+performanceCards()+'</div>';}
function guestList(){const target=document.querySelector('#guest-results');if(!target)return;const q=(document.querySelector('#guest-search')?.value||'').toLowerCase();target.innerHTML=data.tickets.filter(t=>t.performanceId===selected&&[t.holder,t.id,t.seatId].join(' ').toLowerCase().includes(q)).map(t=>`<div class="guest"><div><strong>${esc(t.holder||'Unassigned attendee')}</strong><p>${esc(t.seatId||'General admission')} · ${esc(t.validity)}${t.admittedAt?' · Admitted':''}</p><p class="muted">${esc(t.id)}</p></div><button data-admit="${esc(t.id)}" ${t.admittedAt||t.validity!=='active'?'disabled':''}>Admit</button></div>`).join('')||'<p>No matching tickets.</p>';}
function feedback(message, outcome='') {
 notice.textContent=message;
 notice.dataset.outcome=outcome;
}
async function admit(body) {
 if (!selected) throw Error('Choose a performance first.');
 if (admissionPending) return;
 const performanceId=selected, panel=document.querySelector('#door-feedback');
 const current=()=>panel?.isConnected && selected===performanceId && session.active();
 admissionPending=true;
 try {
  feedback('Checking ticket…');
  try {
   const result=await mutate('admit',{performanceId,...body});
   if (!current()) return;
   const guest=result.holder || result.seatId || '';
   feedback('Admission recorded'+(guest?' for '+guest:'')+'.'+(result.independentReceipt?.state==='pending'?' Independent recovery confirmation is pending.':''),'admitted');
  } catch (error) {
   if (!current()) return;
   feedback(error.message==='Already admitted'?'Already admitted. Do not admit again.':'Admission not confirmed. '+error.message,'denied');
   if (error.status!==409) return;
  }
  // Keep the active video and the operator's guest filter while refreshing authoritative state.
  try {
   const updated=await request('/api/events');
   if (!current()) return;
   data=updated;
   if (!data.permissions.door) { tab='discover'; selected=null; render(); return; }
   guestList();
  } catch {
   if (current()) notice.textContent+=' Guest list refresh unavailable.';
  }
 } finally { admissionPending=false; }
}
function stopCamera() {
 cameraGeneration++;
 cancelAnimationFrame(frame);
 stream?.getTracks().forEach(track=>track.stop());
 stream=null;
 const video=root.querySelector('#camera');
 if (video) {
  video.hidden=true;
  video.srcObject=null;
  root.querySelector('#start-camera').disabled=false;
  root.querySelector('#stop-camera').disabled=true;
 }
}
async function startCamera() {
 if (!selected) throw Error('Choose a performance first.');
 stopCamera();
 const generation=cameraGeneration, video=root.querySelector('#camera');
 const active=()=>generation===cameraGeneration && video.isConnected;
 root.querySelector('#start-camera').disabled=true;
 root.querySelector('#stop-camera').disabled=false;
 try {
  const candidate=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
  if (!active()) { candidate.getTracks().forEach(track=>track.stop()); return; }
  stream=candidate;
  video.hidden=false;
  video.srcObject=candidate;
  const track=candidate.getVideoTracks()[0];
  track.addEventListener('ended',()=>{
   if (active()) { stopCamera(); feedback('Camera disconnected. Start the camera to resume scanning.'); }
  });
  await video.play();
  if (!active()) return;
  feedback('Camera ready. Present a ticket.');
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true});
  let heldCode=null, blankSince=null, previousFrame=-Infinity;
  async function scan(time) {
   if (!active()) return;
   try {
    if (time-previousFrame>=120 && video.readyState>=2 && video.videoWidth && video.videoHeight) {
     previousFrame=time;
     const scale=Math.min(1,960/Math.max(video.videoWidth,video.videoHeight));
     const width=Math.max(1,Math.round(video.videoWidth*scale)), height=Math.max(1,Math.round(video.videoHeight*scale));
     if (canvas.width!==width || canvas.height!==height) { canvas.width=width; canvas.height=height; }
     ctx.drawImage(video,0,0,width,height);
     const pixels=ctx.getImageData(0,0,width,height);
     const code=window.jsQR(pixels.data,width,height)?.data;
     if (!code) {
      blankSince??=time;
      if (time-blankSince>=600) heldCode=null;
     } else {
      blankSince=null;
      if (code!==heldCode && !admissionPending && !busy) {
       heldCode=code;
       await admit({credential:code});
      }
     }
    }
   } catch {
    if (active()) { stopCamera(); feedback('Camera could not read the video. Start it again or use guest lookup.','denied'); }
    return;
   }
   if (active()) frame=requestAnimationFrame(scan);
  }
  frame=requestAnimationFrame(scan);
 } catch (error) {
  if (active()) { stopCamera(); throw error; }
 }
}
async function scanFile(file){if(file.size>10000000)throw Error('Choose a ticket image smaller than 10 MB.');const bitmap=await createImageBitmap(file),canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);const img=ctx.getImageData(0,0,canvas.width,canvas.height),qr=window.jsQR(img.data,img.width,img.height);bitmap.close();if(!qr)throw Error('No readable QR code found. Try manual guest lookup.');await admit({credential:qr.data});}
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b||busy)return;try{if(b.dataset.tab){tab=b.dataset.tab;selected=null;if(data)render();return;}if(b.id==='sign-out'){scope=null;await session.signOut();return;}if(b.dataset.select){selected=b.dataset.select;tab='discover';render();return;}if(b.dataset.manage){selected=b.dataset.manage;tab='manage';render();return;}if(b.hasAttribute('data-back')){selected=null;render();return;}if(b.id==='start-camera'){await startCamera();return;}if(b.id==='stop-camera'){stopCamera();return;}if(b.dataset.admit){busy=true;await admit({ticketId:b.dataset.admit});}if(b.dataset.publish){busy=true;const p=data.performances.find(p=>p.id===b.dataset.publish);await mutate('publish',{performanceId:p.id,expectedRevision:p.revision,published:p.status!=='published'});await load();notice.textContent='Publication updated.';}if(b.dataset.issue){busy=true;await mutate('issue-free',{purchaseId:b.dataset.issue});await load();notice.textContent='Tickets issued. Open My tickets to present them.';}}catch(error){notice.textContent=error.message;}finally{busy=false;}});
document.addEventListener('input',e=>{if(e.target.id==='guest-search')guestList();});
document.addEventListener('change',async e=>{try{if(e.target.id==='door-performance'){stopCamera();selected=e.target.value;root.querySelector('#guest-search').value='';feedback('');guestList();}if(e.target.id==='qr-image'&&e.target.files[0])await scanFile(e.target.files[0]);if(e.target.name==='eventDefinitionId'){const chosen=data.definitions.find(x=>x.id===e.target.value);if(chosen){e.target.form.elements.title.value=chosen.title;e.target.form.elements.description.value=chosen.description;}}if(e.target.name==='id'&&e.target.closest('#event-venue')){const v=data.venues.find(v=>v.id===e.target.value);if(v){e.target.form.elements.name.value=v.name;e.target.form.elements.location.value=v.location;}}if(e.target.closest('#event-venue')&&['id','areaCode','appendArea'].includes(e.target.name)){const form=e.target.form;restoreGroupFields(form,data.venues.find(venue=>venue.id===form.elements.namedItem('id').value));}}catch(error){notice.textContent=error.message;}});
root.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;busy=true;const form=e.target,f=new FormData(form),v=Object.fromEntries(f);notice.textContent='Saving…';try{
 if(form.getAttribute('id')==='event-login'){const res=await fetch('/api/auth/sign-in',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(v)}),value=await res.json();if(!res.ok)throw Error(value.error);session.accept(value);await load();notice.textContent='';return;}
 if(form.getAttribute('id')==='event-venue'){const existing=data.venues.find(x=>x.id===v.id),blocked=v.blocked.split(',').map(x=>x.trim()),accessible=v.accessible.split(',').map(x=>x.trim());const seats=Array.from({length:Number(v.rows)},(_,r)=>Array.from({length:Number(v.seats)},(_,i)=>({id:(v.areaCode==='main'?'':v.areaCode+':')+String.fromCharCode(65+r)+(i+1),row:String.fromCharCode(65+r),label:String(i+1)}))).flat().map(s=>({...s,blocked:blocked.includes(s.id)||blocked.includes(s.row+s.label),accessible:accessible.includes(s.id)||accessible.includes(s.row+s.label)}));await mutate('venue',{...(existing?{id:existing.id,expectedRevision:existing.revision}:{}),name:v.name,location:v.location,areas:[...(existing&&v.appendArea==='on'?existing.layouts.at(-1).areas:[]),{id:v.areaCode,name:v.areaName,kind:v.kind,capacity:Number(v.capacity),blockedCapacity:Number(v.blockedCapacity),seats:v.kind==='assigned'?seats:[],seatingGroups:readGroups(f,seats)}]});}
 if(form.getAttribute('id')==='event-definition'){const existing=data.definitions.find(x=>x.id===v.eventDefinitionId),file=f.get('image');let image=existing?.image||null;if(file?.size){if(file.size>194560)throw Error('Choose an image smaller than 190 KB.');image=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});}await mutate('definition',{...(existing?{id:existing.id,expectedRevision:existing.revision}:{}),title:v.title,description:v.description,image});}
 if(form.getAttribute('id')==='event-performance'){const [venueId,version]=v.layout.split('|'),layout=data.venues.find(x=>x.id===venueId).layouts.find(l=>l.version===Number(version));await mutate('performance',{eventId:v.eventId,venueId,layoutVersion:Number(version),startsAt:new Date(v.startsAt).toISOString(),endsAt:new Date(v.endsAt).toISOString(),timeZone:v.timeZone,categories:layout.areas.map(area=>({id:area.id,name:v.categoryName,areaId:area.id,quota:area.capacity,priceMinor:Math.round(Number(v.priceMinor)*100),currency:v.currency.toUpperCase(),salesStart:new Date(v.salesStart).toISOString(),salesEnd:new Date(v.startsAt).toISOString()}))});}
 if(form.getAttribute('id')==='event-select'){const selections=f.getAll('seat').map(x=>{const [categoryId,seatId]=x.split('|');return {categoryId,seatId};});for(const [key,value] of f)if(key.startsWith('qty:'))for(let n=0;n<Math.min(21,Number(value));n++)selections.push({categoryId:key.slice(4)});const holders=(v.holders||'').split(',').map(x=>x.trim());selections.forEach((s,i)=>s.holder=holders[i]||'');
  let offset=selections.length;
  for(const input of form.querySelectorAll('[name=group]:checked')){
   const [categoryId,groupId]=JSON.parse(input.value),size=Number(input.dataset.size);
   selections.push({categoryId,groupId,holders:holders.slice(offset,offset+size)});
   offset+=size;
  }
  const hold=await mutate('hold',{performanceId:selected,selections,complimentary:v.complimentary==='on'});const purchase=await mutate('checkout',{holdId:hold.holdId});tab='tickets';selected=null;await load();notice.textContent='Tickets held. Review your purchase below and complete free checkout when ready.';return;}
 if(form.getAttribute('id')==='event-category'){const p=data.performances.find(p=>p.id===selected);await mutate('inventory',{performanceId:p.id,expectedRevision:p.revision,category:{id:v.categoryId,name:v.name,areaId:v.areaId,quota:Number(v.quota),priceMinor:Math.round(Number(v.priceMinor)*100),currency:p.categories[0].currency,salesStart:new Date(v.salesStart).toISOString(),salesEnd:new Date(v.salesEnd).toISOString()}});}
 if(form.getAttribute('id')==='event-block'){const p=data.performances.find(p=>p.id===selected);await mutate('inventory',{performanceId:p.id,expectedRevision:p.revision,areaId:v.areaId,seatId:v.seatId,blocked:v.blocked==='on',blockedCapacity:Number(v.blockedCapacity)});}
 if(form.getAttribute('id')==='event-change'){const p=data.performances.find(p=>p.id===selected);await mutate('performance-change',{performanceId:p.id,expectedRevision:p.revision,operation:v.operation,reason:v.reason,...(v.operation==='reschedule'?{startsAt:new Date(v.startsAt).toISOString(),endsAt:new Date(v.endsAt).toISOString()}:{})});}
 if(form.dataset.ticketChange){const t=data.tickets.find(t=>t.id===form.dataset.ticketChange);await mutate(v.operation==='refund'?'refund-request':'ticket-change',{ticketId:t.id,expectedRevision:t.revision,operation:v.operation,reason:v.reason,holder:v.holder,seatId:v.seatId});}
 if(form.getAttribute('id')==='scan-credential'){await admit({credential:v.credential.trim()});return;}
 await load();notice.textContent='Saved.';
 }catch(error){notice.textContent=(form.getAttribute('id')==='scan-credential'?'Admission not confirmed. ':'')+error.message;}finally{busy=false;}});
function connectivity(){connection.hidden=navigator.onLine;if(!navigator.onLine && stream)feedback('Connection unavailable. Pause admission. Present the ticket again after reconnecting.','denied');}window.addEventListener('offline',connectivity);window.addEventListener('online',connectivity);window.addEventListener('pagehide',stopCamera);connectivity();if(session.restore())load();else login();

async function publicDiscovery(){const slug=new URLSearchParams(location.search).get('studio');if(!slug||!/^[a-z0-9-]{1,80}$/.test(slug))return;try{const response=await fetch('/api/events/public/'+encodeURIComponent(slug),{cache:'no-store'});if(!response.ok)return;const view=await response.json();if(session.active())return;root.insertAdjacentHTML('beforeend','<h2>'+esc(view.name)+'</h2><div class="event-grid">'+view.events.map(e=>'<article class="card"><h2>'+esc(e.title)+'</h2><p>'+esc(e.description)+'</p><p>'+esc(date(e))+' · '+esc(e.location)+'</p><p>Sign in above to select tickets.</p></article>').join('')+'</div>');}catch{}}
