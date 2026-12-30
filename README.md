# Gym Report

#### Come aggiungere altre palestre da OpenStreetMap

Grazie allo script `import-osm-gyms.ts`, espandere il database ad altri comuni italiani richiede un solo comando dal terminale del progetto:

Anteprima senza scrivere sul DB (--dry-run):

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

Se ci sono comuni con lo stesso nome in province diverse lo script ti avvisa e ti permette di passare direttamente il codice ISTAT (es. npm run db:import-gyms -- 072006).

Lo script non crea duplicati e aggiunge sempre le 4 micro-aree di default a ogni nuova palestra.
