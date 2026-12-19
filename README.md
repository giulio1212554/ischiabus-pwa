# IschiaBus 198 – PWA

App Progressiva Web per tracciare in tempo reale la **linea 198** di Ischia.

Funziona offline (cache base), installabile su home screen, a schermo intero.

## Stack

- HTML + CSS + JavaScript puro (nessun build step)
- Supabase (database + realtime)
- Leaflet + OpenStreetMap
- Tailwind CSS (via CDN)

## Setup rapido

1. Clona il repo:
   ```bash
   git clone https://github.com/giulio1212554/ischiabus-pwa.git
   cd ischiabus-pwa
   ```

2. Apri `index.html` e sostituisci le due costanti in alto:
   ```js
   const SUPABASE_URL = 'https://xxxxx.supabase.co';
   const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...';
   ```

3. Tabelle Supabase richieste (già esistenti secondo le specifiche):
   - `fermate` (lat, lng, nome, ...)
   - `posizioni_bus` (codice_anonimo, linea, lat, lng, velocita, updated_at)
   - `corse_attive` (codice_anonimo, linea, attiva, started_at, ended_at)
   - `consensi_tracciamento` (codice_anonimo, consenso, created_at)

4. Deploy su **Vercel**:
   - Vai su [vercel.com](https://vercel.com)
   - Importa il repository GitHub
   - Framework Preset: **Other**
   - Output Directory: lascia vuoto (root)
   - Deploy

5. Oppure con Vercel CLI:
   ```bash
   npx vercel
   ```

## Funzionalità

- **Schermata Consenso**: l'utente sceglie se aiutare tracciando o solo guardare
- **Tracciatore**: condivide posizione anonima ogni 10 secondi mentre è sul bus
- **Mappa**: mostra bus in tempo reale (marker rossi) e fermate (marker blu)
- **ETA**: cliccando una fermata calcola distanza e tempo stimato
- **Stop automatico** dopo 2 ore
- **PWA completa**: installabile, offline base, fullscreen

## Note

- L'ID utente è completamente anonimo (generato una volta e salvato in localStorage)
- Nessun login richiesto
- La posizione viene cancellata quando l'utente preme "HO FINITO" o dopo 2 ore
