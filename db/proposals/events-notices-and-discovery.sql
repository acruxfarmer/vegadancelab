-- Events proposal following this repository's db/proposals convention.
-- Extend existing delivery infrastructure; do not enable senders or providers.
begin;
alter table vega_private.booking_email_configuration add column events_enabled boolean not null default false;
alter table vega_private.booking_email_intents drop constraint booking_email_intents_kind_check;
alter table vega_private.booking_email_intents add constraint booking_email_intents_kind_check check(kind in ('booking_confirmation','booking_cancellation','rebooking_confirmation','waitlist_promotion','class_cancelled','waitlist_joined','waitlist_removed','class_reminder','event_purchase','event_tickets','event_cancelled','event_rescheduled','event_ticket_changed'));

create function vega_private.event_email_recipient(t text,b text,account uuid) returns table(account_id uuid,email text)
language sql stable security definer set search_path=pg_catalog,vega_private as $$
 select u.id,lower(trim(u.email)) from auth.users u
 where u.id=account and exists(select 1 from vega_private.app_members m where m.user_id=u.id and m.tenant_id=t and m.business_id=b)
 and u.email_confirmed_at is not null and u.is_anonymous is not true and u.deleted_at is null and (u.banned_until is null or u.banned_until<now())
 and u.email ~ '^[^[:space:]@<>]+@[^[:space:]@<>]+\.[^[:space:]@<>]+$' and length(u.email)<=254;
$$;
revoke all on function vega_private.event_email_recipient(text,text,uuid) from public,anon,authenticated,vega_app_runtime;
grant execute on function vega_private.event_email_recipient(text,text,uuid) to acrux_booking_email;

create function vega_private.enqueue_event_email(t text,b text,intent jsonb) returns void
language plpgsql security definer set search_path=pg_catalog,vega_private as $$
declare recipient record; config jsonb; actor uuid; purchase jsonb;
begin
 actor:=nullif(current_setting('vega.actor_id',true),'')::uuid;
 if actor is null or not exists(select 1 from vega_private.app_members where user_id=actor and tenant_id=t and business_id=b) then raise exception 'Business access required'; end if;
 select x into purchase from vega_private.app_state s cross join lateral jsonb_array_elements(coalesce(s.state->'purchaseDrafts','[]')) x
 where s.tenant_id=t and s.business_id=b and x->>'id'=intent->>'purchaseId' and x->>'buyerId'=intent->>'accountId' and x->>'tenantId'=t and x->>'businessId'=b and x ? 'eventPerformanceId';
 if purchase is null or intent->>'kind' not in ('event_purchase','event_tickets','event_cancelled','event_rescheduled','event_ticket_changed') then raise exception 'Event purchase required'; end if;
 if purchase->>'buyerId'<>actor::text and not exists(select 1 from vega_private.app_members where user_id=actor and tenant_id=t and business_id=b and role='staff') then raise exception 'Purchase authority required'; end if;
 select * into recipient from vega_private.event_email_recipient(t,b,(purchase->>'buyerId')::uuid);
 select jsonb_build_object('name',p.name,'timeZone',p.time_zone,'tenantId',t,'businessId',b,'sender',c.sender,'origin',c.origin) into config
 from vega_private.studio_publications p join vega_private.booking_email_configuration c using(tenant_id,business_id) where p.tenant_id=t and p.business_id=b;
 insert into vega_private.booking_email_intents(id,tenant_id,business_id,reservation_id,participant_id,kind,snapshot,configuration,recipient,account_id,status,reason)
 values(intent->>'id',t,b,intent->>'reservationId',intent->>'participantId',intent->>'kind',intent->'snapshot',coalesce(config,'{}'),recipient.email,(purchase->>'buyerId')::uuid,
 case when recipient.email is null or config is null then 'needs_review' else 'intent_created' end,
 case when recipient.email is null then 'verified_account_recipient_required' when config is null then 'business_sender_required' end)
 on conflict(tenant_id,business_id,reservation_id,kind) do nothing;
end $$;
-- Expose only delivery status for Events. Keep booking column grants intact.
create policy legacy_booking_notices on vega_private.booking_email_intents
as restrictive for select to vega_app_runtime using (not starts_with(kind,'event_'));

create function vega_private.event_notice_status(t text,b text,manage boolean)
returns table(id text,kind text,status text,performance_id text,created_at timestamptz)
language sql stable security definer set search_path=pg_catalog,vega_private as $$
 select i.id,i.kind,i.status,i.snapshot->>'performanceId',i.created_at
 from vega_private.booking_email_intents i
 join vega_private.app_members m on m.tenant_id=i.tenant_id and m.business_id=i.business_id
 where i.tenant_id=t and i.business_id=b and starts_with(i.kind,'event_')
 and m.user_id::text=current_setting('vega.actor_id',true)
 and (i.account_id=m.user_id or (manage and m.role='staff'))
 order by i.created_at,i.id;
$$;
grant acrux_booking_email to postgres with set true;
grant create on schema vega_private to acrux_booking_email;
alter function vega_private.enqueue_event_email(text,text,jsonb) owner to acrux_booking_email;
alter function vega_private.event_notice_status(text,text,boolean) owner to acrux_booking_email;
revoke create on schema vega_private from acrux_booking_email;
revoke all on function vega_private.enqueue_event_email(text,text,jsonb) from public,anon,authenticated;
grant execute on function vega_private.enqueue_event_email(text,text,jsonb) to vega_app_runtime;
revoke all on function vega_private.event_notice_status(text,text,boolean) from public,anon,authenticated;
grant execute on function vega_private.event_notice_status(text,text,boolean) to vega_app_runtime;
revoke acrux_booking_email from postgres granted by postgres;

create function vega_private.public_events_discovery(studio_slug text) returns jsonb
language sql stable security definer set search_path=pg_catalog,vega_private as $$
 select jsonb_build_object('name',p.name,'slug',p.slug,'events',coalesce((
 select jsonb_agg(jsonb_build_object('id',e->>'id','title',d->>'title','description',d->>'description','image',d->>'image','location',e->>'location','startsAt',e->>'startsAt','endsAt',e->>'endsAt','timeZone',e->>'timeZone'))
 from jsonb_array_elements(coalesce(a.state->'eventPerformances','[]')) e
 join jsonb_array_elements(coalesce(a.state->'eventDefinitions','[]')) d on d->>'id'=e->>'eventId'
 where e->>'status'='published' and e->>'tenantId'=p.tenant_id and e->>'businessId'=p.business_id and d->>'tenantId'=p.tenant_id and d->>'businessId'=p.business_id
 ),'[]')) from vega_private.studio_publications p join vega_private.app_state a using(tenant_id,business_id) where p.slug=studio_slug and p.published;
$$;
grant acrux_public_projection to postgres with set true;
grant create on schema vega_private to acrux_public_projection;
alter function vega_private.public_events_discovery(text) owner to acrux_public_projection;
revoke create on schema vega_private from acrux_public_projection;
revoke all on function vega_private.public_events_discovery(text) from public,anon,authenticated;
grant execute on function vega_private.public_events_discovery(text) to vega_app_runtime;
revoke acrux_public_projection from postgres granted by postgres;
grant acrux_booking_email to postgres with set true;
create or replace function vega_private.pending_booking_email_messages() returns table(id text,kind text,snapshot jsonb,configuration jsonb,recipient text)
language sql security definer set search_path=pg_catalog,vega_private as $$
 select i.id,i.kind,i.snapshot,i.configuration,i.recipient from vega_private.booking_email_intents i
 join vega_private.booking_email_configuration c using(tenant_id,business_id)
 where i.status='intent_created' and i.message is null and c.enabled and (i.kind not like 'event_%' or c.events_enabled) and i.recipient=any(c.recipient_allowlist) order by i.created_at limit 25;
$$;
create or replace function vega_private.claim_booking_email(lease uuid) returns table(id text,message jsonb)
language plpgsql security definer set search_path=pg_catalog,vega_private as $$
begin
 update vega_private.booking_email_intents i set status='needs_review',reason='reminder_outcome_uncertain',lease_token=null,lease_until=null
 where i.kind='class_reminder' and (i.status='uncertain' or (i.status='sending' and i.lease_until<now()));
 update vega_private.booking_email_intents i set status='suppressed',reason='reminder_no_longer_eligible'
 where i.kind='class_reminder' and i.status='intent_created' and not exists(select 1 from vega_private.app_state s where s.tenant_id=i.tenant_id and s.business_id=i.business_id and vega_private.class_reminder_snapshot(s.state,i.reservation_id,i.tenant_id,i.business_id,now())=i.snapshot);

 update vega_private.booking_email_intents i set status='needs_review',reason='retry_window_or_limit_exhausted',lease_token=null,lease_until=null
 where i.status in ('sending','uncertain') and (i.lease_until is null or i.lease_until<now()) and (i.first_attempt_at<=now()-interval '23 hours' or i.attempts>=5);
 update vega_private.booking_email_intents i set status='needs_review',reason='verified_recipient_changed'
 where i.status in ('intent_created','uncertain','sending') and (i.lease_until is null or i.lease_until<now())
 and not exists(select 1 from (select * from vega_private.booking_email_recipient(i.tenant_id,i.business_id,i.participant_id) where i.kind not like 'event_%' union all select * from vega_private.event_email_recipient(i.tenant_id,i.business_id,i.account_id) where i.kind like 'event_%') r where r.email=i.recipient and r.account_id=i.account_id);
 return query with candidate as (
 select i.id from vega_private.booking_email_intents i join vega_private.booking_email_configuration c using(tenant_id,business_id)
 where i.status in ('intent_created','uncertain','sending') and i.message is not null and i.available_at<=now()
 and c.enabled and (i.kind not like 'event_%' or c.events_enabled) and i.recipient=any(c.recipient_allowlist) and (i.lease_until is null or i.lease_until<now())
 and (i.first_attempt_at is null or i.first_attempt_at>now()-interval '23 hours') and i.attempts<5
 -- Preserve lifecycle ordering for each booking, including uncertain outcomes.
 and not exists(select 1 from vega_private.booking_email_intents older where older.tenant_id=i.tenant_id and older.business_id=i.business_id and older.participant_id=i.participant_id
 and (older.kind like 'event_%')=(i.kind like 'event_%')
 and (older.kind<>'class_reminder' or (i.kind='class_reminder' and older.reservation_id=i.reservation_id)) and (older.created_at,older.id)<(i.created_at,i.id) and older.status in ('intent_created','sending','uncertain','needs_review'))
 order by i.created_at,i.id for update of i skip locked limit 1)
 update vega_private.booking_email_intents i set status='sending',lease_token=lease,lease_until=now()+interval '120 seconds',attempts=attempts+1,first_attempt_at=coalesce(first_attempt_at,now())
 from candidate c where i.id=c.id returning i.id,i.message;
end $$;
revoke acrux_booking_email from postgres granted by postgres;
commit;
