-- Aero Seva mapping-only feature. Additive migration: does not drop or alter existing tables.
create extension if not exists pgcrypto;
create table if not exists public.shipment_mappings (
  id uuid primary key default gen_random_uuid(),
  bill_no text not null unique,
  carrier text not null,
  awb text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists shipment_mappings_bill_no_idx on public.shipment_mappings (bill_no);
alter table public.shipment_mappings enable row level security;
-- All reads/writes are performed by the Netlify function using the service-role key.
-- Do not expose the service-role key in browser files or GitHub.
