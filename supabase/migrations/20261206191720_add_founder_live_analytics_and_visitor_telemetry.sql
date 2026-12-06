-- Real-time website visitor & blogger telemetry + Supabase Realtime publication for Founder Live Dashboard
-- Privacy-first: zero raw IP addresses stored; anonymous session/visitor tokens only.

-- 1. Helper: active owner or admin authorized for Founder Intelligence Dashboard
CREATE OR REPLACE FUNCTION public.founder_analytics_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.role::text IN ('owner', 'admin')
      AND NOT COALESCE(p.is_suspended, false)
  );
$$;

REVOKE ALL ON FUNCTION public.founder_analytics_staff() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.founder_analytics_staff() TO authenticated;

-- 2. Custom Tracked Blogger / Publication / Partner Domains Registry
CREATE TABLE IF NOT EXISTS public.tracked_blogger_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  domain text NOT NULL UNIQUE CHECK (domain = lower(domain)),
  blogger_name text NOT NULL,
  category text NOT NULL DEFAULT 'independent_blog'
    CHECK (category IN (
      'independent_blog',
      'publication',
      'campus_media',
      'newsletter',
      'influencer',
      'academic_journal',
      'partner'
    )),
  contact_handle text,
  utm_tag text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tracked_blogger_domains_utm_lower
  ON public.tracked_blogger_domains (lower(utm_tag))
  WHERE utm_tag IS NOT NULL AND utm_tag <> '';

-- 3. Historical Website Visit, Blogger Referral & Conversion Events
CREATE TABLE IF NOT EXISTS public.site_visit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id text NOT NULL,
  visitor_id text NOT NULL,
  event_type text NOT NULL DEFAULT 'pageview'
    CHECK (event_type IN ('pageview', 'conversion')),
  path text NOT NULL,
  page_title text,
  section_group text NOT NULL DEFAULT 'public'
    CHECK (section_group IN (
      'public',
      'services',
      'resources_blog',
      'ai_tools',
      'conversion',
      'auth',
      'workspace'
    )),
  referrer_url text,
  referrer_domain text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  traffic_channel text NOT NULL DEFAULT 'direct'
    CHECK (traffic_channel IN (
      'blogger_editorial',
      'rss_feed_reader',
      'search',
      'social',
      'ai_assistant',
      'email_campaign',
      'partner_referral',
      'direct',
      'internal',
      'bot_crawler'
    )),
  is_blogger boolean NOT NULL DEFAULT false,
  blogger_platform text,
  blogger_signal text,
  blogger_confidence text NOT NULL DEFAULT 'none'
    CHECK (blogger_confidence IN ('verified', 'likely', 'bot_reader', 'none')),
  is_bot boolean NOT NULL DEFAULT false,
  device_type text NOT NULL DEFAULT 'desktop'
    CHECK (device_type IN ('mobile', 'tablet', 'desktop', 'bot', 'unknown')),
  browser_family text,
  os_family text,
  country_code text,
  country_name text,
  region text,
  city text,
  timezone text,
  language text,
  viewport_width integer,
  viewport_height integer,
  engagement_seconds integer NOT NULL DEFAULT 0 CHECK (engagement_seconds >= 0 AND engagement_seconds <= 86400),
  scroll_depth integer NOT NULL DEFAULT 0 CHECK (scroll_depth >= 0 AND scroll_depth <= 100),
  is_authenticated boolean NOT NULL DEFAULT false,
  user_role text,
  is_returning boolean NOT NULL DEFAULT false,
  action_label text,
  action_target text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_site_visit_events_created_at
  ON public.site_visit_events (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_site_visit_events_session_path
  ON public.site_visit_events (session_id, path, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_site_visit_events_visitor
  ON public.site_visit_events (visitor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_site_visit_events_blogger
  ON public.site_visit_events (is_blogger, created_at DESC)
  WHERE is_blogger = true;

CREATE INDEX IF NOT EXISTS idx_site_visit_events_channel
  ON public.site_visit_events (traffic_channel, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_site_visit_events_country
  ON public.site_visit_events (country_code, created_at DESC)
  WHERE country_code IS NOT NULL;

-- 4. Live Active Sessions (upserted on pageviews & heartbeats for sub-minute presence)
CREATE TABLE IF NOT EXISTS public.site_active_sessions (
  session_id text PRIMARY KEY,
  visitor_id text NOT NULL,
  current_path text NOT NULL,
  landing_path text NOT NULL,
  section_group text NOT NULL DEFAULT 'public'
    CHECK (section_group IN (
      'public',
      'services',
      'resources_blog',
      'ai_tools',
      'conversion',
      'auth',
      'workspace'
    )),
  page_title text,
  referrer_url text,
  referrer_domain text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  traffic_channel text NOT NULL DEFAULT 'direct'
    CHECK (traffic_channel IN (
      'blogger_editorial',
      'rss_feed_reader',
      'search',
      'social',
      'ai_assistant',
      'email_campaign',
      'partner_referral',
      'direct',
      'internal',
      'bot_crawler'
    )),
  is_blogger boolean NOT NULL DEFAULT false,
  blogger_platform text,
  blogger_signal text,
  blogger_confidence text NOT NULL DEFAULT 'none'
    CHECK (blogger_confidence IN ('verified', 'likely', 'bot_reader', 'none')),
  is_bot boolean NOT NULL DEFAULT false,
  device_type text NOT NULL DEFAULT 'desktop'
    CHECK (device_type IN ('mobile', 'tablet', 'desktop', 'bot', 'unknown')),
  browser_family text,
  os_family text,
  country_code text,
  country_name text,
  region text,
  city text,
  timezone text,
  language text,
  pageviews_count integer NOT NULL DEFAULT 1 CHECK (pageviews_count >= 1),
  conversions_count integer NOT NULL DEFAULT 0 CHECK (conversions_count >= 0),
  engagement_seconds integer NOT NULL DEFAULT 0 CHECK (engagement_seconds >= 0 AND engagement_seconds <= 86400),
  max_scroll_depth integer NOT NULL DEFAULT 0 CHECK (max_scroll_depth >= 0 AND max_scroll_depth <= 100),
  is_authenticated boolean NOT NULL DEFAULT false,
  user_role text,
  is_returning boolean NOT NULL DEFAULT false,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_site_active_sessions_last_seen
  ON public.site_active_sessions (last_seen_at DESC);

CREATE INDEX IF NOT EXISTS idx_site_active_sessions_blogger_seen
  ON public.site_active_sessions (is_blogger, last_seen_at DESC)
  WHERE is_blogger = true;

-- 5. Strict Row-Level Security (SELECT-only for active owner/admin; writes strictly via RPCs)
ALTER TABLE public.tracked_blogger_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_visit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_active_sessions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.tracked_blogger_domains FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.site_visit_events FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.site_active_sessions FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.tracked_blogger_domains TO authenticated;
GRANT SELECT ON public.site_visit_events TO authenticated;
GRANT SELECT ON public.site_active_sessions TO authenticated;

DROP POLICY IF EXISTS tracked_blogger_domains_select_founder ON public.tracked_blogger_domains;
CREATE POLICY tracked_blogger_domains_select_founder
  ON public.tracked_blogger_domains
  FOR SELECT
  TO authenticated
  USING (public.founder_analytics_staff());

DROP POLICY IF EXISTS site_visit_events_select_founder ON public.site_visit_events;
CREATE POLICY site_visit_events_select_founder
  ON public.site_visit_events
  FOR SELECT
  TO authenticated
  USING (public.founder_analytics_staff());

DROP POLICY IF EXISTS site_active_sessions_select_founder ON public.site_active_sessions;
CREATE POLICY site_active_sessions_select_founder
  ON public.site_active_sessions
  FOR SELECT
  TO authenticated
  USING (public.founder_analytics_staff());

-- 6. Public Telemetry Ingestion RPC (works with anon key on both Vercel deployments)
CREATE OR REPLACE FUNCTION public.record_site_visit(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_session_id text;
  v_visitor_id text;
  v_event_type text;
  v_path text;
  v_page_title text;
  v_section text;
  v_ref_url text;
  v_ref_domain text;
  v_utm_source text;
  v_utm_medium text;
  v_utm_campaign text;
  v_utm_content text;
  v_channel text;
  v_is_blogger boolean;
  v_blogger_platform text;
  v_blogger_signal text;
  v_blogger_conf text;
  v_is_bot boolean;
  v_device text;
  v_browser text;
  v_os text;
  v_country_code text;
  v_country_name text;
  v_region text;
  v_city text;
  v_tz text;
  v_lang text;
  v_vw integer;
  v_vh integer;
  v_eng integer;
  v_scroll integer;
  v_is_auth boolean;
  v_role text;
  v_is_ret boolean;
  v_action_label text;
  v_action_target text;
  v_meta jsonb;
  v_recent_count integer;
  v_tracked record;
  v_event_id uuid;
  v_latest_id uuid;
BEGIN
  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RETURN jsonb_build_object('accepted', false, 'reason', 'invalid_payload');
  END IF;

  v_session_id := left(trim(coalesce(p_payload->>'session_id', '')), 64);
  v_visitor_id := left(trim(coalesce(p_payload->>'visitor_id', v_session_id)), 64);
  v_event_type := lower(trim(coalesce(p_payload->>'event_type', 'pageview')));
  v_path := left(trim(coalesce(p_payload->>'path', '')), 300);

  IF length(v_session_id) < 6 OR length(v_path) < 1 OR left(v_path, 1) <> '/' THEN
    RETURN jsonb_build_object('accepted', false, 'reason', 'missing_fields');
  END IF;

  IF v_event_type NOT IN ('pageview', 'heartbeat', 'conversion') THEN
    v_event_type := 'pageview';
  END IF;

  v_page_title := nullif(left(trim(coalesce(p_payload->>'page_title', '')), 180), '');
  v_section := lower(trim(coalesce(p_payload->>'section_group', 'public')));
  IF v_section NOT IN ('public', 'services', 'resources_blog', 'ai_tools', 'conversion', 'auth', 'workspace') THEN
    v_section := 'public';
  END IF;

  v_ref_url := nullif(left(trim(coalesce(p_payload->>'referrer_url', '')), 500), '');
  v_ref_domain := nullif(lower(regexp_replace(left(trim(coalesce(p_payload->>'referrer_domain', '')), 160), '^www\.', '')), '');
  v_utm_source := nullif(left(trim(coalesce(p_payload->>'utm_source', '')), 100), '');
  v_utm_medium := nullif(left(trim(coalesce(p_payload->>'utm_medium', '')), 100), '');
  v_utm_campaign := nullif(left(trim(coalesce(p_payload->>'utm_campaign', '')), 120), '');
  v_utm_content := nullif(left(trim(coalesce(p_payload->>'utm_content', '')), 120), '');

  v_channel := lower(trim(coalesce(p_payload->>'traffic_channel', 'direct')));
  IF v_channel NOT IN (
    'blogger_editorial', 'rss_feed_reader', 'search', 'social',
    'ai_assistant', 'email_campaign', 'partner_referral', 'direct',
    'internal', 'bot_crawler'
  ) THEN
    v_channel := 'direct';
  END IF;

  v_is_blogger := coalesce((p_payload->>'is_blogger')::boolean, false);
  v_blogger_platform := nullif(left(trim(coalesce(p_payload->>'blogger_platform', '')), 100), '');
  v_blogger_signal := nullif(left(trim(coalesce(p_payload->>'blogger_signal', '')), 180), '');
  v_blogger_conf := lower(trim(coalesce(p_payload->>'blogger_confidence', 'none')));
  IF v_blogger_conf NOT IN ('verified', 'likely', 'bot_reader', 'none') THEN
    v_blogger_conf := CASE WHEN v_is_blogger THEN 'likely' ELSE 'none' END;
  END IF;

  v_is_bot := coalesce((p_payload->>'is_bot')::boolean, false);
  v_device := lower(trim(coalesce(p_payload->>'device_type', 'desktop')));
  IF v_device NOT IN ('mobile', 'tablet', 'desktop', 'bot', 'unknown') THEN
    v_device := 'unknown';
  END IF;

  v_browser := nullif(left(trim(coalesce(p_payload->>'browser_family', '')), 40), '');
  v_os := nullif(left(trim(coalesce(p_payload->>'os_family', '')), 40), '');
  v_country_code := nullif(upper(left(regexp_replace(coalesce(p_payload->>'country_code', ''), '[^A-Za-z]', '', 'g'), 2)), '');
  v_country_name := nullif(left(trim(coalesce(p_payload->>'country_name', '')), 80), '');
  v_region := nullif(left(trim(coalesce(p_payload->>'region', '')), 80), '');
  v_city := nullif(left(trim(coalesce(p_payload->>'city', '')), 100), '');
  v_tz := nullif(left(trim(coalesce(p_payload->>'timezone', '')), 64), '');
  v_lang := nullif(left(trim(coalesce(p_payload->>'language', '')), 24), '');

  v_vw := CASE
    WHEN (p_payload->>'viewport_width') ~ '^\d{1,5}$' THEN least(16000, greatest(0, (p_payload->>'viewport_width')::integer))
    ELSE NULL
  END;
  v_vh := CASE
    WHEN (p_payload->>'viewport_height') ~ '^\d{1,5}$' THEN least(16000, greatest(0, (p_payload->>'viewport_height')::integer))
    ELSE NULL
  END;
  v_eng := CASE
    WHEN (p_payload->>'engagement_seconds') ~ '^\d{1,6}$' THEN least(86400, greatest(0, (p_payload->>'engagement_seconds')::integer))
    ELSE 0
  END;
  v_scroll := CASE
    WHEN (p_payload->>'scroll_depth') ~ '^\d{1,3}$' THEN least(100, greatest(0, (p_payload->>'scroll_depth')::integer))
    ELSE 0
  END;

  v_is_auth := coalesce((p_payload->>'is_authenticated')::boolean, false);
  v_role := nullif(left(trim(coalesce(p_payload->>'user_role', '')), 40), '');
  v_is_ret := coalesce((p_payload->>'is_returning')::boolean, false);
  v_action_label := nullif(left(trim(coalesce(p_payload->>'action_label', '')), 120), '');
  v_action_target := nullif(left(trim(coalesce(p_payload->>'action_target', '')), 240), '');
  v_meta := CASE
    WHEN p_payload ? 'metadata' AND jsonb_typeof(p_payload->'metadata') = 'object' THEN p_payload->'metadata'
    ELSE '{}'::jsonb
  END;

  -- Check founder-registered tracked blogger / partner domains for automatic verified matching
  IF NOT v_is_bot AND (v_ref_domain IS NOT NULL OR v_utm_source IS NOT NULL) THEN
    SELECT domain, blogger_name, category, utm_tag
    INTO v_tracked
    FROM public.tracked_blogger_domains
    WHERE is_active = true
      AND (
        (v_ref_domain IS NOT NULL AND (lower(domain) = v_ref_domain OR v_ref_domain LIKE ('%.' || lower(domain))))
        OR (v_utm_source IS NOT NULL AND utm_tag IS NOT NULL AND utm_tag <> '' AND lower(utm_tag) = lower(v_utm_source))
      )
    LIMIT 1;

    IF FOUND THEN
      v_is_blogger := true;
      v_channel := 'blogger_editorial';
      v_blogger_platform := left(v_tracked.blogger_name, 100);
      v_blogger_conf := 'verified';
      v_blogger_signal := CASE
        WHEN v_ref_domain IS NOT NULL AND (lower(v_tracked.domain) = v_ref_domain OR v_ref_domain LIKE ('%.' || lower(v_tracked.domain)))
          THEN 'registered_domain:' || v_tracked.domain
        ELSE 'registered_utm:' || v_tracked.utm_tag
      END;
    END IF;
  END IF;

  -- Heartbeat updates live session presence & latest pageview engagement without creating noise rows
  IF v_event_type = 'heartbeat' THEN
    UPDATE public.site_active_sessions
    SET current_path = v_path,
        section_group = v_section,
        page_title = coalesce(v_page_title, page_title),
        engagement_seconds = greatest(engagement_seconds, v_eng),
        max_scroll_depth = greatest(max_scroll_depth, v_scroll),
        is_authenticated = is_authenticated OR v_is_auth,
        user_role = coalesce(v_role, user_role),
        last_seen_at = now()
    WHERE session_id = v_session_id;

    SELECT id INTO v_latest_id
    FROM public.site_visit_events
    WHERE session_id = v_session_id
      AND path = v_path
      AND event_type = 'pageview'
      AND created_at >= now() - interval '4 hours'
    ORDER BY created_at DESC
    LIMIT 1;

    IF v_latest_id IS NOT NULL THEN
      UPDATE public.site_visit_events
      SET engagement_seconds = greatest(engagement_seconds, v_eng),
          scroll_depth = greatest(scroll_depth, v_scroll),
          last_seen_at = now()
      WHERE id = v_latest_id;
    END IF;

    RETURN jsonb_build_object('accepted', true, 'type', 'heartbeat');
  END IF;

  -- Per-session burst guard (max 120 events per 60 seconds)
  SELECT count(*) INTO v_recent_count
  FROM public.site_visit_events
  WHERE session_id = v_session_id
    AND created_at >= now() - interval '60 seconds';

  IF v_recent_count >= 120 THEN
    RETURN jsonb_build_object('accepted', false, 'reason', 'rate_limited');
  END IF;

  INSERT INTO public.site_visit_events (
    session_id, visitor_id, event_type, path, page_title, section_group,
    referrer_url, referrer_domain, utm_source, utm_medium, utm_campaign, utm_content,
    traffic_channel, is_blogger, blogger_platform, blogger_signal, blogger_confidence,
    is_bot, device_type, browser_family, os_family,
    country_code, country_name, region, city, timezone, language,
    viewport_width, viewport_height, engagement_seconds, scroll_depth,
    is_authenticated, user_role, is_returning, action_label, action_target, metadata
  ) VALUES (
    v_session_id, v_visitor_id, v_event_type, v_path, v_page_title, v_section,
    v_ref_url, v_ref_domain, v_utm_source, v_utm_medium, v_utm_campaign, v_utm_content,
    v_channel, v_is_blogger, v_blogger_platform, v_blogger_signal, v_blogger_conf,
    v_is_bot, v_device, v_browser, v_os,
    v_country_code, v_country_name, v_region, v_city, v_tz, v_lang,
    v_vw, v_vh, v_eng, v_scroll,
    v_is_auth, v_role, v_is_ret, v_action_label, v_action_target, v_meta
  )
  RETURNING id INTO v_event_id;

  -- Upsert live presence; preserve first-touch blogger/campaign attribution across internal navigation
  INSERT INTO public.site_active_sessions (
    session_id, visitor_id, current_path, landing_path, section_group, page_title,
    referrer_url, referrer_domain, utm_source, utm_medium, utm_campaign,
    traffic_channel, is_blogger, blogger_platform, blogger_signal, blogger_confidence,
    is_bot, device_type, browser_family, os_family,
    country_code, country_name, region, city, timezone, language,
    pageviews_count, conversions_count, engagement_seconds, max_scroll_depth,
    is_authenticated, user_role, is_returning, started_at, last_seen_at
  ) VALUES (
    v_session_id, v_visitor_id, v_path, v_path, v_section, v_page_title,
    v_ref_url, v_ref_domain, v_utm_source, v_utm_medium, v_utm_campaign,
    v_channel, v_is_blogger, v_blogger_platform, v_blogger_signal, v_blogger_conf,
    v_is_bot, v_device, v_browser, v_os,
    v_country_code, v_country_name, v_region, v_city, v_tz, v_lang,
    CASE WHEN v_event_type = 'pageview' THEN 1 ELSE 1 END,
    CASE WHEN v_event_type = 'conversion' THEN 1 ELSE 0 END,
    v_eng, v_scroll,
    v_is_auth, v_role, v_is_ret, now(), now()
  )
  ON CONFLICT (session_id) DO UPDATE SET
    current_path = EXCLUDED.current_path,
    section_group = EXCLUDED.section_group,
    page_title = coalesce(EXCLUDED.page_title, public.site_active_sessions.page_title),
    referrer_url = coalesce(public.site_active_sessions.referrer_url, EXCLUDED.referrer_url),
    referrer_domain = coalesce(public.site_active_sessions.referrer_domain, EXCLUDED.referrer_domain),
    utm_source = coalesce(public.site_active_sessions.utm_source, EXCLUDED.utm_source),
    utm_medium = coalesce(public.site_active_sessions.utm_medium, EXCLUDED.utm_medium),
    utm_campaign = coalesce(public.site_active_sessions.utm_campaign, EXCLUDED.utm_campaign),
    traffic_channel = CASE
      WHEN public.site_active_sessions.is_blogger THEN public.site_active_sessions.traffic_channel
      WHEN EXCLUDED.is_blogger THEN EXCLUDED.traffic_channel
      WHEN public.site_active_sessions.traffic_channel NOT IN ('direct', 'internal') THEN public.site_active_sessions.traffic_channel
      ELSE EXCLUDED.traffic_channel
    END,
    is_blogger = public.site_active_sessions.is_blogger OR EXCLUDED.is_blogger,
    blogger_platform = CASE
      WHEN public.site_active_sessions.is_blogger AND public.site_active_sessions.blogger_confidence = 'verified'
        THEN public.site_active_sessions.blogger_platform
      WHEN EXCLUDED.is_blogger AND EXCLUDED.blogger_confidence = 'verified'
        THEN EXCLUDED.blogger_platform
      ELSE coalesce(public.site_active_sessions.blogger_platform, EXCLUDED.blogger_platform)
    END,
    blogger_signal = coalesce(
      CASE WHEN public.site_active_sessions.is_blogger THEN public.site_active_sessions.blogger_signal END,
      EXCLUDED.blogger_signal,
      public.site_active_sessions.blogger_signal
    ),
    blogger_confidence = CASE
      WHEN public.site_active_sessions.blogger_confidence = 'verified' OR EXCLUDED.blogger_confidence = 'verified' THEN 'verified'
      WHEN public.site_active_sessions.blogger_confidence = 'likely' OR EXCLUDED.blogger_confidence = 'likely' THEN 'likely'
      WHEN public.site_active_sessions.blogger_confidence = 'bot_reader' OR EXCLUDED.blogger_confidence = 'bot_reader' THEN 'bot_reader'
      ELSE 'none'
    END,
    country_code = coalesce(public.site_active_sessions.country_code, EXCLUDED.country_code),
    country_name = coalesce(public.site_active_sessions.country_name, EXCLUDED.country_name),
    region = coalesce(public.site_active_sessions.region, EXCLUDED.region),
    city = coalesce(public.site_active_sessions.city, EXCLUDED.city),
    pageviews_count = public.site_active_sessions.pageviews_count + CASE WHEN v_event_type = 'pageview' THEN 1 ELSE 0 END,
    conversions_count = public.site_active_sessions.conversions_count + CASE WHEN v_event_type = 'conversion' THEN 1 ELSE 0 END,
    engagement_seconds = greatest(public.site_active_sessions.engagement_seconds, EXCLUDED.engagement_seconds),
    max_scroll_depth = greatest(public.site_active_sessions.max_scroll_depth, EXCLUDED.max_scroll_depth),
    is_authenticated = public.site_active_sessions.is_authenticated OR EXCLUDED.is_authenticated,
    user_role = coalesce(EXCLUDED.user_role, public.site_active_sessions.user_role),
    last_seen_at = now();

  RETURN jsonb_build_object(
    'accepted', true,
    'id', v_event_id,
    'type', v_event_type,
    'is_blogger', v_is_blogger,
    'channel', v_channel
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_site_visit(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_site_visit(jsonb) TO anon, authenticated;

-- 7. Founder Tracked Blogger Domain CRUD RPCs
CREATE OR REPLACE FUNCTION public.workspace_save_blogger_domain(p_values jsonb)
RETURNS public.tracked_blogger_domains
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_id uuid := nullif(trim(coalesce(p_values->>'id', '')), '')::uuid;
  v_domain text;
  v_name text;
  v_cat text;
  v_handle text;
  v_utm text;
  v_notes text;
  v_active boolean;
  v_row public.tracked_blogger_domains;
BEGIN
  IF NOT public.founder_analytics_staff() THEN
    RAISE EXCEPTION 'Only active Founder/Owner or Admin accounts can manage tracked blogger domains';
  END IF;

  v_domain := lower(trim(coalesce(p_values->>'domain', '')));
  v_domain := regexp_replace(v_domain, '^https?://', '');
  v_domain := regexp_replace(v_domain, '^www\.', '');
  v_domain := split_part(v_domain, '/', 1);
  v_domain := split_part(v_domain, '?', 1);
  v_domain := split_part(v_domain, ':', 1);

  IF length(v_domain) < 3 OR position('.' IN v_domain) = 0 OR v_domain ~ '\s' THEN
    RAISE EXCEPTION 'Enter a valid domain name (for example: campusblog.co.zw or writer.substack.com)';
  END IF;

  v_name := trim(coalesce(p_values->>'blogger_name', ''));
  IF length(v_name) < 2 OR length(v_name) > 120 THEN
    RAISE EXCEPTION 'Blogger or publication name must be between 2 and 120 characters';
  END IF;

  v_cat := lower(trim(coalesce(p_values->>'category', 'independent_blog')));
  IF v_cat NOT IN (
    'independent_blog', 'publication', 'campus_media',
    'newsletter', 'influencer', 'academic_journal', 'partner'
  ) THEN
    v_cat := 'independent_blog';
  END IF;

  v_handle := nullif(left(trim(coalesce(p_values->>'contact_handle', '')), 120), '');
  v_utm := nullif(lower(regexp_replace(left(trim(coalesce(p_values->>'utm_tag', '')), 80), '[^a-zA-Z0-9_\-]', '', 'g')), '');
  v_notes := nullif(left(trim(coalesce(p_values->>'notes', '')), 500), '');
  v_active := coalesce((p_values->>'is_active')::boolean, true);

  IF v_id IS NULL THEN
    INSERT INTO public.tracked_blogger_domains (
      domain, blogger_name, category, contact_handle, utm_tag, notes, is_active, created_by
    ) VALUES (
      v_domain, v_name, v_cat, v_handle, v_utm, v_notes, v_active, v_uid
    )
    ON CONFLICT (domain) DO UPDATE SET
      blogger_name = EXCLUDED.blogger_name,
      category = EXCLUDED.category,
      contact_handle = EXCLUDED.contact_handle,
      utm_tag = EXCLUDED.utm_tag,
      notes = EXCLUDED.notes,
      is_active = EXCLUDED.is_active,
      updated_at = now()
    RETURNING * INTO v_row;
  ELSE
    UPDATE public.tracked_blogger_domains
    SET domain = v_domain,
        blogger_name = v_name,
        category = v_cat,
        contact_handle = v_handle,
        utm_tag = v_utm,
        notes = v_notes,
        is_active = v_active,
        updated_at = now()
    WHERE id = v_id
    RETURNING * INTO v_row;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Tracked blogger domain not found';
    END IF;
  END IF;

  -- Retroactively classify any prior human events from this domain/utm when active
  IF v_row.is_active THEN
    UPDATE public.site_visit_events
    SET is_blogger = true,
        traffic_channel = 'blogger_editorial',
        blogger_platform = left(v_row.blogger_name, 100),
        blogger_confidence = 'verified',
        blogger_signal = 'registered_domain:' || v_row.domain
    WHERE is_bot = false
      AND (
        lower(coalesce(referrer_domain, '')) = v_row.domain
        OR lower(coalesce(referrer_domain, '')) LIKE ('%.' || v_row.domain)
        OR (v_row.utm_tag IS NOT NULL AND lower(coalesce(utm_source, '')) = v_row.utm_tag)
      );

    UPDATE public.site_active_sessions
    SET is_blogger = true,
        traffic_channel = 'blogger_editorial',
        blogger_platform = left(v_row.blogger_name, 100),
        blogger_confidence = 'verified',
        blogger_signal = 'registered_domain:' || v_row.domain
    WHERE is_bot = false
      AND (
        lower(coalesce(referrer_domain, '')) = v_row.domain
        OR lower(coalesce(referrer_domain, '')) LIKE ('%.' || v_row.domain)
        OR (v_row.utm_tag IS NOT NULL AND lower(coalesce(utm_source, '')) = v_row.utm_tag)
      );
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_uid,
    CASE WHEN v_id IS NULL THEN 'blogger_domain_added' ELSE 'blogger_domain_updated' END,
    'tracked_blogger_domain',
    v_row.id::text,
    jsonb_build_object('domain', v_row.domain, 'blogger_name', v_row.blogger_name, 'category', v_row.category, 'utm_tag', v_row.utm_tag)
  );

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.workspace_delete_blogger_domain(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_row public.tracked_blogger_domains;
BEGIN
  IF NOT public.founder_analytics_staff() THEN
    RAISE EXCEPTION 'Only active Founder/Owner or Admin accounts can delete tracked blogger domains';
  END IF;

  SELECT * INTO v_row FROM public.tracked_blogger_domains WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tracked blogger domain not found';
  END IF;

  DELETE FROM public.tracked_blogger_domains WHERE id = p_id;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_uid,
    'blogger_domain_deleted',
    'tracked_blogger_domain',
    p_id::text,
    jsonb_build_object('domain', v_row.domain, 'blogger_name', v_row.blogger_name)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.workspace_save_blogger_domain(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.workspace_delete_blogger_domain(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.workspace_save_blogger_domain(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.workspace_delete_blogger_domain(uuid) TO authenticated;

-- 8. Enable Supabase Realtime live streaming across telemetry & core platform tables
DO $$
DECLARE
  v_tbl text;
  v_tables text[] := ARRAY[
    'site_active_sessions',
    'site_visit_events',
    'tracked_blogger_domains',
    'orders',
    'enquiries',
    'payment_submissions',
    'quotes',
    'invoices',
    'receipts',
    'expenses',
    'accounting_journals',
    'payroll_runs',
    'fixed_assets',
    'employees',
    'complaints',
    'profiles',
    'notifications',
    'notification_dispatches',
    'appointments',
    'order_files',
    'messages',
    'workspace_decisions'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH v_tbl IN ARRAY v_tables LOOP
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_tbl);
      EXCEPTION
        WHEN duplicate_object THEN NULL;
        WHEN undefined_table THEN NULL;
      END;
    END LOOP;
  END IF;
END;
$$;
