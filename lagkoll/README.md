# Lagkoll

Matchrapport och statistik för innebandylag. Tränaren eller lagledaren rapporterar mål, assist, utvisningar och skott under eller efter matchen. Appen räknar sedan ut statistik för spelare, målvakter och laget.

Det här är första steget: matchrapport och statistik. Data sparas lokalt i webbläsaren (IndexedDB) och kan flyttas mellan enheter via säkerhetskopia.

## Funktioner

**Trupp**
- Spelare med nummer, namn och position (målvakt, back, center, forward).
- Klistra in hela truppen på en gång: «12 Anna Andersson», «Kim Berg 1 MV» och liknande format.
- Spelare med historik inaktiveras i stället för att raderas, så att statistiken finns kvar.

**Matcher**
- Datum, tid, motståndare, hemma eller borta, matchtyp (serie, cup, träningsmatch), arena och säsong.
- Uttagning av trupp och startmålvakt.
- Rapport per period (P1–P3 och förlängning) med matchklocka:
  - Mål för och emot, med målskytt, upp till två assist, spelform (lika styrka, powerplay, boxplay, tom bur, straffslag) och spelare på plan för plus/minus.
  - Utvisningar (2, 2+2, 5, 10 och matchstraff) med orsak.
  - Skott: räddade, utanför eller blockerade, med skytt.
- Skott på mål per period med plus- och minusknappar, samt tekningar.
- Avgörande i ordinarie tid, förlängning eller straffar (straffvinnaren får +1 i resultatet).
- Summering per match: skott, skotteffektivitet, powerplay, målvaktens räddningar och spelarnas rader.
- Bara klarmarkerade matcher räknas i statistiken.

**Statistik**, filtrerbar på säsong, matchtyp och de 5 eller 10 senaste matcherna:
- **Spelare:** matcher, mål, assist, poäng, poäng per match, +/−, utvisningsminuter, skott på mål, skottprocent, powerplay- och boxplaymål samt matchavgörande mål. Sorterbar och går att exportera som CSV.
- **Målvakter:** matcher, vinster, förluster, skott emot, räddningar, räddningsprocent, insläppta mål per match och nollor. Mål i tom bur räknas inte mot målvakten.
- **Lag:** V–O–F, poäng (3, 2, 1 eller 0), mål, skott, skotteffektivitet, räddningsprocent, powerplay och boxplay, utvisningsminuter, tekningar, mål per match och per period, form, utfall när laget gjort eller släppt in första målet, och poängpar.
- **Spelarsida:** nyckeltal, poäng per match och matchlogg.

**Övrigt:** översikt med nästa match, senaste resultat och poängliga, påminnelse om matcher som inte klarmarkerats, säkerhetskopia (JSON) och exempeldata.

## Regler i statistiken

- +/− räknas på mål i lika styrka, boxplay och tom bur, inte på powerplaymål eller straffslag.
- Powerplaychanser räknas som motståndarens utvisningar på 2, 2+2, 5 min och matchstraff. Personliga 10 minuter räknas inte.
- Matchstraff ger 20 utvisningsminuter i statistiken.
- Lagets skott på mål tas från periodräkningen men blir aldrig lägre än antalet registrerade mål och räddade skott.
- Det matchavgörande målet är vårt mål nummer (motståndarens mål + 1) i en vunnen match.

## Köra lokalt

```bash
cd lagkoll
npm install
npm run dev        # http://localhost:5173
npm test           # statistikmotor, lagring, tolkning av spelarlista
npm run build      # produktionsbygge i dist/
```

Gå till **Inställningar → Läs in exempeldata** för att prova med ett påhittat lag.

## Struktur

```
src/lib/types.ts       Datamodell: spelare, matcher, händelser
src/lib/stats.ts       All statistik som rena funktioner (testad)
src/lib/rosterText.ts  Tolkning av inklistrad spelarlista
src/lib/demo.ts        Exempeldata
src/db/                Dexie (IndexedDB), lagring och säkerhetskopia
src/pages/             Översikt, Matcher, Match, Statistik, Spelare, Trupp, Inställningar
src/components/        UI-komponenter, händelsedialog, diagram
```

## Nästa steg (förslag)

Laguppställning med femmor och statistik per femma, delning med spelare (konton och synk via Supabase), import av spelschema, träningsplanering och AI-sammanfattningar av matcher.
