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

-- 2. İŞLETMELER (ORGANIZATIONS)
CREATE TABLE IF NOT EXISTS public.organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    booking_link UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    phone TEXT,
    email TEXT,
    address TEXT,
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
    weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6), -- 0=Pazar, 1=Pazartesi ... 6=Cumartesi
    opens_at TIME NOT NULL DEFAULT '09:00',
    closes_at TIME NOT NULL DEFAULT '18:00',
    is_closed BOOLEAN DEFAULT false,
    UNIQUE(organization_id, weekday)
);

-- 5. MOLA VE İSTİSNA SAATLERİ (BREAK & EXCEPTION TIMES)
CREATE TABLE IF NOT EXISTS public.break_times (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    date DATE, -- Belirli bir gün için veya NULL (haftalık tekrarlayan mola)
    weekday INTEGER CHECK (weekday BETWEEN 0 AND 6),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    reason TEXT DEFAULT 'Mola',
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 6. MÜŞTERİLER (CUSTOMERS) - Tekrarları Önleyen Yapı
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

-- Varsayılan Ayarlar
INSERT INTO public.system_settings (key, value, description)
VALUES 
    ('pricing', '{"trial": 0, "basic": 7500, "premium": 15000, "currency": "TRY"}'::jsonb, 'Paket Fiyatlandırma Ayarları'),
    ('whatsapp', '{"enabled": false, "provider": "whatsapp_cloud_api", "phone_number_id": "", "status": "unconfigured"}'::jsonb, 'WhatsApp İş Ortağı Ayarları')
ON CONFLICT (key) DO NOTHING;

-- 11. WHATSAPP MESAJ KUYRUĞU VE LOGLARI (WHATSAPP LOGS)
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

-- 12. WEB PUSH ABONELİKLERİ
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- İndeksler
CREATE INDEX IF NOT EXISTS idx_org_booking_link ON public.organizations(booking_link);
CREATE INDEX IF NOT EXISTS idx_services_org ON public.services(organization_id);
CREATE INDEX IF NOT EXISTS idx_business_hours_org ON public.business_hours(organization_id);
CREATE INDEX IF NOT EXISTS idx_appointments_org ON public.appointments(organization_id);
CREATE INDEX IF NOT EXISTS idx_appointments_starts ON public.appointments(starts_at);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON public.appointments(status);
CREATE INDEX IF NOT EXISTS idx_customers_org ON public.customers(organization_id);
CREATE INDEX IF NOT EXISTS idx_reviews_org ON public.reviews(organization_id);
CREATE INDEX IF NOT EXISTS idx_whatsapp_status ON public.whatsapp_logs(status, scheduled_for);


-- ====================================================================
-- RLS (ROW LEVEL SECURITY) POLİTİKALARI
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
ALTER TABLE public.whatsapp_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

-- Güvenlik Fonksiyonu: Yönetici Kontrolü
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

-- Organizations RLS
DROP POLICY IF EXISTS "Owner can view own organization" ON public.organizations;
CREATE POLICY "Owner can view own organization" ON public.organizations
    FOR SELECT USING (owner_id = auth.uid() OR is_manager());

DROP POLICY IF EXISTS "Owner can insert own organization" ON public.organizations;
CREATE POLICY "Owner can insert own organization" ON public.organizations
    FOR INSERT WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Owner can update own organization" ON public.organizations;
CREATE POLICY "Owner can update own organization" ON public.organizations
    FOR UPDATE USING (owner_id = auth.uid() OR is_manager());

-- Services RLS
DROP POLICY IF EXISTS "Services viewable by owner, manager or public" ON public.services;
CREATE POLICY "Services viewable by owner, manager or public" ON public.services
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM public.organizations WHERE id = services.organization_id AND (owner_id = auth.uid() OR is_manager()))
        OR is_active = true
    );

DROP POLICY IF EXISTS "Services editable by owner" ON public.services;
CREATE POLICY "Services editable by owner" ON public.services
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.organizations WHERE id = services.organization_id AND owner_id = auth.uid())
    );

-- Business Hours RLS
DROP POLICY IF EXISTS "Business hours viewable by all" ON public.business_hours;
CREATE POLICY "Business hours viewable by all" ON public.business_hours
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Business hours editable by owner" ON public.business_hours;
CREATE POLICY "Business hours editable by owner" ON public.business_hours
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.organizations WHERE id = business_hours.organization_id AND owner_id = auth.uid())
    );

-- Break Times RLS
DROP POLICY IF EXISTS "Break times viewable by all" ON public.break_times;
CREATE POLICY "Break times viewable by all" ON public.break_times
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Break times editable by owner" ON public.break_times;
CREATE POLICY "Break times editable by owner" ON public.break_times
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.organizations WHERE id = break_times.organization_id AND owner_id = auth.uid())
    );

-- Customers RLS
DROP POLICY IF EXISTS "Customers accessible only by organization owner or manager" ON public.customers;
CREATE POLICY "Customers accessible only by organization owner or manager" ON public.customers
    FOR ALL USING (
        EXISTS (SELECT 1 FROM public.organizations WHERE id = customers.organization_id AND (owner_id = auth.uid() OR is_manager()))
    );

-- Appointments RLS
DROP POLICY IF EXISTS "Appointments viewable by owner or manager" ON public.appointments;
CREATE POLICY "Appointments viewable by owner or manager" ON public.appointments
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM public.organizations WHERE id = appointments.organization_id AND (owner_id = auth.uid() OR is_manager()))
    );

DROP POLICY IF EXISTS "Appointments editable by owner" ON public.appointments;
CREATE POLICY "Appointments editable by owner" ON public.appointments
    FOR UPDATE USING (
        EXISTS (SELECT 1 FROM public.organizations WHERE id = appointments.organization_id AND owner_id = auth.uid())
    );

-- Reviews RLS
DROP POLICY IF EXISTS "Reviews viewable by everyone" ON public.reviews;
CREATE POLICY "Reviews viewable by everyone" ON public.reviews
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Reviews replyable by owner" ON public.reviews;
CREATE POLICY "Reviews replyable by owner" ON public.reviews
    FOR UPDATE USING (
        EXISTS (SELECT 1 FROM public.organizations WHERE id = reviews.organization_id AND owner_id = auth.uid())
    );

-- License Keys RLS (Yalnızca Yönetici)
DROP POLICY IF EXISTS "License keys accessible only by manager" ON public.license_keys;
CREATE POLICY "License keys accessible only by manager" ON public.license_keys
    FOR ALL USING (is_manager());

-- System Settings RLS
DROP POLICY IF EXISTS "System settings viewable by authenticated or manager" ON public.system_settings;
CREATE POLICY "System settings viewable by authenticated or manager" ON public.system_settings
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "System settings editable only by manager" ON public.system_settings;
CREATE POLICY "System settings editable only by manager" ON public.system_settings
    FOR ALL USING (is_manager());

-- WhatsApp Logs RLS
DROP POLICY IF EXISTS "WhatsApp logs viewable by organization owner or manager" ON public.whatsapp_logs;
CREATE POLICY "WhatsApp logs viewable by organization owner or manager" ON public.whatsapp_logs
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM public.organizations WHERE id = whatsapp_logs.organization_id AND (owner_id = auth.uid() OR is_manager()))
    );


-- ====================================================================
-- GÜVENLİ RPC VE İŞ MANTIĞI FONKSİYONLARI
-- ====================================================================

-- 1. Yönetici Metrikleri
CREATE OR REPLACE FUNCTION public.manager_business_metrics()
RETURNS TABLE (
    business_id UUID,
    business_name TEXT,
    owner_email TEXT,
    plan TEXT,
    license_status TEXT,
    trial_expires_at TIMESTAMPTZ,
    total BIGINT,
    completed BIGINT,
    cancelled BIGINT,
    pending BIGINT,
    customer_count BIGINT,
    avg_rating NUMERIC,
    review_count BIGINT,
    last_activity TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    IF NOT public.is_manager() THEN
        RAISE EXCEPTION 'Yetkisiz erişim';
    END IF;

    RETURN QUERY
    SELECT 
        o.id AS business_id,
        o.name AS business_name,
        COALESCE(u.email, 'Belirtilmedi') AS owner_email,
        o.plan,
        o.license_status,
        o.trial_expires_at,
        COUNT(a.id) AS total,
        COUNT(CASE WHEN a.status IN ('Tamamlandı', 'Geldi') THEN 1 END) AS completed,
        COUNT(CASE WHEN a.status = 'İptal' THEN 1 END) AS cancelled,
        COUNT(CASE WHEN a.status = 'Bekliyor' THEN 1 END) AS pending,
        (SELECT COUNT(*) FROM public.customers c WHERE c.organization_id = o.id) AS customer_count,
        ROUND(COALESCE((SELECT AVG(r.rating) FROM public.reviews r WHERE r.organization_id = o.id), 0.0), 1) AS avg_rating,
        (SELECT COUNT(*) FROM public.reviews r WHERE r.organization_id = o.id) AS review_count,
        COALESCE(MAX(a.created_at), o.created_at) AS last_activity
    FROM public.organizations o
    LEFT JOIN auth.users u ON u.id = o.owner_id
    LEFT JOIN public.appointments a ON a.organization_id = o.id
    GROUP BY o.id, o.name, u.email, o.plan, o.license_status, o.trial_expires_at, o.created_at
    ORDER BY o.created_at DESC;
END;
$$;

-- 2. Yönetici Lisans Listesi
CREATE OR REPLACE FUNCTION public.manager_keys()
RETURNS TABLE (
    id UUID,
    customer TEXT,
    plan TEXT,
    status TEXT,
    key_prefix TEXT,
    created_at TIMESTAMPTZ,
    activated_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    business_name TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    IF NOT public.is_manager() THEN
        RAISE EXCEPTION 'Yetkisiz erişim';
    END IF;

    RETURN QUERY
    SELECT 
        k.id,
        k.customer,
        k.plan,
        k.status,
        k.key_prefix,
        k.created_at,
        k.activated_at,
        k.expires_at,
        o.name AS business_name
    FROM public.license_keys k
    LEFT JOIN public.organizations o ON o.id = k.activated_by_org_id
    ORDER BY k.created_at DESC;
END;
$$;

-- 3. Yönetici Lisans Oluşturma
CREATE OR REPLACE FUNCTION public.manager_create_key(customer TEXT, plan TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_key TEXT;
    v_prefix TEXT;
    v_random TEXT;
BEGIN
    IF NOT public.is_manager() THEN
        RAISE EXCEPTION 'Yetkisiz erişim';
    END IF;

    IF plan NOT IN ('trial', 'basic', 'premium') THEN
        RAISE EXCEPTION 'Geçersiz paket türü';
    END IF;

    -- Format: SP-TR-XXXX-YYYY veya SP-BS-XXXX-YYYY veya SP-PR-XXXX-YYYY
    v_prefix := 'SP-' || (CASE plan WHEN 'trial' THEN 'TR' WHEN 'basic' THEN 'BS' ELSE 'PR' END);
    v_random := upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 4)) || '-' ||
                upper(substring(replace(gen_random_uuid()::text, '-', '') from 5 for 4));
    v_key := v_prefix || '-' || v_random;

    INSERT INTO public.license_keys (customer, plan, key_code, key_prefix, status)
    VALUES (customer, plan, v_key, v_prefix || '-' || substring(v_random from 1 for 4), 'unused');

    RETURN v_key;
END;
$$;

-- 4. Lisans Etkinleştirme (İşletme Tarafından)
CREATE OR REPLACE FUNCTION public.activate_license_key(key_input TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_org RECORD;
    v_key RECORD;
    v_new_expires TIMESTAMPTZ;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Giriş yapmalısınız';
    END IF;

    SELECT * INTO v_org FROM public.organizations WHERE owner_id = auth.uid() LIMIT 1;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'İşletme bulunamadı';
    END IF;

    SELECT * INTO v_key FROM public.license_keys WHERE key_code = trim(key_input);
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Geçersiz lisans anahtarı';
    END IF;

    IF v_key.status = 'cancelled' THEN
        RAISE EXCEPTION 'Bu lisans anahtarı iptal edilmiştir';
    END IF;

    IF v_key.status = 'active' AND v_key.activated_by_org_id != v_org.id THEN
        RAISE EXCEPTION 'Bu lisans anahtarı başka bir işletme tarafından kullanılmıştır';
    END IF;

    IF v_key.plan = 'trial' THEN
        -- Deneme paketi daha önce bu işletme tarafından kullanılmış mı?
        IF v_org.plan = 'trial' AND v_org.trial_started_at < now() - INTERVAL '15 days' THEN
            RAISE EXCEPTION 'Bu işletme için 15 günlük deneme süresi daha önce tamamlanmıştır. Lütfen Temel veya Gelişmiş pakete geçin.';
        END IF;
        v_new_expires := now() + INTERVAL '15 days';
    ELSE
        v_new_expires := NULL; -- Süresiz
    END IF;

    -- Lisans anahtarını güncelle
    UPDATE public.license_keys
    SET status = 'active',
        activated_by_org_id = v_org.id,
        activated_at = now(),
        expires_at = v_new_expires
    WHERE id = v_key.id;

    -- İşletmeyi güncelle
    UPDATE public.organizations
    SET plan = v_key.plan,
        license_status = 'active',
        trial_started_at = CASE WHEN v_key.plan = 'trial' THEN now() ELSE trial_started_at END,
        trial_expires_at = v_new_expires,
        updated_at = now()
    WHERE id = v_org.id;

    RETURN jsonb_build_object(
        'success', true,
        'plan', v_key.plan,
        'expires_at', v_new_expires,
        'message', 'Lisansınız başarıyla etkinleştirildi.'
    );
END;
$$;

-- 5. Müşteriye Açık Hizmetler (booking_link ile)
CREATE OR REPLACE FUNCTION public.public_services(link UUID)
RETURNS TABLE (
    id UUID,
    firm TEXT,
    phone TEXT,
    address TEXT,
    name TEXT,
    duration_minutes INTEGER,
    price NUMERIC,
    description TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        s.id,
        o.name AS firm,
        o.phone,
        o.address,
        s.name,
        s.duration_minutes,
        s.price,
        s.description
    FROM public.organizations o
    JOIN public.services s ON s.organization_id = o.id
    WHERE o.booking_link = link AND s.is_active = true
    ORDER BY s.name;
END;
$$;

-- 6. Müsait Saatleri Dinamik Hesaplama (Çakışma Önleyici)
CREATE OR REPLACE FUNCTION public.available_service_times(link UUID, service_id UUID, day DATE)
RETURNS TABLE (
    starts_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_org_id UUID;
    v_duration INTEGER;
    v_dow INTEGER;
    v_opens TIME;
    v_closes TIME;
    v_is_closed BOOLEAN;
    v_slot_time TIME;
    v_slot_start TIMESTAMPTZ;
    v_slot_end TIMESTAMPTZ;
    v_now TIMESTAMPTZ := now();
BEGIN
    -- İşletmeyi bul
    SELECT id INTO v_org_id FROM public.organizations WHERE booking_link = link;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    -- Hizmet süresini bul
    SELECT duration_minutes INTO v_duration FROM public.services WHERE id = service_id AND organization_id = v_org_id AND is_active = true;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    -- Haftanın günü (0=Pazar, 1=Pazartesi ... 6=Cumartesi)
    v_dow := EXTRACT(DOW FROM day)::INTEGER;

    -- Çalışma saatlerini kontrol et
    SELECT opens_at, closes_at, is_closed 
    INTO v_opens, v_closes, v_is_closed
    FROM public.business_hours 
    WHERE organization_id = v_org_id AND weekday = v_dow;

    IF v_is_closed OR v_opens IS NULL OR v_closes IS NULL OR v_opens >= v_closes THEN
        RETURN;
    END IF;

    -- Açılıştan kapanışa kadar 30 dakikalık periyotlarla tara
    v_slot_time := v_opens;
    WHILE v_slot_time + (v_duration || ' minutes')::INTERVAL <= v_closes LOOP
        -- Türkiye saat dilimi (UTC+3) ile timestamp oluştur
        v_slot_start := (day::TEXT || ' ' || v_slot_time::TEXT || '+03:00')::TIMESTAMPTZ;
        v_slot_end := v_slot_start + (v_duration || ' minutes')::INTERVAL;

        -- Geçmiş zaman kontrolü
        IF v_slot_start > v_now THEN
            -- Mola kontrolü
            IF NOT EXISTS (
                SELECT 1 FROM public.break_times b
                WHERE b.organization_id = v_org_id
                  AND (b.date = day OR (b.date IS NULL AND b.weekday = v_dow))
                  AND (v_slot_time < b.end_time AND b.start_time < (v_slot_time + (v_duration || ' minutes')::INTERVAL)::TIME)
            ) THEN
                -- Randevu çakışma kontrolü (Kısmi örtüşme ve tam çakışma)
                IF NOT EXISTS (
                    SELECT 1 FROM public.appointments a
                    WHERE a.organization_id = v_org_id
                      AND a.status != 'İptal'
                      AND a.starts_at < v_slot_end
                      AND v_slot_start < a.ends_at
                ) THEN
                    starts_at := v_slot_start;
                    RETURN NEXT;
                END IF;
            END IF;
        END IF;

        v_slot_time := (v_slot_time + INTERVAL '30 minutes')::TIME;
    END LOOP;
END;
$$;

-- 7. Randevu Talebi Oluşturma (Atomik, Çift Rezervasyon Korumalı)
CREATE OR REPLACE FUNCTION public.request_service_booking(
    link UUID,
    service_id UUID,
    requested_at TIMESTAMPTZ,
    customer TEXT,
    phone TEXT,
    notes TEXT DEFAULT '',
    consent BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_org RECORD;
    v_svc RECORD;
    v_ends_at TIMESTAMPTZ;
    v_cust_id UUID;
    v_appt_id UUID;
    v_code TEXT;
BEGIN
    -- 1. İşletme ve lisans kontrolü
    SELECT * INTO v_org FROM public.organizations WHERE booking_link = link;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'İşletme bulunamadı.';
    END IF;

    -- Lisans geçerlilik kontrolü
    IF v_org.license_status = 'expired' OR (v_org.plan = 'trial' AND v_org.trial_expires_at < now()) THEN
        RAISE EXCEPTION 'Bu işletmenin randevu alma lisansı şu anda aktif değil.';
    END IF;

    -- 2. Hizmet kontrolü
    SELECT * INTO v_svc FROM public.services WHERE id = service_id AND organization_id = v_org.id AND is_active = true;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Geçersiz hizmet seçimi.';
    END IF;

    v_ends_at := requested_at + (v_svc.duration_minutes || ' minutes')::INTERVAL;

    -- 3. Çift Rezervasyon Önleme (Concurrency & Overlap Lock)
    -- İşletme bazında advisory lock alarak eşzamanlı talepleri sıraya sokuyoruz
    PERFORM pg_advisory_xact_lock(hashtext(v_org.id::TEXT));

    IF EXISTS (
        SELECT 1 FROM public.appointments a
        WHERE a.organization_id = v_org.id
          AND a.status != 'İptal'
          AND a.starts_at < v_ends_at
          AND requested_at < a.ends_at
    ) THEN
        RAISE EXCEPTION 'Seçtiğiniz saat az önce başka bir müşteri tarafından rezerve edildi. Lütfen başka bir saat seçin.';
    END IF;

    -- 4. Müşteriyi Ekle veya Mevcut Kaydı Güncelle (Tekilleştirme)
    INSERT INTO public.customers (organization_id, name, phone, consent_given)
    VALUES (v_org.id, trim(customer), trim(phone), consent)
    ON CONFLICT (organization_id, phone) 
    DO UPDATE SET name = EXCLUDED.name, consent_given = EXCLUDED.consent_given, updated_at = now()
    RETURNING id INTO v_cust_id;

    -- 5. Randevu Kaydını Oluştur
    v_code := 'SP-' || upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6));
    
    INSERT INTO public.appointments (
        organization_id,
        service_id,
        customer_id,
        service_name,
        customer_name,
        customer_phone,
        starts_at,
        ends_at,
        status,
        notes,
        booking_code,
        consent_given
    ) VALUES (
        v_org.id,
        v_svc.id,
        v_cust_id,
        v_svc.name,
        trim(customer),
        trim(phone),
        requested_at,
        v_ends_at,
        'Bekliyor',
        notes,
        v_code,
        consent
    ) RETURNING id INTO v_appt_id;

    -- 6. WhatsApp Hatırlatma Kuyruğuna Ekle (Randevudan 24 saat önce)
    IF v_org.auto_whatsapp_reminder AND consent THEN
        INSERT INTO public.whatsapp_logs (
            organization_id,
            appointment_id,
            recipient_phone,
            recipient_name,
            message_type,
            scheduled_for,
            status,
            payload
        ) VALUES (
            v_org.id,
            v_appt_id,
            trim(phone),
            trim(customer),
            'reminder',
            requested_at - INTERVAL '24 hours',
            'pending',
            jsonb_build_object(
                'business_name', v_org.name,
                'service_name', v_svc.name,
                'starts_at', requested_at,
                'booking_code', v_code
            )
        );
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'appointment_id', v_appt_id,
        'booking_code', v_code,
        'message', 'Randevu talebiniz alındı. Onay bekliyor.'
    );
END;
$$;

-- 8. Randevu Durumu Sorgulama (Müşteri İçin)
CREATE OR REPLACE FUNCTION public.check_booking_status(booking_code TEXT)
RETURNS TABLE (
    firm_name TEXT,
    service_name TEXT,
    customer_name TEXT,
    starts_at TIMESTAMPTZ,
    status TEXT,
    decision_note TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        o.name AS firm_name,
        a.service_name,
        a.customer_name,
        a.starts_at,
        a.status,
        a.decision_note
    FROM public.appointments a
    JOIN public.organizations o ON o.id = a.organization_id
    WHERE a.booking_code = upper(trim(booking_code))
    LIMIT 1;
END;
$$;

-- 9. Değerlendirme Gönderme (Hız Sınırlamalı)
CREATE OR REPLACE FUNCTION public.submit_review(
    link UUID,
    reviewer TEXT,
    rating INTEGER,
    comment TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_org_id UUID;
    v_recent_count INTEGER;
BEGIN
    IF rating < 1 OR rating > 5 THEN
        RAISE EXCEPTION 'Puan 1 ile 5 arasında olmalıdır.';
    END IF;

    IF length(trim(reviewer)) < 2 THEN
        RAISE EXCEPTION 'Lütfen geçerli bir isim girin.';
    END IF;

    SELECT id INTO v_org_id FROM public.organizations WHERE booking_link = link;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'İşletme bulunamadı.';
    END IF;

    -- Hız sınırlaması: Son 1 saatte aynı işletmeye çok sayıda yorum atılmasını engelle
    SELECT COUNT(*) INTO v_recent_count 
    FROM public.reviews 
    WHERE organization_id = v_org_id 
      AND reviewer = trim(reviewer) 
      AND created_at > now() - INTERVAL '1 hour';

    IF v_recent_count >= 2 THEN
        RAISE EXCEPTION 'Kısa süre içinde birden fazla değerlendirme gönderemezsiniz. Lütfen daha sonra deneyin.';
    END IF;

    INSERT INTO public.reviews (organization_id, reviewer, rating, comment)
    VALUES (v_org_id, trim(reviewer), rating, trim(comment));

    RETURN jsonb_build_object('success', true, 'message', 'Değerlendirmeniz başarıyla kaydedildi.');
END;
$$;

-- 10. Değerlendirmeye Yanıt Verme (İşletme Tarafı)
CREATE OR REPLACE FUNCTION public.reply_to_review(
    review_id UUID,
    reply_text TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_rev RECORD;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Yetkisiz işlem.';
    END IF;

    SELECT r.* INTO v_rev 
    FROM public.reviews r
    JOIN public.organizations o ON o.id = r.organization_id
    WHERE r.id = review_id AND (o.owner_id = auth.uid() OR public.is_manager());

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Değerlendirme bulunamadı veya bu işlem için yetkiniz yok.';
    END IF;

    UPDATE public.reviews
    SET reply = trim(reply_text),
        replied_at = now()
    WHERE id = review_id;

    RETURN jsonb_build_object('success', true, 'message', 'Yanıtınız kaydedildi.');
END;
$$;
