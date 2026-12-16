import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID,generateKeyPairSync} from 'node:crypto';
import pg from 'pg';
import {createApplicationStore} from '../src/runtime/refund-application-database.mjs';
import {emptyState} from '../src/application.mjs';
export const identities={owner:'11111111-1111-4111-8111-111111111111',member:'22222222-2222-4222-8222-222222222222',other:'33333333-3333-4333-8333-333333333333',door:'44444444-4444-4444-8444-444444444444',rival:'55555555-5555-4555-8555-555555555555'};
export async function localEventsDatabase(){
 const defaultBin=resolve('../vega-hardening-tools/node_modules/.pnpm/@embedded-postgres+windows-x64@18.4.0-beta.17/node_modules/@embedded-postgres/windows-x64/native/bin');
 const bin=process.env.PG_TEST_BIN||defaultBin,dir=await mkdtemp(join(tmpdir(),'acrux-events-')),password=randomUUID(),port=Number(process.env.PG_TEST_PORT||55447);
 if(!Number.isInteger(port)||port<49152||port>65535)throw Error('Use an isolated local test port');
 const run=(name,args)=>new Promise((resolve,reject)=>{const p=spawn(join(bin,name+(process.platform==='win32'?'.exe':'')),args,{windowsHide:true});let output='';p.stdout.on('data',b=>output+=b);p.stderr.on('data',b=>output+=b);p.on('error',reject);p.on('exit',code=>code?reject(Error(output)):resolve());});
 const pw=join(dir,'password');await writeFile(pw,password);try{await run('initdb',['-D',join(dir,'data'),'-U','postgres','--pwfile',pw,'--auth=scram-sha-256','--encoding=UTF8','--locale=C']);}finally{await unlink(pw);}
 await run('pg_ctl',['-D',join(dir,'data'),'-l',join(dir,'postgres.log'),'-o',`-h 127.0.0.1 -p ${port}`,'-w','start']);
 const opts={host:'127.0.0.1',port,database:'postgres',password,connectionTimeoutMillis:3000,statement_timeout:10000};
 const admin=new pg.Pool({...opts,user:'postgres'}),runtime=new pg.Pool({...opts,user:'vega_app_runtime',max:8,application_name:'acrux-events-local-test'});runtime.on('error',()=>{});
 const close=async()=>{await runtime.end();await admin.end();await run('pg_ctl',['-D',join(dir,'data'),'-m','fast','-w','stop']);};
 try{
 await admin.query('create schema vega_private;create schema auth;create role anon;create role authenticated;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean default false,deleted_at timestamptz,banned_until timestamptz);');
 for(const file of ['db/application-schema.sql','db/independent-receipts.sql','supabase/migrations/20260925034629_deterministic_receipt_discovery.sql','db/public-discovery.sql','db/booking-email.sql','db/class-waitlist-email.sql','db/class-reminder.sql','db/proposals/events-notices-and-discovery.sql']){let sql=await readFile(new URL('../'+file,import.meta.url),'utf8');
 // Native bootstrap postgres is a superuser (unlike hosted postgres). Check
 // actual temporary memberships rather than pg_has_role's superuser bypass.
 sql=sql.replace(/pg_has_role\('postgres','([^']+)','USAGE'\) or pg_has_role\('postgres','[^']+','SET'\)/g,(_,role)=>"exists(select 1 from pg_auth_members where member='postgres'::regrole and roleid='"+role+"'::regrole)");try{await admin.query(sql);}catch(e){e.message=file+': '+e.message;throw e;}}
 await admin.query(`alter role vega_app_runtime login password '${password}'`);
 const seed={...emptyState(),participants:[{id:'buyer-person',name:'Local buyer'}],staffRoleAssignments:[{tenantId:'local',businessId:'theatre',userId:identities.owner,role:'owner',revision:1},{tenantId:'local',businessId:'theatre',userId:identities.door,role:'door',revision:1}]};
 await admin.query('insert into vega_private.app_state(tenant_id,business_id,state) values($1,$2,$3),($1,$4,$3)',['local','theatre',JSON.stringify(seed),'other']);
 for(const [key,id] of Object.entries(identities)){
  await admin.query('insert into vega_private.app_members values($1,$2,$3,$4,$5)',[id,'local',key==='other'?'other':'theatre',['member','other','rival'].includes(key)?'member':'staff',key==='member'?['buyer-person']:[]]);
  await admin.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id,key+'@local.test']);
 }
 await admin.query("insert into vega_private.studio_publications(slug,tenant_id,business_id,published,name,time_zone) values('local-theatre','local','theatre',true,'Local Theatre','America/Los_Angeles')");
 await admin.query("insert into vega_private.booking_email_configuration(tenant_id,business_id,sender,origin,enabled) values('local','theatre','tickets@local.test','https://vega-development-web.onrender.com',false)");
 const receiptPublicKey=generateKeyPairSync('rsa',{modulusLength:3072}).publicKey.export({type:'spki',format:'pem'});
 const integrationRef={id:'offline-fixture',version:1,tenantId:'local',businessId:'theatre',provider:'fixture',environment:'sandbox'};
 const store=createApplicationStore(runtime,{receiptPublicKey,bookingEmails:true,resolveIntegration:async()=>integrationRef});
 const command=(action,body={})=>({action,body:{requestId:randomUUID(),...body}});
 const snapshot=async()=> (await admin.query("select state,revision from vega_private.app_state where tenant_id='local' and business_id='theatre'")).rows[0];
 return {store,admin,runtime,command,snapshot,close,port,integrationRef};
 }catch(e){await close();throw e;}
}
