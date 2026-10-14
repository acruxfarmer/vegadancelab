// Synthetic loopback preview. No hosted credentials, provider calls or deployments.
import {eventsBrowserFixture} from './events-browser-fixture.mjs';
import {identities} from './events-local-database.mjs';
const fixture=await eventsBrowserFixture(),{store,command}=fixture;
for(const [title,kind,day] of [['Community Dance Night','ga','01'],['Winter Showcase','assigned','02']]){
 const areas=kind==='ga'?[{id:'floor',name:'Main floor',kind:'ga',capacity:60}]:[{id:'orchestra',name:'Orchestra',kind:'assigned',seats:Array.from({length:32},(_,i)=>({id:String.fromCharCode(65+Math.floor(i/8))+(i%8+1),row:String.fromCharCode(65+Math.floor(i/8)),label:String(i%8+1),accessible:i<2,blocked:i===31}))}];
 const venue=await store.command(identities.owner,command('events-venue',{name:title+' venue',location:kind==='ga'?'Community Hall':'Main Theatre',areas}));
 const event=await store.command(identities.owner,command('events-definition',{title,description:kind==='ga'?'An open floor, good music and room for everyone. Bring your friends for a community evening.':'Take your seat for an evening of performances. Choose your own place in the theatre.'}));
 const performance=await store.command(identities.owner,command('events-performance',{eventId:event.id,venueId:venue.id,layoutVersion:1,startsAt:`2099-02-${day}T02:00:00Z`,endsAt:`2099-02-${day}T04:00:00Z`,timeZone:'America/Los_Angeles',categories:[{id:'admission',name:'Admission',areaId:areas[0].id,quota:kind==='ga'?60:32,priceMinor:0,currency:'USD',salesStart:'2026-01-01T00:00:00Z',salesEnd:`2099-02-${day}T02:00:00Z`}]}));
 await store.command(identities.owner,command('events-publish',{performanceId:performance.id,expectedRevision:1,published:true}));
}
console.log(JSON.stringify({preview:fixture.url+'/events.html?studio=local-theatre',classification:'Synthetic local preview only',accounts:['owner@local.test','member@local.test','door@local.test'],password:'synthetic',databasePort:fixture.port}));
let stopping=false;for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{if(stopping)return;stopping=true;await fixture.close();process.exit(0);});
