import {createServer} from 'node:http';
import {createApplicationApi} from '../src/runtime/refund-application-api.mjs';
import {createDevelopmentServer} from '../src/runtime/refund-web.mjs';
import {localEventsDatabase,identities} from './events-local-database.mjs';
export async function eventsBrowserFixture(){
 const db=await localEventsDatabase();
 const env={VEGA_ENV:'development',VEGA_EXTERNAL_EFFECTS:'disabled',SUPABASE_URL:'https://cjdoczrxcjynjhgpgqop.supabase.co',SUPABASE_PUBLISHABLE_KEY:'local-synthetic'};
 const api=createApplicationApi(env,db.store,async(url,init)=>{
  if(!url.startsWith(env.SUPABASE_URL+'/auth/v1/'))throw Error('Provider/network calls forbidden in this fixture');
  if(url.includes('/token?')){const b=JSON.parse(init.body),role=b.email?.split('@')[0]||b.refresh_token;const ok=Object.hasOwn(identities,role)&&(b.password==='synthetic'||b.refresh_token===role);return {ok,status:ok?200:401,json:async()=>({access_token:role,refresh_token:role,expires_in:3600})};}
  const role=init.headers.Authorization?.replace('Bearer ','');return {ok:!!identities[role],status:identities[role]?200:401,json:async()=>({id:identities[role],email:role+'@local.test',email_confirmed_at:'2026-01-01T00:00:00Z',is_anonymous:false})};
 });
 const assets=createDevelopmentServer(env),server=createServer((req,res)=>{if(req.url.startsWith('/api/'))void api(req,res);else assets.emit('request',req,res);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 return {...db,server,url:`http://127.0.0.1:${server.address().port}`,close:async()=>{await new Promise(r=>server.close(r));await db.close();}};
}
