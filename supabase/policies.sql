-- RLS Policies
ALTER TABLE fermate ENABLE ROW LEVEL SECURITY;
ALTER TABLE consensi_tracciamento ENABLE ROW LEVEL SECURITY;
ALTER TABLE posizioni_bus ENABLE ROW LEVEL SECURITY;
ALTER TABLE corse_attive ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE fermate_preferite ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "fermate_select_public" ON fermate FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "consensi_insert_anon" ON consensi_tracciamento FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "consensi_select_own" ON consensi_tracciamento FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "posizioni_select_public" ON posizioni_bus FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "posizioni_upsert_anon" ON posizioni_bus FOR INSERT TO anon, authenticated
  WITH CHECK (lat BETWEEN 40.5 AND 41.0 AND lng BETWEEN 13.5 AND 14.3);
CREATE POLICY "posizioni_update_anon" ON posizioni_bus FOR UPDATE TO anon, authenticated
  USING (true) WITH CHECK (lat BETWEEN 40.5 AND 41.0 AND lng BETWEEN 13.5 AND 14.3);
CREATE POLICY "posizioni_delete_anon" ON posizioni_bus FOR DELETE TO anon, authenticated USING (true);

CREATE POLICY "corse_insert_anon" ON corse_attive FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "corse_update_anon" ON corse_attive FOR UPDATE TO anon, authenticated USING (true);
CREATE POLICY "corse_select_anon" ON corse_attive FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "push_upsert_anon" ON push_subscriptions FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "push_update_anon" ON push_subscriptions FOR UPDATE TO anon, authenticated USING (true);
CREATE POLICY "push_select_anon" ON push_subscriptions FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "pref_all_anon" ON fermate_preferite FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "log_insert_anon" ON event_log FOR INSERT TO anon, authenticated WITH CHECK (true);
