--
-- PostgreSQL database dump
--

\restrict LK9RMTs9pihTF6PDCfMw25OvNnR3NzfkrjwVASL4UcwISXmNHY3rcy6DGJXzaL7

-- Dumped from database version 16.16 (Ubuntu 16.16-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.16 (Ubuntu 16.16-0ubuntu0.24.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: livelloaffollamento; Type: TYPE; Schema: public; Owner: nyxifea
--

CREATE TYPE public.livelloaffollamento AS ENUM (
    'LIBERA',
    'POCO_AFFOLLATA',
    'AFFOLLATA',
    'PIENA'
);


ALTER TYPE public.livelloaffollamento OWNER TO nyxifea;

--
-- Name: tipomacroarea; Type: TYPE; Schema: public; Owner: nyxifea
--

CREATE TYPE public.tipomacroarea AS ENUM (
    'SALA_PESI',
    'AREA_CARDIO',
    'SALE_CORSI',
    'SPOGLIATOI'
);


ALTER TYPE public.tipomacroarea OWNER TO nyxifea;

--
-- Name: tipomicroarea; Type: TYPE; Schema: public; Owner: nyxifea
--

CREATE TYPE public.tipomicroarea AS ENUM (
    'Sala_pesi',
    'Area-cardio',
    'Sale-corsi',
    'Spogliatoi'
);


ALTER TYPE public.tipomicroarea OWNER TO nyxifea;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: badge; Type: TABLE; Schema: public; Owner: nyxifea
--

CREATE TABLE public.badge (
    id bigint NOT NULL,
    name character varying(30),
    descrizione character varying(100)
);


ALTER TABLE public.badge OWNER TO nyxifea;

--
-- Name: badge_id_seq; Type: SEQUENCE; Schema: public; Owner: nyxifea
--

CREATE SEQUENCE public.badge_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.badge_id_seq OWNER TO nyxifea;

--
-- Name: badge_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: nyxifea
--

ALTER SEQUENCE public.badge_id_seq OWNED BY public.badge.id;


--
-- Name: fasciastorica; Type: TABLE; Schema: public; Owner: nyxifea
--

CREATE TABLE public.fasciastorica (
    giornosettimana integer NOT NULL,
    orainizio time without time zone,
    affluenzamedia double precision
);


ALTER TABLE public.fasciastorica OWNER TO nyxifea;

--
-- Name: microarea; Type: TABLE; Schema: public; Owner: nyxifea
--

CREATE TABLE public.microarea (
    id_palestra bigint NOT NULL,
    nome character varying(30),
    tipo public.tipomacroarea
);


ALTER TABLE public.microarea OWNER TO nyxifea;

--
-- Name: palestra; Type: TABLE; Schema: public; Owner: nyxifea
--

CREATE TABLE public.palestra (
    id bigint NOT NULL,
    nome character varying(30) NOT NULL,
    indirizzo character varying(50) NOT NULL,
    latitudine double precision NOT NULL,
    longitudine double precision NOT NULL
);


ALTER TABLE public.palestra OWNER TO nyxifea;

--
-- Name: palestra_id_seq; Type: SEQUENCE; Schema: public; Owner: nyxifea
--

CREATE SEQUENCE public.palestra_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.palestra_id_seq OWNER TO nyxifea;

--
-- Name: palestra_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: nyxifea
--

ALTER SEQUENCE public.palestra_id_seq OWNED BY public.palestra.id;


--
-- Name: segnalazione; Type: TABLE; Schema: public; Owner: nyxifea
--

CREATE TABLE public.segnalazione (
    id_palestra bigint NOT NULL,
    "timestamp" timestamp without time zone,
    affollamento double precision
);


ALTER TABLE public.segnalazione OWNER TO nyxifea;

--
-- Name: utenteregistrato; Type: TABLE; Schema: public; Owner: nyxifea
--

CREATE TABLE public.utenteregistrato (
    id bigint NOT NULL,
    username character varying(30),
    email character varying(30),
    passwordhash character varying(30)
);


ALTER TABLE public.utenteregistrato OWNER TO nyxifea;

--
-- Name: utenteregistrato_id_seq; Type: SEQUENCE; Schema: public; Owner: nyxifea
--

CREATE SEQUENCE public.utenteregistrato_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.utenteregistrato_id_seq OWNER TO nyxifea;

--
-- Name: utenteregistrato_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: nyxifea
--

ALTER SEQUENCE public.utenteregistrato_id_seq OWNED BY public.utenteregistrato.id;


--
-- Name: valutazionemicroarea; Type: TABLE; Schema: public; Owner: nyxifea
--

CREATE TABLE public.valutazionemicroarea (
    stato public.livelloaffollamento,
    note character varying(100)
);


ALTER TABLE public.valutazionemicroarea OWNER TO nyxifea;

--
-- Name: badge id; Type: DEFAULT; Schema: public; Owner: nyxifea
--

ALTER TABLE ONLY public.badge ALTER COLUMN id SET DEFAULT nextval('public.badge_id_seq'::regclass);


--
-- Name: palestra id; Type: DEFAULT; Schema: public; Owner: nyxifea
--

ALTER TABLE ONLY public.palestra ALTER COLUMN id SET DEFAULT nextval('public.palestra_id_seq'::regclass);


--
-- Name: utenteregistrato id; Type: DEFAULT; Schema: public; Owner: nyxifea
--

ALTER TABLE ONLY public.utenteregistrato ALTER COLUMN id SET DEFAULT nextval('public.utenteregistrato_id_seq'::regclass);


--
-- Data for Name: badge; Type: TABLE DATA; Schema: public; Owner: nyxifea
--

COPY public.badge (id, name, descrizione) FROM stdin;
\.


--
-- Data for Name: fasciastorica; Type: TABLE DATA; Schema: public; Owner: nyxifea
--

COPY public.fasciastorica (giornosettimana, orainizio, affluenzamedia) FROM stdin;
\.


--
-- Data for Name: microarea; Type: TABLE DATA; Schema: public; Owner: nyxifea
--

COPY public.microarea (id_palestra, nome, tipo) FROM stdin;
\.


--
-- Data for Name: palestra; Type: TABLE DATA; Schema: public; Owner: nyxifea
--

COPY public.palestra (id, nome, indirizzo, latitudine, longitudine) FROM stdin;
\.


--
-- Data for Name: segnalazione; Type: TABLE DATA; Schema: public; Owner: nyxifea
--

COPY public.segnalazione (id_palestra, "timestamp", affollamento) FROM stdin;
\.


--
-- Data for Name: utenteregistrato; Type: TABLE DATA; Schema: public; Owner: nyxifea
--

COPY public.utenteregistrato (id, username, email, passwordhash) FROM stdin;
\.


--
-- Data for Name: valutazionemicroarea; Type: TABLE DATA; Schema: public; Owner: nyxifea
--

COPY public.valutazionemicroarea (stato, note) FROM stdin;
\.


--
-- Name: badge_id_seq; Type: SEQUENCE SET; Schema: public; Owner: nyxifea
--

SELECT pg_catalog.setval('public.badge_id_seq', 1, false);


--
-- Name: palestra_id_seq; Type: SEQUENCE SET; Schema: public; Owner: nyxifea
--

SELECT pg_catalog.setval('public.palestra_id_seq', 1, false);


--
-- Name: utenteregistrato_id_seq; Type: SEQUENCE SET; Schema: public; Owner: nyxifea
--

SELECT pg_catalog.setval('public.utenteregistrato_id_seq', 1, false);


--
-- Name: palestra palestra_pkey; Type: CONSTRAINT; Schema: public; Owner: nyxifea
--

ALTER TABLE ONLY public.palestra
    ADD CONSTRAINT palestra_pkey PRIMARY KEY (id);


--
-- Name: microarea microarea_id_palestra_fkey; Type: FK CONSTRAINT; Schema: public; Owner: nyxifea
--

ALTER TABLE ONLY public.microarea
    ADD CONSTRAINT microarea_id_palestra_fkey FOREIGN KEY (id_palestra) REFERENCES public.palestra(id);


--
-- Name: segnalazione segnalazione_id_palestra_fkey; Type: FK CONSTRAINT; Schema: public; Owner: nyxifea
--

ALTER TABLE ONLY public.segnalazione
    ADD CONSTRAINT segnalazione_id_palestra_fkey FOREIGN KEY (id_palestra) REFERENCES public.palestra(id);


--
-- PostgreSQL database dump complete
--

\unrestrict LK9RMTs9pihTF6PDCfMw25OvNnR3NzfkrjwVASL4UcwISXmNHY3rcy6DGJXzaL7

