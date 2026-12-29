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
    id bigint GENERATED ALWAYS AS IDENTITY,
    name character varying(30),
    descrizione character varying(100)
);

CREATE TABLE fasciastorica (
    giornosettimana integer NOT NULL,
    orainizio time without time zone,
    affluenzamedia double precision
);

CREATE TABLE microarea (
    id_palestra bigint NOT NULL,
    nome character varying(30),
    tipo tipomicroarea
);

CREATE TABLE palestra (
    id bigint GENERATED ALWAYS AS IDENTITY,
    nome character varying(30) NOT NULL,
    indirizzo character varying(50) NOT NULL,
    latitudine double precision NOT NULL,
    longitudine double precision NOT NULL
);

CREATE TABLE segnalazione (
    id_palestra bigint NOT NULL,
    "timestamp" timestamp without time zone,
    affollamento double precision
);

CREATE TABLE utenteregistrato (
    id bigint GENERATED ALWAYS AS IDENTITY,
    username character varying(30),
    email character varying(30),
    passwordhash character varying(30)
);

CREATE TABLE valutazionemicroarea (
    stato livelloaffollamento,
    note character varying(100)
);

ALTER TABLE palestra
    ADD CONSTRAINT palestra_pkey PRIMARY KEY (id);

ALTER TABLE microarea
    ADD CONSTRAINT microarea_id_palestra_fkey FOREIGN KEY (id_palestra) REFERENCES palestra(id);

ALTER TABLE segnalazione
    ADD CONSTRAINT segnalazione_id_palestra_fkey FOREIGN KEY (id_palestra) REFERENCES palestra(id);
