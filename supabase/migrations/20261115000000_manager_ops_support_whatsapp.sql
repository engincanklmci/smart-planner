-- ====================================================================
-- SMART PLANNER — YÖNETİM OPERASYONLARI, DESTEK MASASI VE WHATSAPP
-- 20261113000000 + 20261114000000 üzerine uygulanır.
-- Idempotenttir; mevcut işletme/randevu verisini silmez.
-- ====================================================================

-- --------------------------------------------------------------------
-- 1. DESTEK TALEPLERİ
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    subject TEXT NOT NULL CHECK (char_length(subject) BETWEEN 3 AND 160),
    message TEXT NOT NULL CHECK (char_length(message) BETWEEN 5 AND 4000),
    category TEXT NOT NULL DEFAULT 'other'
        CHECK (category IN ('setup', 'billing', 'whatsapp', 'technical', 'other')),
    priority TEXT NOT NULL DEFAULT 'normal'
        CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
    admin_reply TEXT,
    created_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_org ON public.support_tickets(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON public.support_tickets(status, created_at DESC);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org owner creates support ticket" ON public.support_tickets;
CREATE POLICY "Org owner creates support ticket" ON public.support_tickets
    FOR INSERT TO authenticated
    WITH CHECK (public.is_org_owner(organization_id));

DROP POLICY IF EXISTS "Org owner reads own support tickets" ON public.support_tickets;
CREATE POLICY "Org owner reads own support tickets" ON public.support_tickets
    FOR SELECT TO authenticated
    USING (public.is_org_owner(organization_id));

DROP POLICY IF EXISTS "Manager reads support tickets" ON public.support_tickets;
CREATE POLICY "Manager reads support tickets" ON public.support_tickets
    FOR SELECT TO authenticated
    USING (public.is_manager());

DROP POLICY IF EXISTS "Manager updates support tickets" ON public.support_tickets;
CREATE POLICY "Manager updates support tickets" ON public.support_tickets
    FOR UPDATE TO authenticated
    USING (public.is_manager())
    WITH CHECK (public.is_manager());

GRANT SELECT, INSERT ON public.support_tickets TO authenticated;
GRANT ALL ON public.support_tickets TO service_role;

CREATE OR REPLACE FUNCTION public.notify_admin_on_support_ticket()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_org_name TEXT;
BEGIN
    SELECT o.name INTO v_org_name
    FROM public.organizations o
    WHERE o.id = NEW.organization_id;

    INSERT INTO public.admin_notifications (type, title, message, meta)
    VALUES (
        'system',
        'Yeni Destek Talebi',
        COALESCE(v_org_name, 'İşletme') || ' destek talebi oluşturdu: ' || NEW.subject,
        jsonb_build_object(
            'ticketId', NEW.id,
            'orgId', NEW.organization_id,
            'priority', NEW.priority,
            'category', NEW.category
        )
    );
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_admin_on_support_ticket ON public.support_tickets;
CREATE TRIGGER trg_notify_admin_on_support_ticket
    AFTER INSERT ON public.support_tickets
    FOR EACH ROW EXECUTE FUNCTION public.notify_admin_on_support_ticket();

-- --------------------------------------------------------------------
-- 2. WHATSAPP SAĞLAYICI AYARLARI (yalnızca sunucu / service role)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_settings (
    id TEXT PRIMARY KEY DEFAULT 'primary' CHECK (id = 'primary'),
    enabled BOOLEAN NOT NULL DEFAULT false,
    phone_number_id TEXT NOT NULL DEFAULT '',
    business_account_id TEXT NOT NULL DEFAULT '',
    access_token TEXT NOT NULL DEFAULT '',
    template_name TEXT NOT NULL DEFAULT 'appointment_reminder',
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.whatsapp_settings (id)
VALUES ('primary')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.whatsapp_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_settings FROM anon, authenticated;
GRANT ALL ON public.whatsapp_settings TO service_role;

-- --------------------------------------------------------------------
-- 3. YÖNETİM: İŞLETME 360 DETAYI
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.manager_business_detail(p_org_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_org public.organizations%ROWTYPE;
    v_owner_email TEXT;
    v_services JSONB;
    v_hours JSONB;
    v_tickets JSONB;
BEGIN
    IF NOT public.is_manager() THEN
        RAISE EXCEPTION 'Yetkisiz erişim' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_org FROM public.organizations WHERE id = p_org_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'İşletme bulunamadı.' USING ERRCODE = 'P0001';
    END IF;

    SELECT u.email::text INTO v_owner_email FROM auth.users u WHERE u.id = v_org.owner_id;

    SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.name), '[]'::jsonb)
    INTO v_services
    FROM public.services s
    WHERE s.organization_id = p_org_id;

    SELECT COALESCE(jsonb_agg(to_jsonb(b) ORDER BY b.weekday), '[]'::jsonb)
    INTO v_hours
    FROM public.business_hours b
    WHERE b.organization_id = p_org_id;

    SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC), '[]'::jsonb)
    INTO v_tickets
    FROM public.support_tickets t
    WHERE t.organization_id = p_org_id;

    RETURN jsonb_build_object(
        'organization', to_jsonb(v_org) || jsonb_build_object('owner_email', COALESCE(v_owner_email, 'Belirtilmedi')),
        'services', v_services,
        'hours', v_hours,
        'tickets', v_tickets,
        'stats', jsonb_build_object(
            'total', (SELECT COUNT(*) FROM public.appointments a WHERE a.organization_id = p_org_id),
            'completed', (SELECT COUNT(*) FROM public.appointments a WHERE a.organization_id = p_org_id AND a.status IN ('Tamamlandı', 'Geldi')),
            'cancelled', (SELECT COUNT(*) FROM public.appointments a WHERE a.organization_id = p_org_id AND a.status = 'İptal'),
            'pending', (SELECT COUNT(*) FROM public.appointments a WHERE a.organization_id = p_org_id AND a.status = 'Bekliyor'),
            'upcoming', (
                SELECT COUNT(*) FROM public.appointments a
                WHERE a.organization_id = p_org_id
                  AND a.starts_at >= now()
                  AND a.status NOT IN ('İptal', 'Gelmedi', 'Tamamlandı')
            ),
            'customers', (SELECT COUNT(*) FROM public.customers c WHERE c.organization_id = p_org_id),
            'reviews', (SELECT COUNT(*) FROM public.reviews r WHERE r.organization_id = p_org_id),
            'avg_rating', COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM public.reviews r WHERE r.organization_id = p_org_id), 0),
            'unanswered_reviews', (
                SELECT COUNT(*) FROM public.reviews r
                WHERE r.organization_id = p_org_id
                  AND (r.reply IS NULL OR btrim(r.reply) = '')
            ),
            'last_activity', GREATEST(
                v_org.created_at,
                COALESCE((SELECT MAX(a.created_at) FROM public.appointments a WHERE a.organization_id = p_org_id), v_org.created_at)
            )
        )
    );
END;
$$;

-- --------------------------------------------------------------------
-- 4. YÖNETİM: İŞLETMEYİ DÜZENLE
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.manager_update_business(p_org_id UUID, p_patch JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_org public.organizations%ROWTYPE;
    v_plan TEXT;
    v_license TEXT;
BEGIN
    IF NOT public.is_manager() THEN
        RAISE EXCEPTION 'Yetkisiz erişim' USING ERRCODE = 'P0001';
    END IF;
    IF p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' THEN
        RAISE EXCEPTION 'Geçersiz işletme güncellemesi.' USING ERRCODE = 'P0001';
    END IF;

    v_plan := NULLIF(btrim(p_patch->>'plan'), '');
    v_license := NULLIF(btrim(p_patch->>'license_status'), '');
    IF v_plan IS NOT NULL AND v_plan NOT IN ('trial', 'basic', 'premium') THEN
        RAISE EXCEPTION 'Geçersiz paket.' USING ERRCODE = 'P0001';
    END IF;
    IF v_license IS NOT NULL AND v_license NOT IN ('active', 'expired', 'cancelled') THEN
        RAISE EXCEPTION 'Geçersiz lisans durumu.' USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.organizations
    SET
        name = COALESCE(NULLIF(btrim(p_patch->>'name'), ''), name),
        category = COALESCE(p_patch->>'category', category),
        phone = COALESCE(p_patch->>'phone', phone),
        email = COALESCE(p_patch->>'email', email),
        address = COALESCE(p_patch->>'address', address),
        city = COALESCE(p_patch->>'city', city),
        district = COALESCE(p_patch->>'district', district),
        description = COALESCE(p_patch->>'description', description),
        logo_url = COALESCE(p_patch->>'logo_url', logo_url),
        cover_url = COALESCE(p_patch->>'cover_url', cover_url),
        instagram = COALESCE(p_patch->>'instagram', instagram),
        website = COALESCE(p_patch->>'website', website),
        features = CASE
            WHEN p_patch ? 'features' AND jsonb_typeof(p_patch->'features') = 'array'
                THEN ARRAY(SELECT jsonb_array_elements_text(p_patch->'features'))
            ELSE features
        END,
        plan = COALESCE(v_plan, plan),
        license_status = COALESCE(v_license, license_status),
        trial_expires_at = CASE
            WHEN p_patch ? 'trial_expires_at'
                THEN NULLIF(p_patch->>'trial_expires_at', '')::timestamptz
            ELSE trial_expires_at
        END,
        auto_whatsapp_reminder = CASE
            WHEN p_patch ? 'auto_whatsapp_reminder'
                THEN COALESCE((p_patch->>'auto_whatsapp_reminder')::boolean, auto_whatsapp_reminder)
            ELSE auto_whatsapp_reminder
        END,
        updated_at = now()
    WHERE id = p_org_id
    RETURNING * INTO v_org;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'İşletme bulunamadı.' USING ERRCODE = 'P0001';
    END IF;

    RETURN to_jsonb(v_org);
END;
$$;

-- --------------------------------------------------------------------
-- 5. YÖNETİM: TEK TIK KURULUM
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.manager_complete_business_setup(p_org_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_org public.organizations%ROWTYPE;
    v_hours INTEGER := 0;
    v_services INTEGER := 0;
BEGIN
    IF NOT public.is_manager() THEN
        RAISE EXCEPTION 'Yetkisiz erişim' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_org FROM public.organizations WHERE id = p_org_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'İşletme bulunamadı.' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.business_hours (organization_id, weekday, opens_at, closes_at, is_closed)
    VALUES
        (p_org_id, 0, '10:00', '17:00', true),
        (p_org_id, 1, '09:00', '19:00', false),
        (p_org_id, 2, '09:00', '19:00', false),
        (p_org_id, 3, '09:00', '19:00', false),
        (p_org_id, 4, '09:00', '19:00', false),
        (p_org_id, 5, '09:00', '19:00', false),
        (p_org_id, 6, '10:00', '18:00', false)
    ON CONFLICT (organization_id, weekday) DO NOTHING;
    GET DIAGNOSTICS v_hours = ROW_COUNT;

    IF NOT EXISTS (
        SELECT 1 FROM public.services s
        WHERE s.organization_id = p_org_id AND s.is_active = true
    ) THEN
        INSERT INTO public.services (organization_id, name, duration_minutes, price)
        VALUES (p_org_id, 'Standart Randevu', 30, 0);
        v_services := 1;
    END IF;

    UPDATE public.organizations
    SET trial_expires_at = CASE
            WHEN plan = 'trial' AND trial_expires_at IS NULL THEN now() + INTERVAL '15 days'
            ELSE trial_expires_at
        END,
        updated_at = now()
    WHERE id = p_org_id;

    RETURN jsonb_build_object(
        'success', true,
        'created_hours', v_hours,
        'created_service', v_services
    );
END;
$$;

-- --------------------------------------------------------------------
-- 6. YÖNETİM: HİZMET EKLE / SİL
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.manager_add_service(
    p_org_id UUID,
    p_name TEXT,
    p_duration INTEGER,
    p_price NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_service public.services%ROWTYPE;
    v_name TEXT := btrim(COALESCE(p_name, ''));
BEGIN
    IF NOT public.is_manager() THEN
        RAISE EXCEPTION 'Yetkisiz erişim' USING ERRCODE = 'P0001';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = p_org_id) THEN
        RAISE EXCEPTION 'İşletme bulunamadı.' USING ERRCODE = 'P0001';
    END IF;
    IF char_length(v_name) < 2 THEN
        RAISE EXCEPTION 'Hizmet adı zorunludur.' USING ERRCODE = 'P0001';
    END IF;
    IF p_duration IS NULL OR p_duration < 5 OR p_duration > 480 THEN
        RAISE EXCEPTION 'Süre 5-480 dakika arasında olmalıdır.' USING ERRCODE = 'P0001';
    END IF;
    IF p_price IS NULL OR p_price < 0 THEN
        RAISE EXCEPTION 'Geçerli bir fiyat girin.' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.services (organization_id, name, duration_minutes, price, is_active)
    VALUES (p_org_id, v_name, p_duration, p_price, true)
    RETURNING * INTO v_service;

    RETURN to_jsonb(v_service);
END;
$$;

CREATE OR REPLACE FUNCTION public.manager_delete_service(p_service_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF NOT public.is_manager() THEN
        RAISE EXCEPTION 'Yetkisiz erişim' USING ERRCODE = 'P0001';
    END IF;

    DELETE FROM public.services WHERE id = p_service_id;
    RETURN jsonb_build_object('success', true);
END;
$$;

-- --------------------------------------------------------------------
-- 7. YÖNETİM: DESTEK MASASI
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.manager_support_tickets()
RETURNS TABLE (
    id UUID,
    organization_id UUID,
    business_name TEXT,
    owner_email TEXT,
    subject TEXT,
    message TEXT,
    category TEXT,
    priority TEXT,
    status TEXT,
    admin_reply TEXT,
    created_by TEXT,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ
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
        t.id,
        t.organization_id,
        COALESCE(o.name, 'İşletme') AS business_name,
        COALESCE(u.email::text, o.email, '') AS owner_email,
        t.subject,
        t.message,
        t.category,
        t.priority,
        t.status,
        COALESCE(t.admin_reply, '') AS admin_reply,
        COALESCE(t.created_by, '') AS created_by,
        t.created_at,
        t.updated_at,
        t.resolved_at
    FROM public.support_tickets t
    LEFT JOIN public.organizations o ON o.id = t.organization_id
    LEFT JOIN auth.users u ON u.id = o.owner_id
    ORDER BY t.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.manager_reply_support(
    p_ticket_id UUID,
    p_reply TEXT,
    p_status TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_ticket public.support_tickets%ROWTYPE;
BEGIN
    IF NOT public.is_manager() THEN
        RAISE EXCEPTION 'Yetkisiz erişim' USING ERRCODE = 'P0001';
    END IF;
    IF p_status IS NOT NULL AND p_status NOT IN ('open', 'in_progress', 'resolved', 'closed') THEN
        RAISE EXCEPTION 'Geçersiz destek durumu.' USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.support_tickets
    SET admin_reply = CASE WHEN p_reply IS NULL THEN admin_reply ELSE btrim(p_reply) END,
        status = COALESCE(p_status, status),
        resolved_at = CASE
            WHEN COALESCE(p_status, status) IN ('resolved', 'closed')
                THEN COALESCE(resolved_at, now())
            ELSE NULL
        END,
        updated_at = now()
    WHERE id = p_ticket_id
    RETURNING * INTO v_ticket;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Destek talebi bulunamadı.' USING ERRCODE = 'P0001';
    END IF;

    RETURN to_jsonb(v_ticket);
END;
$$;

-- --------------------------------------------------------------------
-- 8. YETKİLER
-- --------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.manager_business_detail(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.manager_update_business(UUID, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.manager_complete_business_setup(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.manager_add_service(UUID, TEXT, INTEGER, NUMERIC) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.manager_delete_service(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.manager_support_tickets() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.manager_reply_support(UUID, TEXT, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.manager_business_detail(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.manager_update_business(UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.manager_complete_business_setup(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.manager_add_service(UUID, TEXT, INTEGER, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.manager_delete_service(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.manager_support_tickets() TO authenticated;
GRANT EXECUTE ON FUNCTION public.manager_reply_support(UUID, TEXT, TEXT) TO authenticated;
