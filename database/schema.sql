CREATE TYPE livelloaffollamento AS ENUM (
    'LIBERA',
    'POCO_AFFOLLATA',
    'AFFOLLATA',
    'PIENA'
);

CREATE TYPE tipomicroarea AS ENUM (
    'SALA_PESI',
    'AREA_CARDIO',
    'SALE_CORSI',
    'SPOGLIATOI'
);

CREATE TABLE badge (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name character varying(30),
    descrizione character varying(100)
);

CREATE TABLE fasciastorica (
    id_palestra bigint NOT NULL,
    giornosettimana integer NOT NULL,
    orainizio time without time zone NOT NULL,
    affluenzamedia double precision,
    PRIMARY KEY (id_palestra, giornosettimana, orainizio)
);

CREATE TABLE microarea (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_palestra bigint NOT NULL,
    nome character varying(30),
    tipo tipomicroarea
);

CREATE TABLE palestra (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome character varying(30) NOT NULL,
    indirizzo character varying(50) NOT NULL,
    latitudine double precision NOT NULL,
    longitudine double precision NOT NULL
);

CREATE TABLE segnalazione (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_palestra bigint NOT NULL,
    id_utente text NOT NULL,
    "timestamp" timestamp without time zone,
    affollamento double precision
);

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

CREATE TABLE profilo_utente (
    user_id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
    username text NOT NULL UNIQUE
);

CREATE TABLE valutazionemicroarea (
    id_segnalazione bigint NOT NULL,
    id_microarea bigint NOT NULL,
    stato livelloaffollamento,
    note character varying(100),
    PRIMARY KEY (id_segnalazione, id_microarea)
);

ALTER TABLE fasciastorica
    ADD CONSTRAINT fasciastorica_id_palestra_fkey FOREIGN KEY (id_palestra) REFERENCES palestra(id);

ALTER TABLE microarea
    ADD CONSTRAINT microarea_id_palestra_fkey FOREIGN KEY (id_palestra) REFERENCES palestra(id);

ALTER TABLE segnalazione
    ADD CONSTRAINT segnalazione_id_palestra_fkey FOREIGN KEY (id_palestra) REFERENCES palestra(id);

ALTER TABLE segnalazione
    ADD CONSTRAINT segnalazione_id_utente_fkey FOREIGN KEY (id_utente) REFERENCES profilo_utente(user_id);

ALTER TABLE valutazionemicroarea
    ADD CONSTRAINT valutazionemicroarea_id_segnalazione_fkey FOREIGN KEY (id_segnalazione) REFERENCES segnalazione(id);

ALTER TABLE valutazionemicroarea
    ADD CONSTRAINT valutazionemicroarea_id_microarea_fkey FOREIGN KEY (id_microarea) REFERENCES microarea(id);
