-- ====================================================================
-- SMART PLANNER - EKSİK RPC, RLS VE OTOMASYON TAMAMLAMASI
-- ====================================================================
-- Bu dosya, 20261113000000_smart_planner_core.sql şemasını tamamlar.
-- Supabase Dashboard -> SQL Editor alanında çalıştırın.
-- Idempotenttir: tekrar çalıştırıldığında mevcut veriyi silmez.
-- ====================================================================

-- --------------------------------------------------------------------
-- 0. YÖNETİCİ VE SAHİPLİK YARDIMCILARI
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_manager()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN false;
    END IF;
    RETURN EXISTS (
        SELECT 1
        FROM public.system_managers
        WHERE user_id = auth.uid()
           OR email = (SELECT u.email FROM auth.users u WHERE u.id = auth.uid())
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.is_org_owner(p_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.organizations o
        WHERE o.id = p_org_id
          AND o.owner_id = auth.uid()
    );
$$;

-- --------------------------------------------------------------------
-- 1. RLS POLİTİKALARI
-- --------------------------------------------------------------------
ALTER TABLE public.system_managers ENABLE ROW LEVEL SECURITY;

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

-- İşletme sahibi yalnızca kendi işletmesini görebilir.
DROP POLICY IF EXISTS "Owner can view own organization" ON public.organizations;
DROP POLICY IF EXISTS "Owner or manager can view organization" ON public.organizations;
CREATE POLICY "Owner or manager can view organization" ON public.organizations
    FOR SELECT TO authenticated
    USING (owner_id = auth.uid() OR public.is_manager());

DROP POLICY IF EXISTS "Owner can insert own organization" ON public.organizations;
CREATE POLICY "Owner can insert own organization" ON public.organizations
    FOR INSERT TO authenticated
    WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Owner can update own organization" ON public.organizations;
DROP POLICY IF EXISTS "Owner or manager can update organization" ON public.organizations;
CREATE POLICY "Owner or manager can update organization" ON public.organizations
    FOR UPDATE TO authenticated
    USING (owner_id = auth.uid() OR public.is_manager())
    WITH CHECK (owner_id = auth.uid() OR public.is_manager());

-- İşletmeye bağlı tablolar: yalnızca işletme sahibi.
DROP POLICY IF EXISTS "Org owner manages services" ON public.services;
CREATE POLICY "Org owner manages services" ON public.services
    FOR ALL TO authenticated
    USING (public.is_org_owner(organization_id))
    WITH CHECK (public.is_org_owner(organization_id));

DROP POLICY IF EXISTS "Org owner manages business hours" ON public.business_hours;
CREATE POLICY "Org owner manages business hours" ON public.business_hours
    FOR ALL TO authenticated
    USING (public.is_org_owner(organization_id))
    WITH CHECK (public.is_org_owner(organization_id));

DROP POLICY IF EXISTS "Org owner manages break times" ON public.break_times;
CREATE POLICY "Org owner manages break times" ON public.break_times
    FOR ALL TO authenticated
    USING (public.is_org_owner(organization_id))
    WITH CHECK (public.is_org_owner(organization_id));

DROP POLICY IF EXISTS "Org owner manages customers" ON public.customers;
CREATE POLICY "Org owner manages customers" ON public.customers
    FOR ALL TO authenticated
    USING (public.is_org_owner(organization_id))
    WITH CHECK (public.is_org_owner(organization_id));

DROP POLICY IF EXISTS "Org owner manages appointments" ON public.appointments;
CREATE POLICY "Org owner manages appointments" ON public.appointments
    FOR ALL TO authenticated
    USING (public.is_org_owner(organization_id))
    WITH CHECK (public.is_org_owner(organization_id));

DROP POLICY IF EXISTS "Org owner manages reviews" ON public.reviews;
CREATE POLICY "Org owner manages reviews" ON public.reviews
    FOR ALL TO authenticated
    USING (public.is_org_owner(organization_id))
    WITH CHECK (public.is_org_owner(organization_id));

DROP POLICY IF EXISTS "Org owner reads whatsapp queue" ON public.whatsapp_logs;
CREATE POLICY "Org owner reads whatsapp queue" ON public.whatsapp_logs
    FOR SELECT TO authenticated
    USING (public.is_org_owner(organization_id));

-- Platform yöneticisi tabloları.
DROP POLICY IF EXISTS "Manager manages license keys" ON public.license_keys;
CREATE POLICY "Manager manages license keys" ON public.license_keys
    FOR ALL TO authenticated
    USING (public.is_manager())
    WITH CHECK (public.is_manager());

DROP POLICY IF EXISTS "Manager manages system settings" ON public.system_settings;
CREATE POLICY "Manager manages system settings" ON public.system_settings
    FOR ALL TO authenticated
    USING (public.is_manager())
    WITH CHECK (public.is_manager());

DROP POLICY IF EXISTS "Admin notifications accessible only by manager" ON public.admin_notifications;
CREATE POLICY "Admin notifications accessible only by manager" ON public.admin_notifications
    FOR ALL TO authenticated
    USING (public.is_manager())
    WITH CHECK (public.is_manager());

-- system_managers tablosunda politika yok: yalnızca SECURITY DEFINER
-- fonksiyonları erişir, doğrudan istemci erişimi kapalıdır.

-- --------------------------------------------------------------------
-- 2. ESKİ RPC İMZALARINI TEMİZLE
-- --------------------------------------------------------------------
-- Canlıda farklı dönüş tipiyle kalmış eski tanımlar CREATE OR REPLACE'i
-- engellemesin diye ada göre kaldırılır. Yardımcı fonksiyonlara dokunulmaz.
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT p.oid::regprocedure AS signature
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname IN (
              'manager_notifications',
              'manager_mark_notifications_read',
              'manager_business_metrics',
              'manager_keys',
              'manager_create_key',
              'activate_license_key',
              'public_services',
              'available_service_times',
              'request_service_booking',
              'check_booking_status',
              'submit_review',
              'reply_to_review'
          )
    LOOP
        EXECUTE format('DROP FUNCTION %s', r.signature);
    END LOOP;
END;
$$;

-- --------------------------------------------------------------------
-- 3. YÖNETİM PANELİ RPC'LERİ
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.manager_notifications()
RETURNS SETOF public.admin_notifications
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF NOT public.is_manager() THEN
        RAISE EXCEPTION 'Yetkisiz erişim' USING ERRCODE = 'P0001';
    END IF;
    RETURN QUERY
        SELECT *
        FROM public.admin_notifications
        ORDER BY created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.manager_mark_notifications_read()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF NOT public.is_manager() THEN
        RAISE EXCEPTION 'Yetkisiz erişim' USING ERRCODE = 'P0001';
    END IF;
    UPDATE public.admin_notifications SET is_read = true WHERE is_read = false;
END;
$$;

CREATE OR REPLACE FUNCTION public.manager_business_metrics()
RETURNS TABLE (
    business_id UUID,
    business_name TEXT,
    owner_email TEXT,
    category TEXT,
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
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF NOT public.is_manager() THEN
        RAISE EXCEPTION 'Yetkisiz erişim' USING ERRCODE = 'P0001';
    END IF;

    RETURN QUERY
    SELECT
        o.id,
        o.name,
        COALESCE(u.email::text, 'Belirtilmedi'),
        COALESCE(o.category, ''),
        o.plan,
        o.license_status,
        o.trial_expires_at,
        (SELECT COUNT(*) FROM public.appointments a WHERE a.organization_id = o.id),
        (SELECT COUNT(*) FROM public.appointments a WHERE a.organization_id = o.id AND a.status IN ('Tamamlandı', 'Geldi')),
        (SELECT COUNT(*) FROM public.appointments a WHERE a.organization_id = o.id AND a.status = 'İptal'),
        (SELECT COUNT(*) FROM public.appointments a WHERE a.organization_id = o.id AND a.status = 'Bekliyor'),
        (SELECT COUNT(*) FROM public.customers c WHERE c.organization_id = o.id),
        COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM public.reviews r WHERE r.organization_id = o.id), 0),
        (SELECT COUNT(*) FROM public.reviews r WHERE r.organization_id = o.id),
        GREATEST(
            o.created_at,
            COALESCE((SELECT MAX(a.created_at) FROM public.appointments a WHERE a.organization_id = o.id), o.created_at)
        )
    FROM public.organizations o
    LEFT JOIN auth.users u ON u.id = o.owner_id
    ORDER BY o.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.manager_keys()
RETURNS TABLE (
    id UUID,
    customer TEXT,
    plan TEXT,
    key_code TEXT,
    key_prefix TEXT,
    status TEXT,
    activated_by_org_id UUID,
    activated_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ,
    business_name TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF NOT public.is_manager() THEN
        RAISE EXCEPTION 'Yetkisiz erişim' USING ERRCODE = 'P0001';
    END IF;

    RETURN QUERY
    SELECT
        k.id,
        k.customer,
        k.plan,
        k.key_code,
        k.key_prefix,
        k.status,
        k.activated_by_org_id,
        k.activated_at,
        k.expires_at,
        k.created_at,
        o.name
    FROM public.license_keys k
    LEFT JOIN public.organizations o ON o.id = k.activated_by_org_id
    ORDER BY k.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.manager_create_key(
    customer TEXT,
    plan TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_customer TEXT := COALESCE(NULLIF(btrim(customer), ''), 'İsimsiz Müşteri');
    v_plan TEXT := lower(btrim(plan));
    v_prefix TEXT;
    v_raw TEXT;
    v_key TEXT;
BEGIN
    IF NOT public.is_manager() THEN
        RAISE EXCEPTION 'Yetkisiz erişim' USING ERRCODE = 'P0001';
    END IF;

    IF v_plan NOT IN ('trial', 'basic', 'premium') THEN
        RAISE EXCEPTION 'Geçersiz paket: %', plan USING ERRCODE = 'P0001';
    END IF;

    v_prefix := 'SP-' || CASE v_plan
        WHEN 'trial' THEN 'TR'
        WHEN 'basic' THEN 'BS'
        ELSE 'PR'
    END;

    FOR i IN 1..10 LOOP
        v_raw := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
        v_key := v_prefix || '-' || substr(v_raw, 1, 4) || '-' || substr(v_raw, 5, 4);
        BEGIN
            INSERT INTO public.license_keys (customer, plan, key_code, key_prefix, status)
            VALUES (v_customer, v_plan, v_key, v_prefix || '-' || substr(v_raw, 1, 4), 'unused');
            RETURN v_key;
        EXCEPTION WHEN unique_violation THEN
            -- Çakışmada yeni anahtar dene.
        END;
    END LOOP;

    RAISE EXCEPTION 'Lisans anahtarı üretilemedi, lütfen tekrar deneyin.' USING ERRCODE = 'P0001';
END;
$$;

-- --------------------------------------------------------------------
-- 4. İŞLETME LİSANS RPC'LERİ
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.activate_license_key(key_input TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_org public.organizations%ROWTYPE;
    v_lic public.license_keys%ROWTYPE;
    v_expires TIMESTAMPTZ;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Giriş yapmalısınız' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_org
    FROM public.organizations
    WHERE owner_id = auth.uid()
    ORDER BY created_at
    LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'İşletme kaydınız bulunamadı.' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_lic
    FROM public.license_keys
    WHERE upper(key_code) = upper(btrim(key_input))
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Geçersiz lisans anahtarı.' USING ERRCODE = 'P0001';
    END IF;

    IF v_lic.status = 'cancelled' THEN
        RAISE EXCEPTION 'Bu lisans anahtarı iptal edilmiştir.' USING ERRCODE = 'P0001';
    END IF;

    IF v_lic.status = 'expired' THEN
        RAISE EXCEPTION 'Bu lisans anahtarının süresi dolmuştur.' USING ERRCODE = 'P0001';
    END IF;

    IF v_lic.status = 'active' AND v_lic.activated_by_org_id IS DISTINCT FROM v_org.id THEN
        RAISE EXCEPTION 'Bu lisans anahtarı başka bir işletme tarafından kullanılmış.' USING ERRCODE = 'P0001';
    END IF;

    IF v_lic.plan = 'trial' THEN
        v_expires := now() + INTERVAL '15 days';
    ELSE
        v_expires := NULL;
    END IF;

    UPDATE public.license_keys
    SET status = 'active',
        activated_by_org_id = v_org.id,
        activated_at = now(),
        expires_at = v_expires
    WHERE id = v_lic.id;

    UPDATE public.organizations
    SET plan = v_lic.plan,
        license_status = 'active',
        trial_expires_at = CASE WHEN v_lic.plan = 'trial' THEN v_expires ELSE trial_expires_at END,
        updated_at = now()
    WHERE id = v_org.id;

    RETURN jsonb_build_object(
        'success', true,
        'plan', v_lic.plan,
        'expires_at', v_expires,
        'message', 'Lisans başarıyla etkinleştirildi.'
    );
END;
$$;

-- --------------------------------------------------------------------
-- 5. MÜŞTERİYE AÇIK RANDEVU RPC'LERİ
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.public_services(link UUID)
RETURNS TABLE (
    id UUID,
    firm TEXT,
    phone TEXT,
    address TEXT,
    description_firm TEXT,
    logo_url TEXT,
    cover_url TEXT,
    gallery TEXT[],
    features TEXT[],
    name TEXT,
    duration_minutes INTEGER,
    price NUMERIC,
    description TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT
        s.id,
        o.name,
        COALESCE(o.phone, ''),
        COALESCE(o.address, ''),
        COALESCE(o.description, ''),
        COALESCE(o.logo_url, ''),
        COALESCE(o.cover_url, ''),
        COALESCE(o.gallery, ARRAY[]::TEXT[]),
        COALESCE(o.features, ARRAY[]::TEXT[]),
        s.name,
        s.duration_minutes,
        COALESCE(s.price, 0),
        COALESCE(s.description, '')
    FROM public.organizations o
    JOIN public.services s ON s.organization_id = o.id
    WHERE o.booking_link = link
      AND o.license_status = 'active'
      AND (o.plan <> 'trial' OR o.trial_expires_at > now())
      AND s.is_active = true
    ORDER BY s.name;
$$;

CREATE OR REPLACE FUNCTION public.available_service_times(
    link UUID,
    service_id UUID,
    day DATE
)
RETURNS TABLE (starts_at TIMESTAMPTZ)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_org public.organizations%ROWTYPE;
    v_svc public.services%ROWTYPE;
    v_bh public.business_hours%ROWTYPE;
    v_weekday INTEGER;
    v_open TIMESTAMPTZ;
    v_close TIMESTAMPTZ;
    v_slot TIMESTAMPTZ;
    v_end TIMESTAMPTZ;
    v_duration INTERVAL;
BEGIN
    SELECT * INTO v_org
    FROM public.organizations o
    WHERE o.booking_link = link
      AND o.license_status = 'active'
      AND (o.plan <> 'trial' OR o.trial_expires_at > now())
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN;
    END IF;

    SELECT * INTO v_svc
    FROM public.services s
    WHERE s.id = service_id
      AND s.organization_id = v_org.id
      AND s.is_active = true;

    IF NOT FOUND THEN
        RETURN;
    END IF;

    v_weekday := EXTRACT(DOW FROM day)::INTEGER;

    SELECT * INTO v_bh
    FROM public.business_hours b
    WHERE b.organization_id = v_org.id
      AND b.weekday = v_weekday;

    IF NOT FOUND OR v_bh.is_closed OR v_bh.opens_at >= v_bh.closes_at THEN
        RETURN;
    END IF;

    v_duration := make_interval(mins => v_svc.duration_minutes);
    v_open := ((day::timestamp + v_bh.opens_at) AT TIME ZONE v_org.timezone);
    v_close := ((day::timestamp + v_bh.closes_at) AT TIME ZONE v_org.timezone);
    v_slot := v_open;

    WHILE v_slot + v_duration <= v_close LOOP
        v_end := v_slot + v_duration;

        IF v_slot > now()
           AND NOT EXISTS (
               SELECT 1
               FROM public.break_times b
               WHERE b.organization_id = v_org.id
                 AND (b.date = day OR (b.date IS NULL AND b.weekday = v_weekday))
                 AND v_slot < ((day::timestamp + b.end_time) AT TIME ZONE v_org.timezone)
                 AND ((day::timestamp + b.start_time) AT TIME ZONE v_org.timezone) < v_end
           )
           AND NOT EXISTS (
               SELECT 1
               FROM public.appointments a
               WHERE a.organization_id = v_org.id
                 AND a.status <> 'İptal'
                 AND a.starts_at < v_end
                 AND v_slot < a.ends_at
           )
        THEN
            starts_at := v_slot;
            RETURN NEXT;
        END IF;

        v_slot := v_slot + INTERVAL '30 minutes';
    END LOOP;
END;
$$;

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
SET search_path = public, pg_temp
AS $$
DECLARE
    v_org public.organizations%ROWTYPE;
    v_svc public.services%ROWTYPE;
    v_bh public.business_hours%ROWTYPE;
    v_customer TEXT := btrim(COALESCE(customer, ''));
    v_phone TEXT := btrim(COALESCE(phone, ''));
    v_start TIMESTAMPTZ := requested_at;
    v_end TIMESTAMPTZ;
    v_local_date DATE;
    v_weekday INTEGER;
    v_open TIMESTAMPTZ;
    v_close TIMESTAMPTZ;
    v_customer_id UUID;
    v_appt_id UUID;
    v_code TEXT;
BEGIN
    IF v_customer = '' OR v_phone = '' THEN
        RAISE EXCEPTION 'Ad soyad ve telefon zorunludur.' USING ERRCODE = 'P0001';
    END IF;

    IF v_start IS NULL OR v_start < now() - INTERVAL '2 minutes' THEN
        RAISE EXCEPTION 'Geçmiş bir saat için randevu talep edilemez.' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_org
    FROM public.organizations o
    WHERE o.booking_link = link
      AND o.license_status = 'active'
      AND (o.plan <> 'trial' OR o.trial_expires_at > now())
    LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'İşletme bulunamadı veya randevu kabul etmiyor.' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_svc
    FROM public.services s
    WHERE s.id = service_id
      AND s.organization_id = v_org.id
      AND s.is_active = true;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Geçersiz hizmet.' USING ERRCODE = 'P0001';
    END IF;

    v_end := v_start + make_interval(mins => v_svc.duration_minutes);
    v_local_date := (v_start AT TIME ZONE v_org.timezone)::date;
    v_weekday := EXTRACT(DOW FROM v_local_date)::INTEGER;

    SELECT * INTO v_bh
    FROM public.business_hours b
    WHERE b.organization_id = v_org.id
      AND b.weekday = v_weekday;

    IF NOT FOUND OR v_bh.is_closed THEN
        RAISE EXCEPTION 'İşletme bu gün kapalı.' USING ERRCODE = 'P0001';
    END IF;

    v_open := ((v_local_date + v_bh.opens_at) AT TIME ZONE v_org.timezone);
    v_close := ((v_local_date + v_bh.closes_at) AT TIME ZONE v_org.timezone);

    IF v_start < v_open OR v_end > v_close THEN
        RAISE EXCEPTION 'Seçilen saat çalışma saatleri dışında.' USING ERRCODE = 'P0001';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.break_times b
        WHERE b.organization_id = v_org.id
          AND (b.date = v_local_date OR (b.date IS NULL AND b.weekday = v_weekday))
          AND v_start < ((v_local_date + b.end_time) AT TIME ZONE v_org.timezone)
          AND ((v_local_date + b.start_time) AT TIME ZONE v_org.timezone) < v_end
    ) THEN
        RAISE EXCEPTION 'Seçilen saat mola veya istisna saatine denk geliyor.' USING ERRCODE = 'P0001';
    END IF;

    -- Aynı işletmede eşzamanlı iki talebin aynı saati kapmasını engelle.
    PERFORM pg_advisory_xact_lock(hashtext(v_org.id::text)::bigint);

    IF EXISTS (
        SELECT 1
        FROM public.appointments a
        WHERE a.organization_id = v_org.id
          AND a.status <> 'İptal'
          AND a.starts_at < v_end
          AND v_start < a.ends_at
    ) THEN
        RAISE EXCEPTION 'Seçtiğiniz saat az önce rezerve edildi veya çakışıyor. Lütfen başka bir saat seçin.' USING ERRCODE = 'P0001';
    END IF;

    SELECT c.id INTO v_customer_id
    FROM public.customers c
    WHERE c.organization_id = v_org.id
      AND c.phone = v_phone
    FOR UPDATE;

    IF FOUND THEN
        UPDATE public.customers c
        SET name = v_customer,
            consent_given = c.consent_given OR COALESCE(consent, true),
            updated_at = now()
        WHERE c.id = v_customer_id;
    ELSE
        INSERT INTO public.customers (organization_id, name, phone, consent_given)
        VALUES (v_org.id, v_customer, v_phone, COALESCE(consent, true))
        RETURNING id INTO v_customer_id;
    END IF;

    INSERT INTO public.appointments (
        organization_id, service_id, customer_id, service_name, customer_name,
        customer_phone, starts_at, ends_at, status, notes, consent_given
    ) VALUES (
        v_org.id, v_svc.id, v_customer_id, v_svc.name, v_customer,
        v_phone, v_start, v_end, 'Bekliyor', COALESCE(notes, ''), COALESCE(consent, true)
    )
    RETURNING id, booking_code INTO v_appt_id, v_code;

    IF v_org.auto_whatsapp_reminder THEN
        INSERT INTO public.whatsapp_logs (
            organization_id, appointment_id, recipient_phone, recipient_name,
            message_type, scheduled_for, status, payload
        ) VALUES (
            v_org.id, v_appt_id, v_phone, v_customer,
            'reminder', GREATEST(now(), v_start - INTERVAL '24 hours'), 'pending',
            jsonb_build_object(
                'business', v_org.name,
                'service', v_svc.name,
                'starts_at', v_start,
                'code', v_code
            )
        );
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'booking_code', v_code,
        'message', 'Talebiniz başarıyla iletildi. İşletme onayını bekliyor.'
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.check_booking_status(booking_code TEXT)
RETURNS TABLE (
    firm_name TEXT,
    service_name TEXT,
    customer_name TEXT,
    starts_at TIMESTAMPTZ,
    status TEXT,
    decision_note TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT
        o.name,
        a.service_name,
        a.customer_name,
        a.starts_at,
        a.status,
        COALESCE(a.decision_note, '')
    FROM public.appointments a
    JOIN public.organizations o ON o.id = a.organization_id
    WHERE upper(a.booking_code) = upper(btrim(booking_code))
    LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.submit_review(
    link UUID,
    reviewer TEXT,
    rating INTEGER,
    comment TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_org public.organizations%ROWTYPE;
    v_reviewer TEXT := COALESCE(NULLIF(btrim(reviewer), ''), 'Misafir');
    v_comment TEXT := btrim(COALESCE(comment, ''));
BEGIN
    IF rating IS NULL OR rating < 1 OR rating > 5 THEN
        RAISE EXCEPTION 'Puan 1 ile 5 arasında olmalıdır.' USING ERRCODE = 'P0001';
    END IF;

    IF length(v_comment) > 2000 THEN
        RAISE EXCEPTION 'Yorum en fazla 2000 karakter olabilir.' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_org
    FROM public.organizations o
    WHERE o.booking_link = link
    LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'İşletme bulunamadı.' USING ERRCODE = 'P0001';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.reviews r
        WHERE r.organization_id = v_org.id
          AND lower(r.reviewer) = lower(v_reviewer)
          AND r.created_at > now() - INTERVAL '10 minutes'
    ) THEN
        RAISE EXCEPTION 'Çok sık değerlendirme gönderildi. Lütfen birkaç dakika sonra tekrar deneyin.' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.reviews (organization_id, reviewer, rating, comment)
    VALUES (v_org.id, v_reviewer, rating, v_comment);

    RETURN jsonb_build_object('success', true, 'message', 'Değerlendirmeniz kaydedildi.');
END;
$$;

-- --------------------------------------------------------------------
-- 6. İŞLETME YANIT RPC'Sİ
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reply_to_review(
    review_id UUID,
    reply_text TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_reply TEXT := btrim(COALESCE(reply_text, ''));
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Yetkisiz erişim' USING ERRCODE = 'P0001';
    END IF;

    IF v_reply = '' THEN
        RAISE EXCEPTION 'Yanıt metni boş olamaz.' USING ERRCODE = 'P0001';
    END IF;

    IF length(v_reply) > 2000 THEN
        RAISE EXCEPTION 'Yanıt en fazla 2000 karakter olabilir.' USING ERRCODE = 'P0001';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.reviews r WHERE r.id = review_id) THEN
        RAISE EXCEPTION 'Yorum bulunamadı.' USING ERRCODE = 'P0001';
    END IF;

    IF NOT (
        public.is_manager()
        OR EXISTS (
            SELECT 1
            FROM public.reviews r
            JOIN public.organizations o ON o.id = r.organization_id
            WHERE r.id = review_id
              AND o.owner_id = auth.uid()
        )
    ) THEN
        RAISE EXCEPTION 'Bu yoruma yanıt verme yetkiniz yok.' USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.reviews
    SET reply = v_reply,
        replied_at = now()
    WHERE id = review_id;

    RETURN jsonb_build_object('success', true, 'message', 'Yanıt kaydedildi.');
END;
$$;

-- --------------------------------------------------------------------
-- 7. OTOMASYON TETİKLEYİCİLERİ
-- --------------------------------------------------------------------
-- Manuel eklenen randevularda müşteri kaydını telefona göre oluştur/eşle.
CREATE OR REPLACE FUNCTION public.link_appointment_customer()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF NEW.customer_id IS NULL
       AND NEW.customer_phone IS NOT NULL
       AND btrim(NEW.customer_phone) <> '' THEN
        INSERT INTO public.customers (organization_id, name, phone, consent_given)
        VALUES (
            NEW.organization_id,
            NEW.customer_name,
            btrim(NEW.customer_phone),
            COALESCE(NEW.consent_given, true)
        )
        ON CONFLICT (organization_id, phone) DO UPDATE
            SET name = EXCLUDED.name,
                consent_given = customers.consent_given OR EXCLUDED.consent_given,
                updated_at = now()
        RETURNING id INTO NEW.customer_id;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_link_appointment_customer ON public.appointments;
CREATE TRIGGER trg_link_appointment_customer
    BEFORE INSERT ON public.appointments
    FOR EACH ROW EXECUTE FUNCTION public.link_appointment_customer();

CREATE OR REPLACE FUNCTION public.notify_admin_on_org()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    INSERT INTO public.admin_notifications (type, title, message, meta)
    VALUES (
        'signup',
        'Yeni İşletme Kaydı',
        NEW.name || ' platforma katıldı.',
        jsonb_build_object('orgId', NEW.id)
    );
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_admin_on_org ON public.organizations;
CREATE TRIGGER trg_notify_admin_on_org
    AFTER INSERT ON public.organizations
    FOR EACH ROW EXECUTE FUNCTION public.notify_admin_on_org();

CREATE OR REPLACE FUNCTION public.notify_admin_on_appointment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_org_name TEXT;
BEGIN
    IF NEW.status = 'Bekliyor' THEN
        SELECT o.name INTO v_org_name FROM public.organizations o WHERE o.id = NEW.organization_id;
        INSERT INTO public.admin_notifications (type, title, message, meta)
        VALUES (
            'booking',
            'Yeni Randevu Talebi',
            NEW.customer_name || ' -> ' || COALESCE(v_org_name, 'İşletme') || ' için "' || NEW.service_name || '" randevusu talep etti (' || NEW.booking_code || ').',
            jsonb_build_object('orgId', NEW.organization_id, 'code', NEW.booking_code)
        );
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_admin_on_appointment ON public.appointments;
CREATE TRIGGER trg_notify_admin_on_appointment
    AFTER INSERT ON public.appointments
    FOR EACH ROW EXECUTE FUNCTION public.notify_admin_on_appointment();

CREATE OR REPLACE FUNCTION public.notify_admin_on_review()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_org_name TEXT;
BEGIN
    SELECT o.name INTO v_org_name FROM public.organizations o WHERE o.id = NEW.organization_id;
    INSERT INTO public.admin_notifications (type, title, message, meta)
    VALUES (
        'review',
        'Yeni Değerlendirme',
        NEW.reviewer || ' -> ' || COALESCE(v_org_name, 'İşletme') || ' için ' || NEW.rating || ' yıldızlı değerlendirme bıraktı.',
        jsonb_build_object('orgId', NEW.organization_id, 'rating', NEW.rating)
    );
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_admin_on_review ON public.reviews;
CREATE TRIGGER trg_notify_admin_on_review
    AFTER INSERT ON public.reviews
    FOR EACH ROW EXECUTE FUNCTION public.notify_admin_on_review();

-- --------------------------------------------------------------------
-- 8. YETKİLER
-- --------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON
    public.organizations,
    public.services,
    public.business_hours,
    public.break_times,
    public.customers,
    public.appointments,
    public.reviews
TO authenticated;

GRANT SELECT ON
    public.license_keys,
    public.system_settings,
    public.admin_notifications,
    public.whatsapp_logs
TO authenticated;

GRANT EXECUTE ON FUNCTION public.is_manager() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_org_owner(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.manager_notifications() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.manager_mark_notifications_read() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.manager_business_metrics() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.manager_keys() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.manager_create_key(TEXT, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.manager_notifications() TO authenticated;
GRANT EXECUTE ON FUNCTION public.manager_mark_notifications_read() TO authenticated;
GRANT EXECUTE ON FUNCTION public.manager_business_metrics() TO authenticated;
GRANT EXECUTE ON FUNCTION public.manager_keys() TO authenticated;
GRANT EXECUTE ON FUNCTION public.manager_create_key(TEXT, TEXT) TO authenticated;

GRANT EXECUTE ON FUNCTION public.activate_license_key(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reply_to_review(UUID, TEXT) TO authenticated;

GRANT EXECUTE ON FUNCTION public.public_directory(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_services(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.available_service_times(UUID, UUID, DATE) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_service_booking(UUID, UUID, TIMESTAMPTZ, TEXT, TEXT, TEXT, BOOLEAN) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_booking_status(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_review(UUID, TEXT, INTEGER, TEXT) TO anon, authenticated;

-- ====================================================================
-- SON
-- ====================================================================
