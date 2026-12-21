-- NewGiGs Supabase PostgreSQL Schema, Realtime, and Storage Setup
-- Run this SQL in your Supabase Dashboard -> SQL Editor

-- 1. Core Application Tables
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  email TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.services (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.market_listings (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.market_requests (
  id TEXT PRIMARY KEY,
  owner_id TEXT,
  buyer_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.referrals (
  id TEXT PRIMARY KEY,
  referrer_id TEXT,
  referred_user_id TEXT,
  status TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.hire_requests (
  id TEXT PRIMARY KEY,
  service_id TEXT,
  service_provider_id TEXT,
  client_id TEXT,
  status TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_settings (
  id TEXT PRIMARY KEY,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Helpful Indexes
CREATE INDEX IF NOT EXISTS idx_services_user_id ON public.services (user_id);
CREATE INDEX IF NOT EXISTS idx_market_listings_user_id ON public.market_listings (user_id);
CREATE INDEX IF NOT EXISTS idx_market_requests_owner_id ON public.market_requests (owner_id);
CREATE INDEX IF NOT EXISTS idx_market_requests_buyer_id ON public.market_requests (buyer_id);
CREATE INDEX IF NOT EXISTS idx_referrals_referrer_id ON public.referrals (referrer_id);
CREATE INDEX IF NOT EXISTS idx_hire_requests_client_id ON public.hire_requests (client_id);
CREATE INDEX IF NOT EXISTS idx_hire_requests_provider_id ON public.hire_requests (service_provider_id);

-- 3. Enable Row Level Security (RLS)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hire_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

-- Public read / authenticated write policies (customize as needed for strict multi-tenant rules)
CREATE POLICY "Users readable by authenticated" ON public.users FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users insert own" ON public.users FOR INSERT TO authenticated WITH CHECK (auth.uid()::text = id);
CREATE POLICY "Users update own" ON public.users FOR UPDATE TO authenticated USING (auth.uid()::text = id);

CREATE POLICY "Services readable by all" ON public.services FOR SELECT USING (true);
CREATE POLICY "Services write by authenticated" ON public.services FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Market listings readable by all" ON public.market_listings FOR SELECT USING (true);
CREATE POLICY "Market listings write by authenticated" ON public.market_listings FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Market requests access by authenticated" ON public.market_requests FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Referrals access by authenticated" ON public.referrals FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Hire requests access by authenticated" ON public.hire_requests FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Platform settings read" ON public.platform_settings FOR SELECT USING (true);
CREATE POLICY "Platform settings write by authenticated" ON public.platform_settings FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 4. Enable Supabase Realtime Publications
ALTER PUBLICATION supabase_realtime ADD TABLE public.users;
ALTER PUBLICATION supabase_realtime ADD TABLE public.services;
ALTER PUBLICATION supabase_realtime ADD TABLE public.market_listings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.market_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.referrals;
ALTER PUBLICATION supabase_realtime ADD TABLE public.hire_requests;

-- 5. Storage Buckets for Profile Pictures & Verification Documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('profile-pictures', 'profile-pictures', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('documents', 'documents', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Profile pictures public read" ON storage.objects FOR SELECT USING (bucket_id = 'profile-pictures');
CREATE POLICY "Profile pictures authenticated upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'profile-pictures');
CREATE POLICY "Profile pictures authenticated update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'profile-pictures');

CREATE POLICY "Documents authenticated access" ON storage.objects FOR ALL TO authenticated USING (bucket_id = 'documents') WITH CHECK (bucket_id = 'documents');
