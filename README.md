# Gym Report

Web app / PWA universitaria (C2C crowdsourcing) per monitorare e segnalare in tempo reale l'affollamento, lo stato delle micro-aree e il microclima delle palestre.

- **Produzione:** https://gym-report-taupe.vercel.app
- **Stack:** SvelteKit (Svelte 5), Tailwind CSS v4, Drizzle ORM, Better Auth, Leaflet, PostgreSQL + Storage su Supabase, deploy su Vercel
- **Documentazione progetto:** relazione in `docs/relazione_latex/main.tex` e reference UML in `docs/uml/gym_report_architettura_e_reference_uml.md`

> Questo README è un promemoria operativo per il team con i comandi utili di sviluppo, database, test e manutenzione.

---

## Setup iniziale

```bash
npm install
cp .env.example .env
```

Compila `.env` con le credenziali Supabase/Auth (vedi sezione [Variabili d'ambiente](#variabili-dambiente)), poi avvia in locale:

```bash
npm run dev -- --open
```

---

## Comandi npm utili

### Sviluppo e build

```bash
npm run dev        # Avvia il server di sviluppo locale (http://localhost:5173)
npm run build      # Build di produzione
npm run preview    # Anteprima locale della build di produzione
```

### Test, controllo tipi e lint

```bash
npm run test          # Esegue tutta la suite Vitest una volta (--run)
npm run test:unit     # Vitest in watch mode durante lo sviluppo
npm run check         # svelte-kit sync + svelte-check (TypeScript / Svelte)
npm run check:watch   # svelte-check in watch mode
npm run lint          # Verifica formattazione Prettier + regole ESLint
npm run format        # Formatta automaticamente tutti i file con Prettier
```

Check completo consigliato prima di ogni push:

```bash
npm run test && npm run check && npm run lint
```

### Database (Drizzle ORM / Supabase) e Better Auth

```bash
npm run db:generate     # Genera una nuova migrazione SQL in drizzle/ dallo schema Drizzle
npm run db:migrate      # Applica le migrazioni SQL al DB (usa DIRECT_URL)
npm run db:push         # Allinea direttamente lo schema sul DB senza creare file di migrazione
npm run db:studio       # Apre Drizzle Studio per ispezionare/modificare le tabelle via browser
npm run db:seed         # Inserisce/sincronizza i 4 badge di gamification (idempotente)
npm run auth:schema     # Rigenera src/lib/server/db/auth.schema.ts dalla config Better Auth
```

---

## Aggiungere palestre da OpenStreetMap

Lo script `src/lib/server/db/import-osm-gyms.ts` importa le palestre reali da OpenStreetMap (Overpass API) per uno o più comuni italiani, senza creare duplicati e aggiungendo automaticamente le 4 micro-aree di default (`Sala pesi`, `Area cardio`, `Sale corsi`, `Spogliatoi`).

Anteprima senza scrivere sul database (`--dry-run`):

```bash
npm run db:import-gyms -- Milano --dry-run
```

Import reale di un singolo comune:

```bash
npm run db:import-gyms -- Milano
```

Import di più comuni insieme:

```bash
npm run db:import-gyms -- Taranto Lecce Brindisi Foggia
```

In caso di comuni omonimi in province diverse, lo script avvisa e consente di passare direttamente il codice ISTAT (es. `072006` per Bari):

```bash
npm run db:import-gyms -- 072006
```

---

## Pulizia automatica segnalazioni (TTL 120 min)

Le segnalazioni scadono dopo 120 minuti (`RF-11` / `UC-11`). In produzione la pulizia gira automaticamente ogni 15 minuti via Supabase (`pg_cron` + `pg_net`), con fallback giornaliero configurato in `vercel.json` (`03:00 UTC`).

Per invocare manualmente l'endpoint (in locale o in produzione):

```bash
curl -X POST http://localhost:5173/api/cron/cleanup-segnalazioni \
  -H "Authorization: Bearer <CRON_SECRET>"
```

```bash
curl -X POST https://gym-report-taupe.vercel.app/api/cron/cleanup-segnalazioni \
  -H "Authorization: Bearer <CRON_SECRET>"
```

---

## Variabili d'ambiente

Riferimento completo in `.env.example`:

| Variabile                 | Dove serve      | Note                                                                       |
| ------------------------- | --------------- | -------------------------------------------------------------------------- |
| `DATABASE_URL`            | Locale + Vercel | Supabase **Transaction Pooler** (porta `6543`, `prepare: false`)           |
| `DIRECT_URL`              | Solo CLI locale | Supabase **Session Pooler** (porta `5432`) per migrazioni/seed/import      |
| `ORIGIN`                  | Locale + Vercel | `http://localhost:5173` in locale, URL produzione su Vercel                |
| `BETTER_AUTH_SECRET`      | Locale + Vercel | Segreto random (generabile con `openssl rand -base64 32`)                  |
| `SUPABASE_URL`            | Locale + Vercel | URL del progetto Supabase (`https://<ref>.supabase.co`)                    |
| `SUPABASE_SECRET_KEY`     | Locale + Vercel | Chiave server-only (`sb_secret_...`) per upload/eliminazione foto          |
| `SUPABASE_STORAGE_BUCKET` | Locale + Vercel | Bucket pubblico foto (default `segnalazioni`, limite 4 MB, JPEG/PNG/WebP)  |
| `CRON_SECRET`             | Locale + Vercel | Token Bearer per `/api/cron/cleanup-segnalazioni` (`openssl rand -hex 32`) |

---

## Costanti di dominio principali

Per riferimento rapido (definite in `src/lib/domain/constants.ts`):

- **Geofencing:** Haversine, raggio massimo `100 m`
- **TTL segnalazioni:** `120 min` · **Emivita decadimento:** `30 min`
- **Rate limit anti-spam:** `1` segnalazione ogni `30 min` per utente/palestra
- **Gamification:** `10 XP` base (fino a `25 XP` / `2.5×` con dettagli), `100 XP` per livello, Trust Score iniziale `0.50` (`α = 0.85`)
