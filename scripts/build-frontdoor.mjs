import { mkdir,copyFile } from 'node:fs/promises';
const root=new URL('../',import.meta.url);
await mkdir(new URL('dist-frontdoor/',root),{recursive:true});
await copyFile(new URL('public/commerce-ui.js',root),new URL('dist-frontdoor/commerce-ui.js',root));
await copyFile(new URL('public/front-desk-ui.js',root),new URL('dist-frontdoor/front-desk-ui.js',root));
await copyFile(new URL('public/payment-status.js',root),new URL('dist-frontdoor/payment-status.js',root));
for(const file of ['index.html','styles.css','app.js','integration.js','session.js','request-journal.js','cancellation-ui.js','entitlements-ui.js','member-booking.js','member-cancellation.js','member-portal.js','staff-booking.js','reporting-audit.js','class-cancellation-ui.js'])await copyFile(new URL(`public/${file}`,root),new URL(`dist-frontdoor/${file}`,root));
console.log('Vega front door built from allowlisted public assets');
await copyFile(new URL('public/attendance-ui.js',root),new URL('dist-frontdoor/attendance-ui.js',root));
await copyFile(new URL('public/staff-waitlist.js',root),new URL('dist-frontdoor/staff-waitlist.js',root));
await copyFile(new URL('public/class-editing-ui.js',root),new URL('dist-frontdoor/class-editing-ui.js',root));
await copyFile(new URL('public/class-duplication-ui.js',root),new URL('dist-frontdoor/class-duplication-ui.js',root));
await copyFile(new URL('public/occurrence-history.js',root),new URL('dist-frontdoor/occurrence-history.js',root));
await copyFile(new URL('public/schedule-navigation.js',root),new URL('dist-frontdoor/schedule-navigation.js',root));

await copyFile(new URL('public/roster-navigation.js',root),new URL('dist-frontdoor/roster-navigation.js',root));

await copyFile(new URL('public/reservation-history.js',root),new URL('dist-frontdoor/reservation-history.js',root));

await copyFile(new URL('public/promotion-notices.js',root),new URL('dist-frontdoor/promotion-notices.js',root));
await copyFile(new URL('public/cancellation-notices.js',root),new URL('dist-frontdoor/cancellation-notices.js',root));

await copyFile(new URL('public/customer-profile-ui.js',root),new URL('dist-frontdoor/customer-profile-ui.js',root));

await copyFile(new URL('public/staff-roles-ui.js',root),new URL('dist-frontdoor/staff-roles-ui.js',root));
await copyFile(new URL('public/front-desk-operations.js',root),new URL('dist-frontdoor/front-desk-operations.js',root));
for(const file of ['attendance-report.js','attendance-report-ui.js','financial-report.js','financial-report-ui.js'])await copyFile(new URL('public/'+file,root),new URL('dist-frontdoor/'+file,root));

for(const file of ['member.html','join.html','discovery.css','discovery.js','join.js'])await copyFile(new URL('public/'+file,root),new URL('dist-frontdoor/'+file,root));

await mkdir(new URL('dist-frontdoor/vendor/',root),{recursive:true});
for(const file of ['events.html','events-ui.js','events.css','vendor/jsqr-1.4.0.js','vendor/jsqr-LICENSE.txt'])await copyFile(new URL('public/'+file,root),new URL('dist-frontdoor/'+file,root));
