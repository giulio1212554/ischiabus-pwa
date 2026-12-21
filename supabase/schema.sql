-- IschiaBus Schema
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS fermate (
  id          BIGSERIAL PRIMARY KEY,
  nome        TEXT NOT NULL,
  lat         DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng         DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  ordine      INTEGER NOT NULL DEFAULT 0,
  linea       TEXT NOT NULL DEFAULT '198',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fermate_linea ON fermate (linea);
CREATE INDEX IF NOT EXISTS idx_fermate_ordine ON fermate (linea, ordine);

CREATE TABLE IF NOT EXISTS consensi_tracciamento (
  id              BIGSERIAL PRIMARY KEY,
  codice_anonimo  TEXT NOT NULL,
  consenso        BOOLEAN NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_consensi_anon ON consensi_tracciamento (codice_anonimo);

CREATE TABLE IF NOT EXISTS posizioni_bus (
  id              BIGSERIAL PRIMARY KEY,
  codice_anonimo  TEXT NOT NULL UNIQUE,
  linea           TEXT NOT NULL DEFAULT '198',
  lat             DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng             DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  velocita        REAL DEFAULT 0,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_posizioni_linea_updated ON posizioni_bus (linea, updated_at DESC);

CREATE TABLE IF NOT EXISTS corse_attive (
  id              BIGSERIAL PRIMARY KEY,
  codice_anonimo  TEXT NOT NULL,
  linea           TEXT NOT NULL DEFAULT '198',
  attiva          BOOLEAN NOT NULL DEFAULT true,
  iniziata_il     TIMESTAMPTZ NOT NULL DEFAULT now(),
  terminata_il    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_corse_attive_anon ON corse_attive (codice_anonimo, attiva);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id              BIGSERIAL PRIMARY KEY,
  codice_anonimo  TEXT NOT NULL UNIQUE,
  subscription    JSONB NOT NULL,
  fermata_id      BIGINT REFERENCES fermate(id) ON DELETE SET NULL,
  distanza_metri  INTEGER NOT NULL DEFAULT 500,
  attiva          BOOLEAN NOT NULL DEFAULT true,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS fermate_preferite (
  id              BIGSERIAL PRIMARY KEY,
  codice_anonimo  TEXT NOT NULL,
  fermata_id      BIGINT NOT NULL REFERENCES fermate(id) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (codice_anonimo, fermata_id)
);

CREATE TABLE IF NOT EXISTS event_log (
  id          BIGSERIAL PRIMARY KEY,
  tipo        TEXT NOT NULL,
  payload     JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION cleanup_old_positions()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  DELETE FROM posizioni_bus WHERE updated_at < now() - INTERVAL '2 hours';
  UPDATE corse_attive SET attiva = false, terminata_il = now()
  WHERE attiva = true AND iniziata_il < now() - INTERVAL '2 hours';
END;
$$;
