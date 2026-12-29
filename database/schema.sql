-- Schema database Gym Report (PostgreSQL 16+)
-- Compatibile con Better Auth e Drizzle ORM

-- ============================================================================
-- ENUM di dominio
-- ============================================================================

CREATE TYPE livello_affollamento AS ENUM (
    'LIBERA',
    'POCO_AFFOLLATA',
    'AFFOLLATA',
    'PIENA'
);

CREATE TYPE tipo_micro_area AS ENUM (
    'SALA_PESI',
    'AREA_CARDIO',
    'SALE_CORSI',
    'SPOGLIATOI'
);

-- ============================================================================
-- Autenticazione (gestite da Better Auth)
-- ============================================================================

CREATE TABLE "user" (
    id text PRIMARY KEY,
    name text NOT NULL,
    email text NOT NULL UNIQUE,
    email_verified boolean NOT NULL DEFAULT false,
    image text,
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE session (
    id text PRIMARY KEY,
    expires_at timestamp NOT NULL,
    token text NOT NULL UNIQUE,
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL,
    ip_address text,
    user_agent text,
    user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);

CREATE TABLE account (
    id text PRIMARY KEY,
    account_id text NOT NULL,
    provider_id text NOT NULL,
    user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    access_token text,
    refresh_token text,
    id_token text,
    access_token_expires_at timestamp,
    refresh_token_expires_at timestamp,
    scope text,
    password text,
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL
);

CREATE TABLE verification (
    id text PRIMARY KEY,
    identifier text NOT NULL,
    value text NOT NULL,
    expires_at timestamp NOT NULL,
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now()
);

-- ============================================================================
-- Profilo utente e Gamification
-- ============================================================================

CREATE TABLE profilo_utente (
    user_id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
    username text NOT NULL UNIQUE CHECK (length(username) BETWEEN 3 AND 30),
    trust_score double precision NOT NULL DEFAULT 0.5 CHECK (trust_score >= 0 AND trust_score <= 1),
    punti_xp integer NOT NULL DEFAULT 0 CHECK (punti_xp >= 0),
    livello integer NOT NULL DEFAULT 1 CHECK (livello >= 1),
    streak_settimanale integer NOT NULL DEFAULT 0 CHECK (streak_settimanale >= 0),
    segnalazioni_settimana integer NOT NULL DEFAULT 0 CHECK (segnalazioni_settimana >= 0),
    segnalazioni_totali integer NOT NULL DEFAULT 0 CHECK (segnalazioni_totali >= 0),
    ultima_settimana_attiva date,
    notifiche_attive boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE badge (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codice text NOT NULL UNIQUE,
    nome text NOT NULL UNIQUE,
    descrizione text NOT NULL,
    icona text NOT NULL DEFAULT 'check',
    soglia_xp integer CHECK (soglia_xp IS NULL OR soglia_xp > 0),
    soglia_streak integer CHECK (soglia_streak IS NULL OR soglia_streak > 0),
    soglia_segnalazioni integer CHECK (soglia_segnalazioni IS NULL OR soglia_segnalazioni > 0),
    CHECK (
        soglia_xp IS NOT NULL
        OR soglia_streak IS NOT NULL
        OR soglia_segnalazioni IS NOT NULL
    )
);

CREATE TABLE utente_badge (
    id_utente text NOT NULL REFERENCES profilo_utente(user_id) ON DELETE CASCADE,
    id_badge bigint NOT NULL REFERENCES badge(id) ON DELETE CASCADE,
    sbloccato_il timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (id_utente, id_badge)
);

-- ============================================================================
-- Palestre, Micro-aree e Storico Orario
-- ============================================================================

CREATE TABLE palestra (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome text NOT NULL,
    indirizzo text NOT NULL,
    comune text NOT NULL,
    codice_comune text,
    regione text,
    latitudine double precision NOT NULL CHECK (latitudine BETWEEN -90 AND 90),
    longitudine double precision NOT NULL CHECK (longitudine BETWEEN -180 AND 180),
    sito_ufficiale text,
    indice_affollamento double precision CHECK (
        indice_affollamento IS NULL
        OR (indice_affollamento >= 0 AND indice_affollamento <= 100)
    ),
    livello_attuale livello_affollamento,
    ultimo_aggiornamento timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE micro_area (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_palestra bigint NOT NULL REFERENCES palestra(id) ON DELETE CASCADE,
    nome text NOT NULL,
    tipo tipo_micro_area NOT NULL,
    UNIQUE (id_palestra, tipo, nome)
);

CREATE TABLE fascia_storica (
    id_palestra bigint NOT NULL REFERENCES palestra(id) ON DELETE CASCADE,
    giorno_settimana smallint NOT NULL CHECK (giorno_settimana BETWEEN 0 AND 6),
    ora_inizio smallint NOT NULL CHECK (ora_inizio BETWEEN 0 AND 23),
    affluenza_media double precision NOT NULL DEFAULT 0 CHECK (affluenza_media >= 0 AND affluenza_media <= 100),
    campioni integer NOT NULL DEFAULT 0 CHECK (campioni >= 0),
    PRIMARY KEY (id_palestra, giorno_settimana, ora_inizio)
);

-- ============================================================================
-- Segnalazioni (TTL 120 min, senza coordinate GPS utente per GDPR RNF-10)
-- ============================================================================

CREATE TABLE segnalazione (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_palestra bigint NOT NULL REFERENCES palestra(id) ON DELETE CASCADE,
    id_utente text NOT NULL REFERENCES profilo_utente(user_id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    ttl_minuti smallint NOT NULL DEFAULT 120 CHECK (ttl_minuti > 0),
    affollamento double precision NOT NULL CHECK (affollamento >= 0 AND affollamento <= 100),
    aerazione smallint CHECK (aerazione IS NULL OR aerazione BETWEEN 1 AND 3),
    igiene smallint CHECK (igiene IS NULL OR igiene BETWEEN 1 AND 3),
    rumore smallint CHECK (rumore IS NULL OR rumore BETWEEN 1 AND 3),
    note text CHECK (note IS NULL OR length(note) <= 500),
    foto_url text,
    utente_trust_score double precision NOT NULL CHECK (utente_trust_score >= 0 AND utente_trust_score <= 1),
    xp_ottenuti integer NOT NULL DEFAULT 0 CHECK (xp_ottenuti >= 0)
);

CREATE TABLE valutazione_micro_area (
    id_segnalazione bigint NOT NULL REFERENCES segnalazione(id) ON DELETE CASCADE,
    id_micro_area bigint NOT NULL REFERENCES micro_area(id) ON DELETE CASCADE,
    stato livello_affollamento NOT NULL,
    note text CHECK (note IS NULL OR length(note) <= 500),
    PRIMARY KEY (id_segnalazione, id_micro_area)
);

-- ============================================================================
-- Indici (FK non coperte da PK/UNIQUE + query critiche RNF-01, RNF-02, RF-11, RF-17)
-- ============================================================================

-- Better Auth
CREATE INDEX idx_session_user_id ON session (user_id);
CREATE INDEX idx_account_user_id ON account (user_id);
CREATE INDEX idx_verification_identifier ON verification (identifier);

-- Gamification
CREATE INDEX idx_utente_badge_id_badge ON utente_badge (id_badge);

-- Ricerca palestre (comune ISTAT e bounding box GPS)
CREATE INDEX idx_palestra_comune ON palestra (comune);
CREATE INDEX idx_palestra_coordinate ON palestra (latitudine, longitudine);

-- Segnalazioni: stato live per palestra (SD-03), rate-limit 30 min (RF-17) e pulizia TTL 120 min (RF-11)
CREATE INDEX idx_segnalazione_palestra_created_at ON segnalazione (id_palestra, created_at DESC);
CREATE INDEX idx_segnalazione_utente_palestra_created_at ON segnalazione (id_utente, id_palestra, created_at DESC);
CREATE INDEX idx_segnalazione_created_at ON segnalazione (created_at);

-- Valutazioni micro-aree (seconda FK non leading nella PK composita)
CREATE INDEX idx_valutazione_micro_area_id_micro_area ON valutazione_micro_area (id_micro_area);
