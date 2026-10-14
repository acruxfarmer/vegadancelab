import { createServer } from 'node:http';
import { receiveSquareWebhook } from './square-webhook.mjs';
import { readFile } from 'node:fs/promises';
import { createApplicationApi } from './refund-application-api.mjs';
import { sandboxPaymentEnabled } from './direct-payments.mjs';
import {mediaDeliveryOrigins} from './media-delivery-configuration.mjs';

export function createDevelopmentServer(env = process.env, persistSquareEvent, checkIngestion, applicationStore) {
  if (env.VEGA_ENV !== 'development' || env.VEGA_EXTERNAL_EFFECTS !== 'disabled') {
    throw new Error('Vega development runtime requires external effects disabled');
  }
  const api=createApplicationApi(env,applicationStore);
  return createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    const deliveryOrigins=mediaDeliveryOrigins(env).join(' ');
    res.setHeader('Content-Security-Policy',`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob: ${deliveryOrigins}; connect-src 'self' ${deliveryOrigins}; frame-src https://www.youtube.com https://player.vimeo.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`);
    if(req.method==='GET'&&req.url==='/health/application'){
      void(async()=>{try{if(!applicationStore||env.SUPABASE_URL!=='https://cjdoczrxcjynjhgpgqop.supabase.co'||!env.SUPABASE_PUBLISHABLE_KEY)throw new Error();await applicationStore.check();res.writeHead(200);res.end(JSON.stringify({status:'application_runtime_ready',environment:'development',squareEnabled:sandboxPaymentEnabled(env)}));}catch{res.writeHead(503);res.end(JSON.stringify({status:'application_runtime_unavailable',squareEnabled:sandboxPaymentEnabled(env)}));}})();return;
    }
    if(req.url.startsWith('/api/')){void api(req,res);return;}
    const files={'/entitlements-ui.js':['entitlements-ui.js','text/javascript; charset=utf-8'],'/cancellation-ui.js':['cancellation-ui.js','text/javascript; charset=utf-8'],'/session.js':['session.js','text/javascript; charset=utf-8'],'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/integration.js':['integration.js','text/javascript; charset=utf-8'],'/styles.css':['styles.css','text/css; charset=utf-8']};
    for(const file of ['rental-ui.js','rental-management.js'])files['/'+file]=[file,'text/javascript; charset=utf-8'];
    files['/external-media-player.js']=['external-media-player.js','text/javascript; charset=utf-8'];
    files['/external-media-management.js']=['external-media-management.js','text/javascript; charset=utf-8'];
    files['/media-library.js']=['media-library.js','text/javascript; charset=utf-8'];
    files['/media-connections.html']=['media-connections.html','text/html; charset=utf-8'];
    files['/media-connections.js']=['media-connections.js','text/javascript; charset=utf-8'];
    files['/native-player.js']=['native-player.js','text/javascript; charset=utf-8'];
    files['/acrux-player.js']=['acrux-player.js','text/javascript; charset=utf-8'];
    files['/player-source.js']=['player-source.js','text/javascript; charset=utf-8'];
    files['/acrux-player.css']=['acrux-player.css','text/css; charset=utf-8'];
    files['/vendor/hls-1.7.3.light.min.js']=['vendor/hls-1.7.3.light.min.js','text/javascript; charset=utf-8'];
    for(const [file,type] of [['manage-media.html','text/html'],['manage-media.js','text/javascript'],['watch.html','text/html'],['watch.js','text/javascript'],['media-access.js','text/javascript']])files['/'+file]=[file,type+'; charset=utf-8'];
    files['/media-ui.js']=['media-ui.js','text/javascript; charset=utf-8'];
    files['/media-poster.svg']=['media-poster.svg','image/svg+xml'];
    files['/member-booking.js']=['member-booking.js','text/javascript; charset=utf-8'];
    files['/member-cancellation.js']=['member-cancellation.js','text/javascript; charset=utf-8'];
    files['/promotion-notices.js']=['promotion-notices.js','text/javascript; charset=utf-8'];
    files['/cancellation-notices.js']=['cancellation-notices.js','text/javascript; charset=utf-8'];
    files['/member-portal.js']=['member-portal.js','text/javascript; charset=utf-8'];
    files['/staff-booking.js']=['staff-booking.js','text/javascript; charset=utf-8'];
    files['/reporting-audit.js']=['reporting-audit.js','text/javascript; charset=utf-8'];
    files['/attendance-ui.js']=['attendance-ui.js','text/javascript; charset=utf-8'];
    files['/class-cancellation-ui.js']=['class-cancellation-ui.js','text/javascript; charset=utf-8'];
    files['/class-editing-ui.js']=['class-editing-ui.js','text/javascript; charset=utf-8'];
    files['/class-duplication-ui.js']=['class-duplication-ui.js','text/javascript; charset=utf-8'];
    files['/occurrence-history.js']=['occurrence-history.js','text/javascript; charset=utf-8'];
    files['/reservation-history.js']=['reservation-history.js','text/javascript; charset=utf-8'];
    files['/refund-ui.js']=['refund-ui.js','text/javascript; charset=utf-8'];
    files['/commerce-ui.js']=['commerce-ui.js','text/javascript; charset=utf-8'];
    files['/payment-status.js']=['payment-status.js','text/javascript; charset=utf-8'];
    files['/roster-navigation.js']=['roster-navigation.js','text/javascript; charset=utf-8'];
    files['/schedule-navigation.js']=['schedule-navigation.js','text/javascript; charset=utf-8'];
    files['/customer-profile-ui.js']=['customer-profile-ui.js','text/javascript; charset=utf-8'];
    files['/front-desk-ui.js']=['front-desk-ui.js','text/javascript; charset=utf-8'];
    files['/staff-waitlist.js']=['staff-waitlist.js','text/javascript; charset=utf-8'];
    files['/request-journal.js']=['request-journal.js','text/javascript; charset=utf-8'];
    files['/financial-report.js']=['financial-report.js','text/javascript; charset=utf-8'];
    files['/financial-report-ui.js']=['financial-report-ui.js','text/javascript; charset=utf-8'];
    files['/attendance-report.js']=['attendance-report.js','text/javascript; charset=utf-8'];
    files['/attendance-report-ui.js']=['attendance-report-ui.js','text/javascript; charset=utf-8'];
    files['/front-desk-operations.js']=['front-desk-operations.js','text/javascript; charset=utf-8'];
    files['/staff-roles-ui.js']=['staff-roles-ui.js','text/javascript; charset=utf-8'];
    for(const [file,type] of [['member.html','text/html'],['join.html','text/html'],['discovery.css','text/css'],['discovery.js','text/javascript'],['join.js','text/javascript']])files['/'+file]=[file,type+'; charset=utf-8'];
    for(const [file,type] of [['events.html','text/html'],['events-ui.js','text/javascript'],['events.css','text/css'],['vendor/jsqr-1.4.0.js','text/javascript']])files['/'+file]=[file,type+'; charset=utf-8'];
    const asset=files[req.url.split('?')[0]];
    if(asset&&req.method==='GET'){
      void readFile(new URL(`../../public/${asset[0]}`,import.meta.url)).then(body=>{res.writeHead(200,{'Content-Type':asset[1]});res.end(body);}).catch(()=>{res.writeHead(503);res.end(JSON.stringify({error:'Application assets unavailable'}));});return;
    }
    if (req.method === 'GET' && req.url === '/health/ingestion') {
      void (async () => {
        try {
          if (!checkIngestion || !persistSquareEvent || env.SQUARE_ENVIRONMENT !== 'sandbox' || !env.SQUARE_WEBHOOK_SIGNATURE_KEY || env.SQUARE_WEBHOOK_NOTIFICATION_URL !== 'https://vega-development-web.onrender.com/webhooks/square') throw new Error('Not configured');
          await checkIngestion();
          res.writeHead(200); res.end(JSON.stringify({ status: 'durable_ingestion_ready', environment: 'development' }));
        } catch { res.writeHead(503); res.end(JSON.stringify({ status: 'durable_ingestion_unavailable' })); }
      })();
      return;
    }
    if (req.url === '/webhooks/square') {
      void receiveSquareWebhook(req, res, env, persistSquareEvent);
      return;
    }
    if (req.method === 'GET' && req.url === '/health/live') {
      res.writeHead(200);
      res.end(JSON.stringify({ application: 'vega', environment: 'development', status: 'alive' }));
      return;
    }
    // Deployment liveness is not evidence that provider credentials are configured.
    res.writeHead(503);
    res.end(JSON.stringify({ status: 'foundation_setup_pending' }));
  });
}
