# Gym Report — Specifiche Architetturali e Reference UML

Questo documento è la reference tecnica strutturata estratta dai diagrammi UML di progetto (`draw.io`) per lo sviluppo della web app **Gym Report** (PWA per il monitoraggio e la segnalazione in tempo reale dell'affollamento e dello stato delle palestre).

È ottimizzato per essere letto sia da sviluppatori umani sia da agenti AI come contesto architetturale.

---

## 1. Costanti di Dominio e Regole di Business

Queste regole sono codificate nei diagrammi e devono essere rispettate nell'implementazione:

* **Geofencing (`ServizioGeofencing`):**
  * Calcolo distanza tramite formula di **Haversine** (`raggioTerra = 6371000.0` m).
  * Soglia massima per inviare una segnalazione: **`100.0` metri** (`sogliaMetri = 100.0`).
  * Se il GPS è negato/assente, l'utente può comunque consultare i dati ma non inviare segnalazioni (**RNF-05**).
* **Validità e Aggregazione Segnalazioni (`Segnalazione`, `ServizioAffollamento`):**
  * **TTL (Time-To-Live):** `120` minuti (`ttlMinuti = 120`). Oltre questa soglia la segnalazione è considerata scaduta e rimossa dallo scheduler (**UC-11**).
  * **Assenza dati recenti:** se non ci sono segnalazioni valide negli ultimi 120 minuti, mostrare apposito avviso (**RF-12**).
  * **Decadimento temporale:** emivita di `30` minuti (`emivitaMinuti = 30`) per il calcolo del peso temporale nell'indice aggregato.
* **Rate Limiting (`ControllerSegnalazioni`):**
  * Un utente non può inviare più segnalazioni per la stessa palestra prima che siano trascorsi **30 minuti** dall'ultima.
* **Moderazione (`IServizioModerazione`):**
  * Attivata opzionalmente solo se la segnalazione contiene `foto != null` oppure `note != null` (**UC-08**).
* **Gamification e Trust Score (`MotoreGamification`, `UtenteRegistrato`):**
  * Nuovi utenti iniziano con: `trustScore = 0.5`, `puntiXP = 0`, `livello = 1`, `streakSettimanale = 0`, `segnalazioniSettimana = 0`.
  * Parametri motore: `alfaInerzia = 0.85`, `xpBase = 10`, `moltiplicatoreBonus` (variabile in base alla completezza della segnalazione).

---

## 2. Casi d'Uso (Use Case Diagram)

### Attori
* **Visitatore:** può cercare palestre (`UC-01`), consultarne lo stato (`UC-02`, estendibile con storico `UC-03`) e registrarsi (`UC-04`).
* **Utente Registrato** *(eredita da Visitatore)*: può autenticarsi (`UC-05`), inviare segnalazioni (`UC-06`), consultare il profilo gamification (`UC-09`) ed eliminare l'account (`UC-10`).
* **Attori di Sistema / Esterni:** `Modulo GPS` (`UC-01`, `UC-07`), `Servizio Moderazione` (`UC-08`), `Scheduler di Sistema` (`UC-11`).

```mermaid
flowchart LR
  subgraph ACT_L["Attori Primari"]
    direction TB
    V["Visitatore"]
    UR["Utente Registrato"]
  end

  subgraph GR["Gym Report"]
    direction TB
    UC01(["UC-01 Cerca palestra"])
    UC02(["UC-02 Consulta stato palestra"])
    UC03(["UC-03 Consulta storico affluenza"])
    UC04(["UC-04 Registra account"])
    UC05(["UC-05 Autenticati"])
    UC06(["UC-06 Invia segnalazione"])
    UC07(["UC-07 Valida geofencing"])
    UC08(["UC-08 Modera contenuti della segnalazione"])
    UC09(["UC-09 Consulta profilo gamification"])
    UC10(["UC-10 Elimina account"])
    UC11(["UC-11 Rimuovi segnalazioni scadute"])
  end

  subgraph ACT_R["Attori Secondari / Esterni"]
    direction TB
    GPS["Modulo GPS"]
    MOD["Servizio Moderazione"]
    SCH["Scheduler di Sistema"]
  end

  UR -. "generalizzazione ▷" .-> V

  V --- UC01
  V --- UC02
  V --- UC04
  UR --- UC05
  UR --- UC06
  UR --- UC09
  UR --- UC10
  UC01 --- GPS
  UC07 --- GPS
  UC08 --- MOD
  UC11 --- SCH

  UC06 -. "<<include>>" .-> UC05
  UC09 -. "<<include>>" .-> UC05
  UC10 -. "<<include>>" .-> UC05
  UC06 -. "<<include>>" .-> UC07

  UC03 -. "<<extend>> [richiesta storico]" .-> UC02
  UC08 -. "<<extend>> [foto o note allegate]" .-> UC06
```

---

## 3. Architettura e Diagramma delle Classi

Il sistema è strutturato in 3 namespace/layer principali:
1. **`Presentation`**: interfaccia PWA (`WebAppPWA`) e astrazione GPS client-side (`IModuloGPS`).
2. **`ServiceController`**: controller applicativi (`ControllerAuth`, `ControllerPalestre`, `ControllerSegnalazioni`), servizi di dominio (`ServizioGeofencing`, `ServizioAffollamento`, `MotoreGamification`), interfacce esterne (`IServizioModerazione`) e DTO di risposta (`EsitoSegnalazione`, `EsitoRicompense`).
3. **`Model`**: entità di dominio, value object ed enumerazioni.

```mermaid
classDiagram
    direction TB

    namespace Presentation {
        class WebAppPWA {
            + cercaPalestra(filtro: String): void
            + selezionaPalestra(idPalestra: String): void
            + selezionaInviaReport(p: Palestra): void
            + compilaEInvia(c: Float, microAree: List~ValutazioneMicroArea~, clima: ParametriMicroclima, foto: Byte[]): void
            + apriStoricoOrario(): void
            + inserisciDatiRegistrazione(email: String, username: String, pwd: String): void
            + richiediEliminazioneAccount(): void
            + confermaEliminazione(): void
        }

        class IModuloGPS {
            <<interface>>
            + richiediCoordinate(): CoordinateGPS
        }
    }

    namespace ServiceController {
        class ControllerAuth {
            - generaHashPassword(pwd: String): String
            - eliminaDatiAssociati(idUtente: String): void
            - invalidaSessione(idUtente: String): void
            + registra(email: String, username: String, pwd: String): UtenteRegistrato
            + autentica(email: String, pwd: String): Boolean
            + eliminaAccount(idUtente: String): Boolean
        }

        class ControllerPalestre {
            + cercaPalestre(filtro: String, lat: Double [0..1], lon: Double [0..1]): List~Palestra~
            + ottieniDettaglioPalestra(idPalestra: String): Palestra
            + ottieniStorico(idPalestra: String): List~FasciaStorica~
        }

        class ControllerSegnalazioni {
            - verificaRateLimit(u: UtenteRegistrato, p: Palestra): Boolean
            + inviaSegnalazione(u: UtenteRegistrato, p: Palestra, latU: Double, lonU: Double, c: Float, microAree: List~ValutazioneMicroArea~, clima: ParametriMicroclima, foto: Byte[]): EsitoSegnalazione
            + rimuoviSegnalazioniScadute(ora: DateTime): void
        }

        class ServizioGeofencing {
            - raggioTerra: Double = 6371000.0
            - sogliaMetri: Double = 100.0
            + calcolaDistanzaHaversine(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double
            + verificaProssimita(latU: Double, lonU: Double, p: Palestra): Boolean
        }

        class ServizioAffollamento {
            - emivitaMinuti: Integer = 30
            + calcolaPesoTemporale(t0: DateTime, t: DateTime): Float
            + calcolaIndiceAggregato(segnalazioni: List~Segnalazione~, ora: DateTime): Float
            + mappaLivello(cAgg: Float): LivelloAffollamento
        }

        class MotoreGamification {
            - alfaInerzia: Float = 0.85
            - xpBase: Integer = 10
            - moltiplicatoreBonus: Float
            + calcolaXP(s: Segnalazione): Integer
            + calcolaNuovoTrustScore(sPrecedente: Float, cUtente: Float, cAgg: Float): Float
            + elaboraRicompense(u: UtenteRegistrato, s: Segnalazione, cAgg: Float): EsitoRicompense
        }

        class IServizioModerazione {
            <<interface>>
            + verificaContenuto(foto: Byte[], note: String): Boolean
        }

        class EsitoSegnalazione {
            - successo: Boolean
            - messaggio: String
            - indiceAggregato: Float [0..1]
            - xpOttenuti: Integer = 0
            - nuoviBadge: Badge [0..*]
        }

        class EsitoRicompense {
            - xpOttenuti: Integer = 0
            - nuoviBadge: Badge [0..*]
        }
    }

    namespace Model {
        class LivelloAffollamento {
            <<enumeration>>
            LIBERA
            POCO_AFFOLLATA
            AFFOLLATA
            PIENA
        }

        class TipoMicroArea {
            <<enumeration>>
            SALA_PESI
            AREA_CARDIO
            SALE_CORSI
            SPOGLIATOI
        }

        class CoordinateGPS {
            - latitudine: Double
            - longitudine: Double
        }

        class UtenteRegistrato {
            - id: String
            - username: String
            - email: String
            - passwordHash: String
            - trustScore: Float = 0.5
            - puntiXP: Integer = 0
            - livello: Integer = 1
            - streakSettimanale: Integer = 0
            - segnalazioniSettimana: Integer = 0
            + verificaPassword(pwd: String): Boolean
            + aggiornaTrustScore(valore: Float): void
            + aggiungiXP(xp: Integer): void
            + aggiornaLivello(): void
            + aggiornaStreak(): void
            + assegnaBadge(b: Badge): void
        }

        class Badge {
            - id: String
            - nome: String
            - descrizione: String
            - sogliaXP: Integer [0..1]
            - sogliaStreak: Integer [0..1]
            + isSbloccabile(u: UtenteRegistrato): Boolean
        }

        class Palestra {
            - id: String
            - nome: String
            - indirizzo: String
            - latitudine: Double
            - longitudine: Double
            - indiceAffollamento: Float [0..1]
            - livelloAttuale: LivelloAffollamento [0..1]
            + getLatitudine(): Double
            + getLongitudine(): Double
            + aggiornaStato(indice: Float, livello: LivelloAffollamento): void
            + getSegnalazioniValide(ora: DateTime): List~Segnalazione~
        }

        class MicroArea {
            - id: String
            - nome: String
            - tipo: TipoMicroArea
            + getNome(): String
        }

        class Segnalazione {
            - id: String
            - timestamp: DateTime
            - affollamento: Float
            - fotoUrl: String [0..1]
            - ttlMinuti: Integer = 120
            + isScaduta(ora: DateTime): Boolean
            + isCompleta(): Boolean
            + haFoto(): Boolean
        }

        class ValutazioneMicroArea {
            - stato: LivelloAffollamento
            - note: String [0..1]
        }

        class ParametriMicroclima {
            - aerazione: Integer
            - igiene: Integer
            - rumore: Integer
        }

        class FasciaStorica {
            - giornoSettimana: Integer
            - oraInizio: Integer
            - affluenzaMedia: Float
            - campioni: Integer = 0
            + aggiornaMedia(valore: Float): void
        }
    }

    UtenteRegistrato "1" -- "0..*" Segnalazione : invia
    UtenteRegistrato "0..*" -- "0..*" Badge : sblocca
    Palestra "1" -- "0..*" Segnalazione : riceve
    Palestra "1" *-- "1..*" MicroArea : contiene
    Palestra "1" *-- "0..*" FasciaStorica : possiede storico
    Segnalazione "1" *-- "0..*" ValutazioneMicroArea : dettaglia
    Segnalazione "1" *-- "0..1" ParametriMicroclima : include clima
    ValutazioneMicroArea "0..*" -- "1" MicroArea : riguarda

    WebAppPWA ..> ControllerAuth : use
    WebAppPWA ..> ControllerPalestre : use
    WebAppPWA ..> ControllerSegnalazioni : use
    WebAppPWA ..> IModuloGPS : use
    IModuloGPS ..> CoordinateGPS : use
    ControllerAuth ..> UtenteRegistrato : use
    ControllerPalestre ..> Palestra : use
    ControllerPalestre ..> ServizioAffollamento : use
    ControllerSegnalazioni ..> ServizioGeofencing : use
    ControllerSegnalazioni ..> ServizioAffollamento : use
    ControllerSegnalazioni ..> MotoreGamification : use
    ControllerSegnalazioni ..> IServizioModerazione : use
    ControllerSegnalazioni ..> EsitoSegnalazione : use
    ControllerSegnalazioni ..> Palestra : use
    ControllerSegnalazioni ..> Segnalazione : use
    ControllerSegnalazioni ..> FasciaStorica : use
    MotoreGamification ..> EsitoRicompense : use
    MotoreGamification ..> UtenteRegistrato : use
    MotoreGamification ..> Segnalazione : use
    MotoreGamification ..> Badge : use
```

---

## 4. Diagrammi di Sequenza (Flussi Principali)

### SD-01: Invia Segnalazione
Flusso completo di invio report con controlli in cascata: Autenticazione -> GPS -> Rate Limit (30 min) -> Geofencing (100m) -> Moderazione (opzionale) -> Salvataggio e ricalcolo stato/storico -> Gamification (`SD-02`).

```mermaid
sequenceDiagram
    actor Utente as Utente Registrato
    participant WebApp as :WebAppPWA
    participant GPS as :IModuloGPS
    participant Ctrl as :ControllerSegnalazioni
    participant Geo as :ServizioGeofencing
    participant Mod as :IServizioModerazione
    participant Segn as s:Segnalazione
    participant Aff as :ServizioAffollamento
    participant Pal as p:Palestra
    participant Stor as f:FasciaStorica

    Note over Utente,Ctrl: ref — Autenticati
    Utente->>WebApp: selezionaInviaReport(p)
    activate WebApp
    WebApp->>GPS: richiediCoordinate()

    alt GPS negato o assente
        GPS-->>WebApp: erroreGPS
        WebApp-->>Utente: avviso: solo consultazione (RNF-05)
    else GPS disponibile
        GPS-->>WebApp: coord(latU, lonU)
        Utente->>WebApp: compilaEInvia(c, microAree, clima, foto)
        WebApp->>+Ctrl: inviaSegnalazione(u, p, latU, lonU, c, microAree, clima, foto)
        Ctrl->>Ctrl: verificaRateLimit(u, p)

        alt rateLimitOk == false
            Ctrl-->>WebApp: esito(false, attendere 30 min)
            WebApp-->>Utente: errore: rate-limit violato
        else else
            Ctrl->>+Geo: verificaProssimita(latU, lonU, p)
            Geo->>+Pal: getLatitudine()
            Pal-->>-Geo: latP
            Geo->>+Pal: getLongitudine()
            Pal-->>-Geo: lonP
            Geo->>Geo: calcolaDistanzaHaversine(latU, lonU, latP, lonP)
            Geo-->>-Ctrl: esitoGeo (d <= 100m)

            alt esitoGeo == false
                Ctrl-->>WebApp: esito(false, fuori raggio 100m)
                WebApp-->>Utente: errore: fuori raggio 100m
            else else
                opt foto != null o note != null
                    Ctrl->>+Mod: verificaContenuto(foto, note)
                    Mod-->>-Ctrl: contenutoIdoneo
                end

                alt contenutoIdoneo == false
                    Ctrl-->>WebApp: esito(false, contenuto non consentito)
                    WebApp-->>Utente: errore: moderazione fallita
                else else
                    Ctrl-->>Segn: «create»(u, p, c, microAree, clima, fotoUrl, ora)
                    Ctrl->>+Pal: getSegnalazioniValide(ora)
                    Pal-->>-Ctrl: listaSegnalazioni
                    Ctrl->>+Aff: calcolaIndiceAggregato(listaSegnalazioni, ora)
                    Aff-->>-Ctrl: cAgg
                    Ctrl->>+Aff: mappaLivello(cAgg)
                    Aff-->>-Ctrl: livello
                    Ctrl->>Pal: aggiornaStato(cAgg, livello)
                    Ctrl->>Stor: aggiornaMedia(c)
                    Note over Ctrl: ref — SD-02 Aggiorna Trust Score e Gamification
                    Ctrl-->>WebApp: esitoSegnalazione
                    WebApp-->>Utente: conferma e ricompense
                end
            end
        end
        deactivate Ctrl
    end
    deactivate WebApp
```

### SD-02: Aggiorna Trust Score e Gamification
Sotto-flusso invocato al termine di `SD-01` per calcolare XP, aggiornare il Trust Score, il livello, la streak settimanale e verificare lo sblocco di nuovi badge.

```mermaid
sequenceDiagram
    participant Ctrl as :ControllerSegnalazioni
    participant Gam as :MotoreGamification
    participant Segn as s:Segnalazione
    participant Ut as u:UtenteRegistrato
    participant Bdg as b:Badge

    Ctrl->>+Gam: elaboraRicompense(u, s, cAgg)
    Gam->>+Segn: isCompleta()
    Segn-->>-Gam: completa
    Gam->>Gam: calcolaXP(s)
    Gam->>Gam: calcolaNuovoTrustScore(sPrecedente, cUtente, cAgg)
    Gam->>Ut: aggiornaTrustScore(nuovoS)
    Gam->>Ut: aggiungiXP(xp)
    Gam->>Ut: aggiornaLivello()
    Gam->>Ut: aggiornaStreak()

    loop per ogni b in badgeDisponibili
        Gam->>+Bdg: isSbloccabile(u)
        Bdg-->>-Gam: sbloccabile
        opt sbloccabile == true
            Gam->>Ut: assegnaBadge(b)
        end
    end

    Gam-->>-Ctrl: esitoRicompense
```

### SD-03: Consulta Palestra
Ricerca (con geolocalizzazione opzionale), visualizzazione stato in tempo reale (calcolato dinamicamente sulle segnalazioni valide degli ultimi 120 min) e consultazione opzionale dello storico orario (**RF-10**).

```mermaid
sequenceDiagram
    actor Vis as Visitatore
    participant WebApp as :WebAppPWA
    participant GPS as :IModuloGPS
    participant Ctrl as :ControllerPalestre
    participant Pal as p:Palestra
    participant Aff as :ServizioAffollamento

    Vis->>+WebApp: cercaPalestra(filtro)
    opt ricerca per geolocalizzazione
        WebApp->>+GPS: richiediCoordinate()
        GPS-->>-WebApp: coord(lat, lon)
    end
    WebApp->>+Ctrl: cercaPalestre(filtro, lat, lon)
    Ctrl-->>-WebApp: listaPalestre
    WebApp-->>-Vis: risultati ricerca

    Vis->>+WebApp: selezionaPalestra(idPalestra)
    WebApp->>+Ctrl: ottieniDettaglioPalestra(idPalestra)
    Ctrl->>+Pal: getSegnalazioniValide(oraCorrente)
    Pal-->>-Ctrl: listaSegnalazioni

    alt listaSegnalazioni.size() > 0
        Ctrl->>+Aff: calcolaIndiceAggregato(listaSegnalazioni, oraCorrente)
        loop per ogni s in listaSegnalazioni
            Aff->>Aff: calcolaPesoTemporale(s.timestamp, oraCorrente)
        end
        Aff-->>-Ctrl: cAgg
        Ctrl->>+Aff: mappaLivello(cAgg)
        Aff-->>-Ctrl: livello
        Ctrl-->>WebApp: dettaglioPalestra(cAgg, livello, microAree, microclima)
        WebApp-->>Vis: stato affollamento e micro-aree
    else nessuna segnalazione negli ultimi 120 min
        Ctrl-->>WebApp: stato: assenzaDatiRecenti
        WebApp-->>Vis: avviso assenza dati recenti (RF-12)
    end
    deactivate Ctrl
    deactivate WebApp

    opt Visitatore richiede grafico storico
        Vis->>+WebApp: apriStoricoOrario()
        WebApp->>+Ctrl: ottieniStorico(idPalestra)
        Ctrl-->>-WebApp: fasceStoriche
        WebApp-->>-Vis: grafico storico affluenza (RF-10)
    end
```

### SD-04: Registrazione Account
Creazione di un nuovo `UtenteRegistrato` con hashing della password e valori iniziali di default.

```mermaid
sequenceDiagram
    actor Vis as Visitatore
    participant WebApp as :WebAppPWA
    participant Auth as :ControllerAuth
    participant Ut as u:UtenteRegistrato

    Vis->>+WebApp: inserisciDatiRegistrazione(email, username, pwd)
    WebApp->>+Auth: registra(email, username, pwd)

    alt datiValidi == true
        Auth->>Auth: generaHashPassword(pwd)
        Auth-->>Ut: «create»(email, username, passwordHash, trustScore=0.5, puntiXP=0)
        Auth-->>WebApp: u
        WebApp-->>Vis: conferma registrazione
    else else
        Auth-->>WebApp: errore: dati non validi o gia in uso
        WebApp-->>Vis: messaggio errore validazione
    end
    deactivate Auth
    deactivate WebApp
```

### SD-05: Eliminazione Account
Eliminazione confermata dell'account con rimozione dei dati associati e invalidazione della sessione.

```mermaid
sequenceDiagram
    actor Utente as Utente Registrato
    participant WebApp as :WebAppPWA
    participant Auth as :ControllerAuth
    participant Ut as u:UtenteRegistrato

    Note over Utente,Ut: ref — Autenticati
    Utente->>+WebApp: richiediEliminazioneAccount()
    WebApp-->>Utente: richiesta conferma
    Utente->>WebApp: confermaEliminazione()
    WebApp->>+Auth: eliminaAccount(idUtente)

    alt eliminazione riuscita
        Auth->>Auth: eliminaDatiAssociati(idUtente)
        Auth->>Auth: invalidaSessione(idUtente)
        Auth->>Ut: «destroy»
        Auth-->>WebApp: true
        WebApp-->>Utente: conferma eliminazione e logout
    else else
        Auth-->>WebApp: false
        WebApp-->>Utente: errore eliminazione account
    end
    deactivate Auth
    deactivate WebApp
```