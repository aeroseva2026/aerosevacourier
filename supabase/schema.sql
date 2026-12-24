-- SAFE ADDITIVE MIGRATION. Does not drop, rename, or delete existing data.
create extension if not exists pgcrypto;
create table if not exists public.shipment_mappings (
 id uuid primary key default gen_random_uuid(),
 bill_no text not null unique,
 carrier text not null,
 awb text not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.shipment_mappings add column if not exists mode text not null default 'url';
alter table public.shipment_mappings add column if not exists tracking_url text;
alter table public.shipment_mappings add column if not exists api_provider text;
create index if not exists shipment_mappings_bill_no_idx on public.shipment_mappings(bill_no);
alter table public.shipment_mappings enable row level security;
create table if not exists public.shipment_tracking_event (
 id uuid primary key default gen_random_uuid(),
 bill_no text not null,
 status text not null,
 location text,
 message text,
 created_at timestamptz not null default now()
);
alter table public.shipment_tracking_event add column if not exists bill_no text;
create index if not exists shipment_tracking_event_bill_no_idx on public.shipment_tracking_event(bill_no,created_at desc);
alter table public.shipment_tracking_event enable row level security;
-- Netlify function accesses these tables with SUPABASE_SERVICE_ROLE_KEY only.
-- Never put the service-role key in browser JavaScript or GitHub.
