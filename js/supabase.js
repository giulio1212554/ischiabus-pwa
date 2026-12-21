import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

let client = null;

export function getSupabase() {
  if (!client) {
    if (!window.supabase) throw new Error('Supabase SDK non caricato');
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: window.localStorage
      }
    });
  }
  return client;
}

export async function upsertPosition({ codiceAnonimo, linea, lat, lng, velocita }) {
  const sb = getSupabase();
  const { error } = await sb.from('posizioni_bus').upsert({
    codice_anonimo: codiceAnonimo,
    linea,
    lat,
    lng,
    velocita: velocita ?? 0,
    updated_at: new Date().toISOString()
  }, { onConflict: 'codice_anonimo' });
  if (error) throw error;
}

export async function deletePosition(codiceAnonimo) {
  const sb = getSupabase();
  const { error } = await sb.from('posizioni_bus').delete().eq('codice_anonimo', codiceAnonimo);
  if (error) throw error;
}

export async function createCorsa(codiceAnonimo, linea) {
  const sb = getSupabase();
  const { data, error } = await sb.from('corse_attive').insert({
    codice_anonimo: codiceAnonimo,
    linea,
    attiva: true,
    iniziata_il: new Date().toISOString()
  }).select('id').single();
  if (error) throw error;
  return data?.id ?? null;
}

export async function endCorsa(corsaId, codiceAnonimo) {
  const sb = getSupabase();
  if (corsaId) {
    await sb.from('corse_attive').update({
      attiva: false,
      terminata_il: new Date().toISOString()
    }).eq('id', corsaId);
  } else {
    await sb.from('corse_attive').update({
      attiva: false,
      terminata_il: new Date().toISOString()
    }).eq('codice_anonimo', codiceAnonimo).eq('attiva', true);
  }
}

export async function saveConsenso(codiceAnonimo, consenso) {
  const sb = getSupabase();
  await sb.from('consensi_tracciamento').insert({
    codice_anonimo: codiceAnonimo,
    consenso,
    created_at: new Date().toISOString()
  });
}

export async function fetchFermate(linea) {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('fermate')
    .select('id, nome, lat, lng, ordine, linea')
    .eq('linea', linea)
    .order('ordine', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function fetchPosizioniBus(linea, maxAgeSec = 120) {
  const sb = getSupabase();
  const cutoff = new Date(Date.now() - maxAgeSec * 1000).toISOString();
  const { data, error } = await sb
    .from('posizioni_bus')
    .select('codice_anonimo, lat, lng, velocita, updated_at')
    .eq('linea', linea)
    .gte('updated_at', cutoff);
  if (error) throw error;
  return data || [];
}

export async function savePushSubscription(codiceAnonimo, subscription, fermataId, distanzaMetri) {
  const sb = getSupabase();
  const { error } = await sb.from('push_subscriptions').upsert({
    codice_anonimo: codiceAnonimo,
    subscription: subscription,
    fermata_id: fermataId,
    distanza_metri: distanzaMetri,
    attiva: true,
    updated_at: new Date().toISOString()
  }, { onConflict: 'codice_anonimo' });
  if (error) throw error;
}

export async function disablePushSubscription(codiceAnonimo) {
  const sb = getSupabase();
  await sb.from('push_subscriptions').update({ attiva: false }).eq('codice_anonimo', codiceAnonimo);
}
