CREATE TYPE "public"."livello_affollamento" AS ENUM('LIBERA', 'POCO_AFFOLLATA', 'AFFOLLATA', 'PIENA');--> statement-breakpoint
CREATE TYPE "public"."tipo_micro_area" AS ENUM('SALA_PESI', 'AREA_CARDIO', 'SALE_CORSI', 'SPOGLIATOI');--> statement-breakpoint
CREATE TABLE "badge" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "badge_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"codice" text NOT NULL,
	"nome" text NOT NULL,
	"descrizione" text NOT NULL,
	"icona" text DEFAULT 'check' NOT NULL,
	"soglia_xp" integer,
	"soglia_streak" integer,
	"soglia_segnalazioni" integer,
	CONSTRAINT "badge_codice_unique" UNIQUE("codice"),
	CONSTRAINT "badge_nome_unique" UNIQUE("nome"),
	CONSTRAINT "badge_icona_check" CHECK ("badge"."icona" IN ('check', 'flag', 'flame', 'shield', 'bolt')),
	CONSTRAINT "badge_soglia_xp_check" CHECK ("badge"."soglia_xp" IS NULL OR "badge"."soglia_xp" > 0),
	CONSTRAINT "badge_soglia_streak_check" CHECK ("badge"."soglia_streak" IS NULL OR "badge"."soglia_streak" > 0),
	CONSTRAINT "badge_soglia_segnalazioni_check" CHECK ("badge"."soglia_segnalazioni" IS NULL OR "badge"."soglia_segnalazioni" > 0),
	CONSTRAINT "badge_almeno_una_soglia_check" CHECK ("badge"."soglia_xp" IS NOT NULL OR "badge"."soglia_streak" IS NOT NULL OR "badge"."soglia_segnalazioni" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "badge" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "fascia_storica" (
	"id_palestra" bigint NOT NULL,
	"giorno_settimana" smallint NOT NULL,
	"ora_inizio" smallint NOT NULL,
	"affluenza_media" double precision DEFAULT 0 NOT NULL,
	"campioni" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "fascia_storica_id_palestra_giorno_settimana_ora_inizio_pk" PRIMARY KEY("id_palestra","giorno_settimana","ora_inizio"),
	CONSTRAINT "fascia_storica_giorno_check" CHECK ("fascia_storica"."giorno_settimana" BETWEEN 0 AND 6),
	CONSTRAINT "fascia_storica_ora_check" CHECK ("fascia_storica"."ora_inizio" BETWEEN 0 AND 23),
	CONSTRAINT "fascia_storica_affluenza_check" CHECK ("fascia_storica"."affluenza_media" >= 0 AND "fascia_storica"."affluenza_media" <= 100),
	CONSTRAINT "fascia_storica_campioni_check" CHECK ("fascia_storica"."campioni" >= 0)
);
--> statement-breakpoint
ALTER TABLE "fascia_storica" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "micro_area" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "micro_area_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"id_palestra" bigint NOT NULL,
	"nome" text NOT NULL,
	"tipo" "tipo_micro_area" NOT NULL,
	CONSTRAINT "uq_micro_area_palestra_tipo_nome" UNIQUE("id_palestra","tipo","nome")
);
--> statement-breakpoint
ALTER TABLE "micro_area" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "palestra" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "palestra_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"nome" text NOT NULL,
	"indirizzo" text NOT NULL,
	"comune" text NOT NULL,
	"codice_comune" text,
	"regione" text,
	"latitudine" double precision NOT NULL,
	"longitudine" double precision NOT NULL,
	"sito_ufficiale" text,
	"indice_affollamento" double precision,
	"livello_attuale" "livello_affollamento",
	"ultimo_aggiornamento" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "palestra_latitudine_check" CHECK ("palestra"."latitudine" BETWEEN -90 AND 90),
	CONSTRAINT "palestra_longitudine_check" CHECK ("palestra"."longitudine" BETWEEN -180 AND 180),
	CONSTRAINT "palestra_indice_affollamento_check" CHECK ("palestra"."indice_affollamento" IS NULL OR ("palestra"."indice_affollamento" >= 0 AND "palestra"."indice_affollamento" <= 100))
);
--> statement-breakpoint
ALTER TABLE "palestra" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "profilo_utente" (
	"user_id" text PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"trust_score" double precision DEFAULT 0.5 NOT NULL,
	"punti_xp" integer DEFAULT 0 NOT NULL,
	"livello" integer DEFAULT 1 NOT NULL,
	"streak_settimanale" integer DEFAULT 0 NOT NULL,
	"segnalazioni_settimana" integer DEFAULT 0 NOT NULL,
	"segnalazioni_totali" integer DEFAULT 0 NOT NULL,
	"ultima_settimana_attiva" date,
	"notifiche_attive" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profilo_utente_username_unique" UNIQUE("username"),
	CONSTRAINT "profilo_utente_username_length_check" CHECK (length("profilo_utente"."username") BETWEEN 3 AND 30 AND "profilo_utente"."username" = btrim("profilo_utente"."username")),
	CONSTRAINT "profilo_utente_trust_score_check" CHECK ("profilo_utente"."trust_score" >= 0 AND "profilo_utente"."trust_score" <= 1),
	CONSTRAINT "profilo_utente_punti_xp_check" CHECK ("profilo_utente"."punti_xp" >= 0),
	CONSTRAINT "profilo_utente_livello_check" CHECK ("profilo_utente"."livello" >= 1),
	CONSTRAINT "profilo_utente_streak_check" CHECK ("profilo_utente"."streak_settimanale" >= 0),
	CONSTRAINT "profilo_utente_segnalazioni_settimana_check" CHECK ("profilo_utente"."segnalazioni_settimana" >= 0),
	CONSTRAINT "profilo_utente_segnalazioni_totali_check" CHECK ("profilo_utente"."segnalazioni_totali" >= 0)
);
--> statement-breakpoint
ALTER TABLE "profilo_utente" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "segnalazione" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "segnalazione_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"id_palestra" bigint NOT NULL,
	"id_utente" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ttl_minuti" smallint DEFAULT 120 NOT NULL,
	"affollamento" double precision NOT NULL,
	"aerazione" smallint,
	"igiene" smallint,
	"rumore" smallint,
	"note" text,
	"foto_url" text,
	"utente_trust_score" double precision NOT NULL,
	"xp_ottenuti" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "segnalazione_ttl_check" CHECK ("segnalazione"."ttl_minuti" > 0),
	CONSTRAINT "segnalazione_affollamento_check" CHECK ("segnalazione"."affollamento" >= 0 AND "segnalazione"."affollamento" <= 100),
	CONSTRAINT "segnalazione_aerazione_check" CHECK ("segnalazione"."aerazione" IS NULL OR "segnalazione"."aerazione" BETWEEN 1 AND 3),
	CONSTRAINT "segnalazione_igiene_check" CHECK ("segnalazione"."igiene" IS NULL OR "segnalazione"."igiene" BETWEEN 1 AND 3),
	CONSTRAINT "segnalazione_rumore_check" CHECK ("segnalazione"."rumore" IS NULL OR "segnalazione"."rumore" BETWEEN 1 AND 3),
	CONSTRAINT "segnalazione_note_length_check" CHECK ("segnalazione"."note" IS NULL OR length("segnalazione"."note") <= 500),
	CONSTRAINT "segnalazione_trust_score_check" CHECK ("segnalazione"."utente_trust_score" >= 0 AND "segnalazione"."utente_trust_score" <= 1),
	CONSTRAINT "segnalazione_xp_check" CHECK ("segnalazione"."xp_ottenuti" >= 0)
);
--> statement-breakpoint
ALTER TABLE "segnalazione" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "utente_badge" (
	"id_utente" text NOT NULL,
	"id_badge" bigint NOT NULL,
	"sbloccato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "utente_badge_id_utente_id_badge_pk" PRIMARY KEY("id_utente","id_badge")
);
--> statement-breakpoint
ALTER TABLE "utente_badge" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "valutazione_micro_area" (
	"id_segnalazione" bigint NOT NULL,
	"id_micro_area" bigint NOT NULL,
	"stato" "livello_affollamento" NOT NULL,
	"note" text,
	CONSTRAINT "valutazione_micro_area_id_segnalazione_id_micro_area_pk" PRIMARY KEY("id_segnalazione","id_micro_area"),
	CONSTRAINT "valutazione_micro_area_note_length_check" CHECK ("valutazione_micro_area"."note" IS NULL OR length("valutazione_micro_area"."note") <= 500)
);
--> statement-breakpoint
ALTER TABLE "valutazione_micro_area" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "session" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "user" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "verification" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fascia_storica" ADD CONSTRAINT "fascia_storica_id_palestra_palestra_id_fk" FOREIGN KEY ("id_palestra") REFERENCES "public"."palestra"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "micro_area" ADD CONSTRAINT "micro_area_id_palestra_palestra_id_fk" FOREIGN KEY ("id_palestra") REFERENCES "public"."palestra"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profilo_utente" ADD CONSTRAINT "profilo_utente_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "segnalazione" ADD CONSTRAINT "segnalazione_id_palestra_palestra_id_fk" FOREIGN KEY ("id_palestra") REFERENCES "public"."palestra"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "segnalazione" ADD CONSTRAINT "segnalazione_id_utente_profilo_utente_user_id_fk" FOREIGN KEY ("id_utente") REFERENCES "public"."profilo_utente"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "utente_badge" ADD CONSTRAINT "utente_badge_id_utente_profilo_utente_user_id_fk" FOREIGN KEY ("id_utente") REFERENCES "public"."profilo_utente"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "utente_badge" ADD CONSTRAINT "utente_badge_id_badge_badge_id_fk" FOREIGN KEY ("id_badge") REFERENCES "public"."badge"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "valutazione_micro_area" ADD CONSTRAINT "valutazione_micro_area_id_segnalazione_segnalazione_id_fk" FOREIGN KEY ("id_segnalazione") REFERENCES "public"."segnalazione"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "valutazione_micro_area" ADD CONSTRAINT "valutazione_micro_area_id_micro_area_micro_area_id_fk" FOREIGN KEY ("id_micro_area") REFERENCES "public"."micro_area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_palestra_comune" ON "palestra" USING btree ("comune");--> statement-breakpoint
CREATE INDEX "idx_palestra_coordinate" ON "palestra" USING btree ("latitudine","longitudine");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_profilo_utente_username_lower" ON "profilo_utente" USING btree (lower("username"));--> statement-breakpoint
CREATE INDEX "idx_segnalazione_palestra_created_at" ON "segnalazione" USING btree ("id_palestra","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_segnalazione_utente_palestra_created_at" ON "segnalazione" USING btree ("id_utente","id_palestra","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_segnalazione_created_at" ON "segnalazione" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_utente_badge_id_badge" ON "utente_badge" USING btree ("id_badge");--> statement-breakpoint
CREATE INDEX "idx_valutazione_micro_area_id_micro_area" ON "valutazione_micro_area" USING btree ("id_micro_area");--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");