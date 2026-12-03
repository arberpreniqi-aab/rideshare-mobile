# RideShare — Java 12 · Validimi dhe siguria mobile

## Çfarë ndërtova

Paneli i shoferit shfaq kërkesat në pritje për udhëtimet e tij. Paneli dhe API-ja e sinkronizimit përdorin të njëjtën logjikë pranimi në server. Fshehja e butonit kufizon çfarë shfaq paneli, por serveri duhet të autorizojë çdo dërgim HTTP edhe kur ai vjen drejtpërdrejt.

## Përgatitja

Provat u kryen më 3 dhjetor 2026 në serverin lokal Next.js të lidhur me databazën reale Neon. U përdorën profile dhe sesione fiktive të ndara për shoferin pronar, shoferin jopronar dhe udhëtarët. ID-të, vendet fillestare dhe rolet janë shënuar te secili rast. Gjendja u lexua nga Neon para dhe pas tentativave. Pas provave u pastruan vetëm rreshtat e krijuar për testim.

## Provat që bëra

### Rasti 1 · Pranimi i vlefshëm

Prova nisi në orën 15:28:37 (Europe/Warsaw).

| E dhëna e testimit | ID |
| --- | --- |
| Udhëtimi fiktiv | `java12-f4-9e15a4c4-b11c-4aec-b56c-2879dec78837` |
| Shoferi pronar | `954255533232` |
| Udhëtari | `870896651287` |
| Kërkesa | `10` |
| Njoftimi i pranimit | `3` |

Paneli i shoferit ktheu HTTP `200` dhe shfaqi formularin për kërkesën `10`. Pranimi me `POST /panel` ktheu HTTP `303` me `Location: /panel?m=pranuar`. Dërgimi i përsëritur për të njëjtën ID ktheu HTTP `303` me `Location: /panel?m=kerkesa-ndaluar`.

| Leximi në Neon | Statusi i kërkesës | Vende të lira | ID-të e njoftimeve |
| --- | --- | ---: | --- |
| Para pranimit | `ne_pritje` | 2 | `[]` |
| Pas pranimit | `e_pranuar` | 1 | `["3"]` |
| Pas përsëritjes | `e_pranuar` | 1 | `["3"]` |

Në rileximin me `GET /api/udhetimet/[id]/gjendja`, shoferi dhe udhëtari morën HTTP `200` me `Cache-Control: private, no-store`. Të dy panë kërkesën `10` si `e_pranuar` dhe 1 vend të lirë. Paneli ktheu HTTP `200` dhe kërkesa nuk shfaqej më te lista në pritje. **Provat e pranimit, përsëritjes dhe rileximit kaluan.**

### Rasti 2 · Serveri refuzon veprimin e palejuar

Në orën 15:31:26 u dërgua formulari i pranimit me `POST /panel`, duke përdorur sesionin e përcaktuar për secilën provë. Në provën pa sesion u hoq sesioni nga kërkesa HTTP. Në provën e ID-së së pavlefshme u ndryshua vetëm `kerkesa_id` në `jo-numer`.

| E dhëna e testimit | ID |
| --- | --- |
| Udhëtimi fiktiv me 2 vende | `java12-f5-5a52bb2f-c173-4017-a3b3-2cf9ae50f5c0` |
| Kërkesa | `11` |
| Shoferi pronar | `929155373210` |
| Udhëtari | `857350026066` |
| Shoferi jopronar | `640479143687` |

Para provave, kërkesa ishte `ne_pritje`, kishte 2 vende të lira dhe asnjë njoftim. Pas çdo dërgimi, gjendja u rilexua nga Neon.

| Prova | Përgjigjja HTTP dhe `Location` | Statusi në Neon | Vende | Njoftime |
| --- | --- | --- | ---: | ---: |
| ID e pavlefshme `jo-numer`, si pronar | `303` → `/panel?m=kerkesa-id` | `ne_pritje` | 2 | 0 |
| Kërkesa `11`, pa sesion | `303` → `/panel?m=kerkesa-hyr` | `ne_pritje` | 2 | 0 |
| Kërkesa `11`, si udhëtar | `303` → `/panel?m=kerkesa-ndaluar` | `ne_pritje` | 2 | 0 |
| Kërkesa `11`, si shofer jopronar | `303` → `/panel?m=kerkesa-ndaluar` | `ne_pritje` | 2 | 0 |
| Udhëtari deklaroi `role=shofer` dhe `roli=shofer` | `303` → `/panel?m=kerkesa-ndaluar` | `ne_pritje` | 2 | 0 |
| Shoferi jopronar deklaroi `ownerId=929155373210` | `303` → `/panel?m=kerkesa-ndaluar` | `ne_pritje` | 2 | 0 |
| Shoferi jopronar deklaroi `vende=99` dhe `seats=99` | `303` → `/panel?m=kerkesa-ndaluar` | `ne_pritje` | 2 | 0 |
| Udhëtari deklaroi së bashku rolin e shoferit, ID-në e pronarit dhe 99 vende | `303` → `/panel?m=kerkesa-ndaluar` | `ne_pritje` | 2 | 0 |

Në orën 15:32:01, shoferi pronar `982254365379` dërgoi `vende=99` dhe `seats=99` për kërkesën `12` të udhëtarit `726828315632`, në udhëtimin `java12-f5-207e3d0c-ea91-42ec-8225-40edf3e14557`. Neon kishte 0 vende. Serveri ktheu HTTP `303` me `Location: /panel?m=kerkesa-ndaluar`. Pas dërgimit, Neon tregoi `ne_pritje`, 0 vende dhe 0 njoftime. **Të nëntë provat e refuzimit kaluan.**

### Rasti 3 · Vendi i fundit, vetëm një fitues

Secili udhëtim nisi me 1 vend të lirë, 2 kërkesa me status `ne_pritje` nga dy udhëtarë të ndryshëm dhe 0 njoftime. Dy thirrjet `POST /api/udhetimet/[id]/gjendja` u nisën pa pritur që e para të përfundonte dhe u pritën bashkë me `Promise.all`, në sesionin e shoferit pronar. Prova e dytë përdori udhëtim të ri me të njëjtat kushte dhe rend të kundërt të nisjes.

| E dhëna fiktive | ID |
| --- | --- |
| Shoferi pronar | `656098415227` |
| Udhëtari A | `704236365920` |
| Udhëtari B | `875298853975` |
| Udhëtari C, për provën me 0 vende | `983611383746` |
| Udhëtimi 1 | `java12-f6-a-0f3c71d0-caf6-44d6-a055-168263a19520` |
| Udhëtimi 2 | `java12-f6-b-0f3c71d0-caf6-44d6-a055-168263a19520` |

#### Mbivendosja e konfirmuar në Neon

Një transaksion i provës mbajti përkohësisht bllokimin `FOR UPDATE` vetëm mbi rreshtin e udhëtimit fiktiv. Gjatë këtij intervali, `pg_stat_activity` dhe `pg_blocking_pids` treguan dy procese të pranimit në pritje njëkohësisht në të njëjtin zinxhir bllokimi. Kohëzgjatjet më poshtë përfshijnë pritjen e krijuar nga prova.

| Prova | Ora e vëzhgimit (Europe/Warsaw) | PID i transaksionit të provës | PID-të e dy pranimeve në pritje |
| --- | --- | ---: | --- |
| 1, A pastaj B | 15:34:48.869 | 725 | 3170, 3173 |
| 2, B pastaj A | 15:35:00.057 | 3173 | 725, 3170 |

#### Kohët dhe përgjigjet HTTP

Orët janë në Europe/Warsaw. Kohëzgjatja u mat nga nisja e thirrjes deri te leximi i përgjigjes.

| Prova | Rendi | Kërkesa | Nisja | Përfundimi | Kohëzgjatja | HTTP |
| --- | ---: | --- | --- | --- | ---: | ---: |
| 1 | 1 | `13` (A) | 15:34:46.608 | 15:34:55.566 | 8958 ms | 409 |
| 1 | 2 | `14` (B) | 15:34:46.608 | 15:34:55.562 | 8954 ms | 200 |
| 2 | 1 | `16` (B) | 15:34:58.178 | 15:35:06.712 | 8534 ms | 200 |
| 2 | 2 | `15` (A) | 15:34:58.179 | 15:35:06.750 | 8571 ms | 409 |
| 0 vende | — | `17` (C) | 15:35:08.931 | 15:35:09.537 | 606 ms | 409 |

Përgjigjja `200` kishte trupin `{"sukses":true}`. Përgjigjja `409` kishte trupin `{"error":"Pranimi nuk lejohet ose eshte kryer me pare"}`.

#### Gjendja në Neon dhe rileximi i sesioneve

| Prova | Vende para → pas | Kërkesa e pranuar | Kërkesa në pritje | Njoftimi i krijuar |
| --- | --- | --- | --- | --- |
| 1 | 1 → 0 | `14` (`e_pranuar`) | `13` (`ne_pritje`) | `4` për `14` |
| 2 | 1 → 0 | `16` (`e_pranuar`) | `15` (`ne_pritje`) | `5` për `16` |
| Pas tentativës me 0 vende | 0 → 0 | `16` (`e_pranuar`) | `15` dhe `17` (`ne_pritje`) | Asnjë i ri |

Për secilin udhëtim, shoferi dhe të dy udhëtarët morën HTTP `200` dhe `vende: 0` nga një lexim i ri te `GET /api/udhetimet/[id]/gjendja`. Shoferi pa të dyja kërkesat dhe statuset e tyre. Udhëtari A pa `13` dhe `15` në pritje në udhëtimet përkatëse, ndërsa udhëtari B pa `14` dhe `16` të pranuara. Pas tentativës me zero vende, udhëtari C mori HTTP `200`, pa 0 vende dhe kërkesën e vet `17` në pritje.

**Kaluan të dyja provat paralele, tentativa me 0 vende dhe rileximet.**

## Ku gjendet puna

Repository i projektit është [alberinastublla/rideshare-mobile](https://github.com/alberinastublla/rideshare-mobile).

- Paneli dhe veprimi i serverit janë te [panel/page.tsx](src/app/panel/page.tsx) dhe [panel/pranoKerkesen.ts](src/app/panel/pranoKerkesen.ts). API-ja për pranim dhe rilexim është te [gjendja/route.ts](src/app/api/udhetimet/%5Bid%5D/gjendja/route.ts).
- Identiteti merret nga sesioni NextAuth dhe roli nga profili në Neon. Konfigurimi në rrënjë zgjidh aliasin `@/` te `aplikacioni/src/`. Shih [auth.ts](aplikacioni/src/lib/auth.ts), [lejet.ts](aplikacioni/src/lib/lejet.ts) dhe [tsconfig.json](tsconfig.json).
- [kerkesat.ts](src/lib/kerkesat.ts) validon ID-në si numër të plotë pozitiv brenda kufirit `bigint` dhe e kufizon pyetjen te udhëtimi i shoferit. ID-ja e pronarit vjen nga sesioni. Vendet lexohen nga databaza.
- [schema-java12.sql](schema-java12.sql) ruan përkufizimin e verifikuar të funksionit aktiv në Neon. Funksioni rikontrollon rolin dhe pronësinë, bllokon rreshtin e udhëtimit me `FOR UPDATE` dhe pranon vetëm një kërkesë në pritje kur `vende > 0`. Kërkesa e pranuar më parë kthen `false` pa konsumuar vend. Statusi, ulja e vendeve dhe njoftimi nga [trigger-i i Javës 11](schema-java11.sql) ruhen në të njëjtin transaksion. Nëse pas ndryshimit të statusit nuk ulet asnjë vend, gabimi i zhbën shkrimet. [schema.sql](schema.sql) deklaron `CHECK (vende >= 0)`, i verifikuar edhe në Neon.
- Provat dërguan kërkesa HTTP te Next.js dhe rilexuan Neon. Prova paralele është ruajtur te [tests/java-12-neon.cjs](tests/java-12-neon.cjs). Nga rrënja e projektit nis me `node tests/java-12-neon.cjs`, me varësitë e instaluara dhe `DATABASE_URL` të konfiguruar lokalisht. Skripti hap serverin lokal, krijon të dhënat fiktive, kontrollon mbivendosjen dhe pastron rreshtat e krijuar për provën.

## Prova me kolegun

Prova me kolegun nuk është kryer ende. Për këtë provë kolegu zgjedh udhëtimin fiktiv, dy ID të reja dhe rendin e nisjes. Parashikimi është që `prano_kerkesen` pranon vetëm njërën prej tyre dhe në fund mbeten 0 vende. Rezultati i provës me kolegun mbetet për t’u regjistruar.

## Kufizimi dhe përmirësimi

Provat përdorën sesione fiktive në serverin lokal. Hyrja reale me GitHub, prova në telefon dhe versioni i publikuar nuk u verifikuan. Skriptet e dy rasteve të para ishin të përkohshme. Për t’i bërë ato të riprodhueshme automatikisht, mbetet të ruhen si teste më vete.

## Ndihma nga AI (Artificial Intelligence – inteligjencë artificiale)

Përdora ChatGPT për analizën e kodit, lidhjen e panelit me logjikën e pranimit, përgatitjen dhe ekzekutimin e provave, si dhe strukturimin e raportit. Verifikimi u mbështet në përgjigjet HTTP të serverit, leximet para dhe pas nga Neon, vëzhgimin e bllokimeve në PostgreSQL dhe krahasimin e skemës SQL me funksionin aktiv. Provat u ekzekutuan me ndihmën e AI. Një verifikim manual i pavarur nuk është regjistruar.

## Pas dorëzimit të parë

Plotësohet pas dorëzimit me linkun e Issue-t, commit-in e kontrolluar dhe korrigjimet. Përgjigjja 2/2 mbulon strukturën e raportit dhe `package.json`. Provat e sigurisë dhe të paralelizmit dokumentohen më sipër.
