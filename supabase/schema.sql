-- ==============================================================================
-- DealSense PostgreSQL Schema for Supabase
-- Run this SQL in your Supabase SQL Editor to enable cloud persistence.
-- ==============================================================================

create extension if not exists "pgcrypto";

create table if not exists public.search_runs (
  id uuid primary key default gen_random_uuid(),
  raw_query text not null,
  canonical_label text not null,
  spec jsonb not null,
  recommendation jsonb,
  pipeline_metadata jsonb,
  created_at timestamptz not null default now(),
  created_at_ist text not null
);

create table if not exists public.retailer_quotes (
  id uuid primary key default gen_random_uuid(),
  search_run_id uuid references public.search_runs(id) on delete cascade,
  retailer text not null check (retailer in ('amazon', 'flipkart', 'croma', 'reliance_digital')),
  listed_title text,
  matched_variant text,
  listed_price numeric,
  mrp numeric,
  discount_pct numeric,
  seller text,
  availability text,
  delivery_estimate text,
  offers jsonb not null default '[]'::jsonb,
  effective_price numeric,
  calculation_basis jsonb,
  match_confidence integer not null default 0,
  product_url text,
  image_url text,
  retrieved_at timestamptz not null default now(),
  retrieved_at_ist text not null,
  verification_status text not null,
  failure_reason text
);

create index if not exists idx_retailer_quotes_run on public.retailer_quotes(search_run_id);
create index if not exists idx_search_runs_created on public.search_runs(created_at desc);

create table if not exists public.saved_products (
  id uuid primary key default gen_random_uuid(),
  canonical_label text not null,
  spec jsonb not null,
  best_retailer text,
  best_effective_price numeric,
  best_product_url text,
  last_search_run_id uuid references public.search_runs(id) on delete set null,
  last_retrieved_at_ist text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.price_history (
  id uuid primary key default gen_random_uuid(),
  canonical_label text not null,
  retailer text not null,
  listed_price numeric,
  effective_price numeric,
  verification_status text not null,
  product_url text,
  recorded_at timestamptz not null default now(),
  recorded_at_ist text not null
);

create index if not exists idx_price_history_label on public.price_history(canonical_label, recorded_at asc);

create table if not exists public.price_monitors (
  id uuid primary key default gen_random_uuid(),
  tinyfish_monitor_id text,
  canonical_label text not null,
  retailer text not null,
  product_url text not null,
  target_price numeric,
  schedule_cron text not null default '0 */6 * * *',
  status text not null default 'active',
  created_at timestamptz not null default now()
);
