# QSI Fitness Challenge 2027

**777 crunches · 777 squats · 777 pushups – every week, for 100 days**

Mobil-web-app (PWA) for QSI-utfordringen 1. januar – 10. april 2027.
Appen ligger gratis på **GitHub Pages**, og brukere og data ligger i **Supabase** (gratis).

## Filer

| Fil | Hva |
|---|---|
| `index.html`, `css/app.css`, `js/app.js` | Selve appen (engelsk) |
| `js/config.js` | Supabase-adresse og nøkkel (fylles inn i steg 1) |
| `js/vendor/supabase.js` | Supabase-biblioteket (v2.120.1), lagret lokalt — ingen tredjeparts-script lastes |
| `supabase/schema.sql` | Database, sikkerhetsregler og funksjoner |
| `manifest.webmanifest`, `sw.js`, `icons/` | Gjør at appen kan legges på hjem-skjermen |

**Demo-modus:** Når `js/config.js` er tom, kjører appen i demo-modus (data kun i nettleseren).
Test en dato: `index.html?today=2027-02-14`.
Lokalt: `python -m http.server 8027` og åpne http://localhost:8027

---

## Steg 1 — Supabase (ca. 15 min)

1. Lag konto på https://supabase.com → **New project**. Navn: `qsi-challenge-2027`. Velg region nær dere (f.eks. *EU Central*). Lagre database-passordet et trygt sted (appen trenger det ikke).
2. **SQL Editor → New query** → lim inn hele `supabase/schema.sql` → **Run**.
3. Lag invitasjonskoden (bytt ut med noe langt og tilfeldig) — kjør i SQL Editor:
   ```sql
   insert into public.invite_codes (code, note) values ('QSI-dinkode-her', 'QSI group 2027');
   ```
4. **Authentication → Sign In / Providers → Email**: la *Email* være på, og la «Confirm email» stå som den er — koden i e-posten bekrefter adressen.
5. **Authentication → Emails → Templates**: i malene **Magic Link** *og* **Confirm signup**, legg til koden, f.eks.:
   ```html
   <h2>QSI Fitness Challenge 2027</h2>
   <p>Your sign-in code: <b style="font-size:22px">{{ .Token }}</b></p>
   ```
   (Appen bruker kode i stedet for lenke, fordi en app på hjem-skjermen på iPhone ikke deler innlogging med Safari.)
6. **Authentication → URL Configuration**: sett *Site URL* til app-adressen fra steg 2 (f.eks. `https://BRUKERNAVN.github.io/qsi-challenge-2027/`).
7. **E-post til vennene dine (viktig):** Supabase sin innebygde e-posttjeneste sender bare til medlemmer av ditt eget Supabase-team, og maks noen få i timen. For at QSI-venner skal få kode må du sette opp egen SMTP:
   **Authentication → Emails → SMTP Settings → Enable custom SMTP.** Gratis alternativer: *Brevo* (300 e-poster/dag) eller *Resend* (krever eget domene). Hver bruker logger normalt bare inn én gang, så forbruket er lavt.
8. **Project Settings → API Keys**: kopier *Project URL* og *Publishable key* (eller «anon public»), og lim dem inn i `js/config.js`.
   ⚠️ Bruk **aldri** `service_role`/`secret`-nøkkelen i appen.

## Steg 2 — GitHub Pages (ca. 10 min)

1. På github.com: **New repository** → navn `qsi-challenge-2027` → *Public* (krav for gratis Pages) → Create.
2. Last opp filene (alt i denne mappa unntatt `.claude/` og private bilder) — enten via *Add file → Upload files*, eller med git:
   ```powershell
   git init
   git add .
   git commit -m "QSI Fitness Challenge 2027 app"
   git branch -M main
   git remote add origin https://github.com/BRUKERNAVN/qsi-challenge-2027.git
   git push -u origin main
   ```
3. **Settings → Pages → Source: Deploy from a branch → `main` / `(root)`** → Save. Etter et minutt er appen på `https://BRUKERNAVN.github.io/qsi-challenge-2027/`.

Det er trygt at koden og `config.js` er offentlig: den publiserbare nøkkelen er laget for å være offentlig, og databasen håndhever selv hvem som får se og endre hva.

## Steg 3 — Test og del

1. Åpne lenken på telefonen → logg inn med e-post → skriv inn koden → velg navn + invitasjonskode.
2. Legg appen på hjem-skjermen (instruksjoner står under *Profile* i appen).
3. Del lenken + invitasjonskoden i QSI-tråden.
4. Før 1. januar kan alle teste — reps før 1. januar vises som *warm-up* og teller ikke i totalene.

## Steg 4 — Feiringsklippene (Goals Achieved)

Ferdige, komprimerte klipp ligger i `celebration_media/ready/` (lastes **ikke** opp til GitHub).

1. Supabase → **Storage** → bucket **`celebrations`** (lages av `schema.sql`, er privat).
2. Lag mappene **`emily`** og **`marttin`**, og last opp:
   - `emily/emily-1.mp4` … `emily-4.mp4`
   - `marttin/marttin-1.mp4` … `marttin-4.mp4`
3. Ferdig! Appen henter dem automatisk med lenker som bare er gyldige i 1 time, og bare for innloggede medlemmer.

Rekkefølge: 1. fullførte uke = Emily klipp 1, 2. = Marttin klipp 1, 3. = Emily klipp 2 … (rullerer). Hvert klipp har sin egen replikk i `js/app.js` (`CHARACTERS`).
Siste uke (uke 15) viser Emily og Marttin sammen: last opp `finale/finale-1.mp4` i en egen mappe **`finale`**.
Nye klipp senere: bare last opp `emily-5.mp4` osv.

## Sikkerhet — slik er det bygget

- **Ingen passord**: innlogging med engangskode på e-post.
- **Row Level Security**: hver bruker kan bare lese/endre sine egne reps — håndheves i databasen.
- **Invitasjonskode** kreves for å bli medlem; uten profil kan man ikke registrere noe.
- **Ingen ledertavle**: appen er et personlig verktøy. «QSI: Stronger Together - United in Motion» viser kun gruppens samlede, anonyme summer.
- **Ingen bilder lastes opp** — før/etter-bildene blir på brukerens egen telefon.
- Streng Content-Security-Policy, ingen eksterne scripts, all tekst fra brukere escapes.
- Brukere kan selv rette tallene for en dag (✏️ *Correct a day's numbers*) og slette kontoen sin.

## Nyttige SQL-snutter (Supabase SQL Editor)

```sql
-- Ukens resultater for alle (til innlegg i QSI-tråden)
select p.display_name, e.exercise, sum(e.reps)
from entries e join profiles p on p.id = e.user_id
where e.done_on between '2027-01-01' and '2027-01-07'
group by 1, 2 order by 1, 2;

-- Bytt invitasjonskode
delete from invite_codes; insert into invite_codes (code) values ('ny-kode');

-- Slett warm-up-data etter start (valgfritt)
delete from entries where done_on < '2027-01-01';
```

Uke = fredag–torsdag. Uke 1 = 1.–7. jan … uke 14 = 2.–8. april, uke 15 = 9.–10. april (mål 222).
Totalmål per øvelse: 111 × 100 = **11 100**.
