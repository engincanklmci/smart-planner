-- ====================================================================
-- SMART PLANNER - MULTI-TENANT SAAS DATABASE SCHEMA & FUNCTIONS
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. YÖNETİCİLER (SYSTEM MANAGERS)
CREATE TABLE IF NOT EXISTS public.system_managers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Sistem Sahibinin Yönetici Hesabı
INSERT INTO public.system_managers (email)
VALUES ('kelemciengincan@gmail.com')
ON CONFLICT (email) DO NOTHING;

-- 2. İŞLETMELER (ORGANIZATIONS)
CREATE TABLE IF NOT EXISTS public.organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    booking_link UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    phone TEXT,
    email TEXT,
    address TEXT,
    city TEXT DEFAULT 'İstanbul',
    district TEXT DEFAULT 'Kadıköy',
    category TEXT DEFAULT 'Güzellik & Saç Tasarım',
    description TEXT,
    logo_url TEXT,
    cover_url TEXT,
    instagram TEXT,
    website TEXT,
    features TEXT[] DEFAULT ARRAY['Randevulu Çalışma', 'Kredi Kartı'],
    gallery TEXT[] DEFAULT ARRAY[]::TEXT[],
    timezone TEXT NOT NULL DEFAULT 'Europe/Istanbul',
    plan TEXT NOT NULL DEFAULT 'trial' CHECK (plan IN ('trial', 'basic', 'premium')),
    license_status TEXT NOT NULL DEFAULT 'active' CHECK (license_status IN ('active', 'expired', 'cancelled')),
    trial_started_at TIMESTAMPTZ DEFAULT now(),
    trial_expires_at TIMESTAMPTZ DEFAULT (now() + INTERVAL '15 days'),
    auto_whatsapp_reminder BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 3. HİZMETLER (SERVICES)
CREATE TABLE IF NOT EXISTS public.services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes >= 5 AND duration_minutes <= 480),
    price NUMERIC(10,2) DEFAULT 0.00,
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 4. ÇALIŞMA SAATLERİ (BUSINESS HOURS)
CREATE TABLE IF NOT EXISTS public.business_hours (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
    opens_at TIME NOT NULL DEFAULT '09:00',
    closes_at TIME NOT NULL DEFAULT '18:00',
    is_closed BOOLEAN DEFAULT false,
    UNIQUE(organization_id, weekday)
);

-- 5. MOLA VE İSTİSNA SAATLERİ (BREAK & EXCEPTION TIMES)
CREATE TABLE IF NOT EXISTS public.break_times (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    date DATE,
    weekday INTEGER CHECK (weekday BETWEEN 0 AND 6),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    reason TEXT DEFAULT 'Mola',
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 6. MÜŞTERİLER (CUSTOMERS)
CREATE TABLE IF NOT EXISTS public.customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    consent_given BOOLEAN DEFAULT true,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(organization_id, phone)
);

-- 7. RANDEVULAR (APPOINTMENTS)
CREATE TABLE IF NOT EXISTS public.appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
    customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    service_name TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL DEFAULT 'Bekliyor' CHECK (status IN ('Bekliyor', 'Onaylandı', 'Geldi', 'Gelmedi', 'İptal', 'Tamamlandı')),
    notes TEXT,
    decision_note TEXT,
    booking_code TEXT NOT NULL DEFAULT ('SP-' || upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))),
    consent_given BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 8. DEĞERLENDİRMELER (REVIEWS)
CREATE TABLE IF NOT EXISTS public.reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    reviewer TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    reply TEXT,
    replied_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 9. LİSANSLAR (LICENSE KEYS)
CREATE TABLE IF NOT EXISTS public.license_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer TEXT NOT NULL,
    plan TEXT NOT NULL CHECK (plan IN ('trial', 'basic', 'premium')),
    key_code TEXT NOT NULL UNIQUE,
    key_prefix TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'unused' CHECK (status IN ('unused', 'active', 'expired', 'cancelled')),
    activated_by_org_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    activated_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 10. SİSTEM AYARLARI (SYSTEM SETTINGS)
CREATE TABLE IF NOT EXISTS public.system_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    description TEXT,
    updated_at TIMESTAMPTZ DEFAULT now()
);

INSERT INTO public.system_settings (key, value, description)
VALUES 
    ('pricing', '{"trial": 0, "basic": 7500, "premium": 15000, "currency": "TRY"}'::jsonb, 'Paket Fiyatlandırma Ayarları'),
    ('whatsapp', '{"enabled": false, "provider": "whatsapp_cloud_api", "phone_number_id": "", "status": "unconfigured"}'::jsonb, 'WhatsApp İş Ortağı Ayarları')
ON CONFLICT (key) DO NOTHING;

-- 11. YÖNETİCİYE ANLIK BİLDİRİMLER (ADMIN NOTIFICATIONS FEED)
CREATE TABLE IF NOT EXISTS public.admin_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type TEXT NOT NULL CHECK (type IN ('signup', 'login', 'booking', 'review', 'system')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    meta JSONB,
    is_read BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 12. WHATSAPP MESAJ KUYRUĞU VE LOGLARI
CREATE TABLE IF NOT EXISTS public.whatsapp_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
    appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
    recipient_phone TEXT NOT NULL,
    recipient_name TEXT NOT NULL,
    message_type TEXT NOT NULL CHECK (message_type IN ('reminder', 'new_request', 'approved', 'rejected', 'custom')),
    scheduled_for TIMESTAMPTZ NOT NULL DEFAULT now(),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'cancelled', 'unconfigured')),
    template_name TEXT,
    payload JSONB,
    response_log TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    sent_at TIMESTAMPTZ
);

-- ====================================================================
-- RLS POLİTİKALARI
-- ====================================================================
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.break_times ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.license_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_logs ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_manager()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN false;
    END IF;
    RETURN EXISTS (
        SELECT 1 FROM public.system_managers 
        WHERE user_id = auth.uid() 
           OR email = (SELECT email FROM auth.users WHERE id = auth.uid())
    );
END;
$$;

DROP POLICY IF EXISTS "Owner can view own organization" ON public.organizations;
CREATE POLICY "Owner can view own organization" ON public.organizations
    FOR SELECT USING (owner_id = auth.uid() OR is_manager() OR license_status = 'active');

DROP POLICY IF EXISTS "Owner can insert own organization" ON public.organizations;
CREATE POLICY "Owner can insert own organization" ON public.organizations
    FOR INSERT WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Owner can update own organization" ON public.organizations;
CREATE POLICY "Owner can update own organization" ON public.organizations
    FOR UPDATE USING (owner_id = auth.uid() OR is_manager());

DROP POLICY IF EXISTS "Admin notifications accessible only by manager" ON public.admin_notifications;
CREATE POLICY "Admin notifications accessible only by manager" ON public.admin_notifications
    FOR ALL USING (is_manager());

-- ====================================================================
-- RPC FONKSİYONLARI
-- ====================================================================

-- KEŞFET REHBERİ (PUBLIC DIRECTORY)
-- NOT: IN parametreleri ile RETURNS TABLE kolonları aynı adı taşıyamaz.
-- Bu yüzden girişler p_ önekiyle adlandırılmıştır.
DROP FUNCTION IF EXISTS public.public_directory(TEXT, TEXT, TEXT);
CREATE OR REPLACE FUNCTION public.public_directory(
    p_query TEXT DEFAULT '',
    p_category TEXT DEFAULT 'Tümü',
    p_city TEXT DEFAULT 'Tümü'
)
RETURNS TABLE (
    id UUID,
    name TEXT,
    booking_link UUID,
    category TEXT,
    description TEXT,
    logo_url TEXT,
    cover_url TEXT,
    address TEXT,
    city TEXT,
    district TEXT,
    phone TEXT,
    features TEXT[],
    gallery TEXT[],
    avg_rating NUMERIC,
    review_count BIGINT,
    services_count BIGINT,
    min_price NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        o.id,
        o.name,
        o.booking_link,
        o.category,
        COALESCE(o.description, ''),
        COALESCE(o.logo_url, ''),
        COALESCE(o.cover_url, ''),
        COALESCE(o.address, ''),
        COALESCE(o.city, 'İstanbul'),
        COALESCE(o.district, ''),
        COALESCE(o.phone, ''),
        COALESCE(o.features, ARRAY[]::TEXT[]),
        COALESCE(o.gallery, ARRAY[]::TEXT[]),
        ROUND(COALESCE((SELECT AVG(r.rating) FROM public.reviews r WHERE r.organization_id = o.id), 5.0), 1) AS avg_rating,
        (SELECT COUNT(*) FROM public.reviews r WHERE r.organization_id = o.id) AS review_count,
        (SELECT COUNT(*) FROM public.services s WHERE s.organization_id = o.id AND s.is_active = true) AS services_count,
        COALESCE((SELECT MIN(s.price) FROM public.services s WHERE s.organization_id = o.id AND s.is_active = true), 0) AS min_price
    FROM public.organizations o
    WHERE o.license_status = 'active'
      AND (p_category = 'Tümü' OR o.category = p_category)
      AND (p_city = 'Tümü' OR o.city = p_city)
      AND (p_query = '' OR (o.name ILIKE '%' || p_query || '%' OR o.description ILIKE '%' || p_query || '%' OR o.district ILIKE '%' || p_query || '%'))
    ORDER BY o.created_at DESC;
END;
$$;
