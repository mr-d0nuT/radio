# Baixar podcasts — pla d'implementació

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Baixar qualsevol episodi per escoltar-lo sense connexió, i esborrar-lo; al navegador amb Cache Storage, a l'app d'Android 1.1 amb un connector natiu (iVoox inclòs).

**Architecture:** Un mòdul pur `baixades.js` (UMD, com `escolta.js`) amb dos baixadors d'interfície idèntica: el web (fetch + Cache Storage + `blob:`) i el natiu (parla amb `Capacitor.Plugins.Baixades`). La pàgina en tria un, desa la llista a `localStorage` i, si un episodi és baixat, `playStation` posa el fitxer desat com a primer candidat. Un `sw.js` guarda la carcassa (xarxa primer). A l'app, Java baixa a `getFilesDir()/baixades/` i un `WebViewClient` propi ho serveix a `…/__baixades__/<id>` amb `Range`.

**Tech Stack:** JavaScript sense dependències, `node --test`; Java (Capacitor 9), JUnit, Gradle.

**Spec:** `docs/superpowers/specs/2026-12-06-baixar-podcasts-design.md`

## Global Constraints
- Codi, comentaris i noms en català; textos de la interfície en els 10 idiomes (`es ca fr it de zh ja en pt ar`), apòstrofs escapats (`\'`).
- Res de fora sense escapar a l'HTML: `escapaText`, `urlImatge`.
- Cap dependència nova (ni npm ni Gradle).
- Sense commits per tasca (ruling de la sessió); res a GitHub (push, Pages, release) sense el sí de l'usuari.
- Una emissora ha de sonar exactament com abans: el service worker no toca cap àudio ni cap API.
- Un id d'episodi és sempre `[0-9a-f]{16}`; el natiu rebutja qualsevol altre (és un nom de fitxer).

## Review Focus
1. Baixada tallada (xarxa, recàrrega, app morta): no queda cap entrada trencada i el botó torna a ↓.
2. Sense espai (quota del navegador, disc del mòbil): avís «no queda espai» i res a mitges.
3. Un episodi baixat i preferit amb «on anava»: la identitat és l'URL d'internet, i reprèn on era.
4. Fitxers natius: ni ids estranys (camí `..`) ni peticions d'un altre origen o de document.
5. Sense Cache Storage (http a la WiFi, navegadors vells) o app 1.0 sense el connector: no hi ha botó o va pel camí web; res es trenca.

---

### Task 1: `baixades.js`, el mòdul pur

**Files:**
- Create: `baixades.js`
- Test: `test/baixades.test.mjs`

**Interfaces:**
- Produces `root.Baixades`:
  - `idDe(url) → string` — 16 hex: FNV-1a 32 de l'URL i FNV-1a 32 de l'URL girada, concatenats.
  - `mida(bytes, lang) → string` — `< 10 MB` amb un decimal, `< 1 GB` en MB sencers, si no GB amb un decimal; `Intl.NumberFormat(lang)`.
  - `concilia(llista, presents: Set) → llista` — només les entrades amb `id` present.
  - `creaBaixadorWeb({ fetch, caches, URL, base, nom = 'radio-baixades', estimacio })` i `creaBaixadorNatiu(P, { base, ua })`, totes dues amb:
    `natiu`, `baixa({id,url,art}, onProgres(rebut,total)) → Promise<{bytes, art}>` (rebutja amb `err.codi` ∈ `cors|http|espai|cancel|xarxa`), `cancela(id)`, `esborra(id) → Promise`, `ids() → Promise<Set>`, `urlLocal(id) → Promise<string|null>`, `urlArt(id) → Promise<string|null>`, `lliure() → Promise<number|null>`.
    El natiu, a més: `enCurs() → Promise<[{id,rebut,total}]>` i `segueix(id, onProgres) → Promise<{bytes, art}>`.
  - Contracte del connector natiu (Task 4): `baixa({id,url,art,ua})`; esdeveniments `progres {id,rebut,total}`, `fet {id,bytes,art}`, `error {id,codi}`; `cancela({id})`; `esborra({id})`; `llista() → {fets:[{id,bytes,art}], enCurs:[{id,rebut,total}], lliure}`.

- [ ] **Step 1: Tests que fallen** (`test/baixades.test.mjs`)
  - `idDe`: mateix URL → mateix id; dos URL diferents → ids diferents; `/^[0-9a-f]{16}$/`.
  - `mida(320e6,'es') === '320 MB'`, `mida(5.2e6,'es') === '5,2 MB'`, `mida(1.24e9,'es') === '1,2 GB'`, `mida(1.5e9,'en') === '1.5 GB'`.
  - `concilia([{id:'a'},{id:'b'}], new Set(['b']))` → `[{id:'b'}]`.
  - Web, amb `fetch` i `caches` falsos: desa a `base+id` i la caràtula a `base+id+'.img'`; `onProgres` creix fins a `total` (de `content-length`); `fetch` que llança `TypeError` → `codi 'cors'`; resposta 404 → `'http'`; `cache.put` amb `QuotaExceededError` → `'espai'`; `cancela` a mitges → `'cancel'` i no queda res desat; `ids()` no compta els `.img`; `esborra` treu àudio i caràtula; `urlLocal` d'un id desat → `blob:`, d'un que no hi és → `null`.
  - Natiu, amb un connector fals: `baixa` resol amb el `fet` del seu id (no el d'un altre), rebutja amb l'`error` del seu id, passa el `progres`; `urlLocal(id) === base+id`; `ids()` surt de `llista().fets`.
- [ ] **Step 2:** `npm test` → FAIL (`Cannot find module '../baixades.js'`).
- [ ] **Step 3:** Implementar `baixades.js`. El web compta els bytes amb un `TransformStream` entre `fetch` i `cache.put(new Response(...))`, i cancel·la amb `AbortController`. `urlLocal` revoca el `blob:` d'àudio anterior; `urlArt` en guarda un per id.
- [ ] **Step 4:** `npm test` → PASS.

### Task 2: Obrir-se sense connexió (`sw.js`)

**Files:**
- Create: `sw.js`
- Modify: `index.html` (registre i arrencada sense connexió)
- Test: `test/sw.test.mjs`

**Interfaces:**
- `sw.js`: memòria `radio-app-1` amb la carcassa: `./`, `./index.html`, `./salut.js`, `./escolta.js`, `./directe.js`, `./baixades.js`, `./altaveus.js`, `./mpg123.js`, `./manifest.json`, `./donut.png`, les tres icones, `https://cdn.tailwindcss.com` i `https://cdn.jsdelivr.net/npm/hls.js@1.7.4`.

- [ ] **Step 1: Tests que fallen** (`test/sw.test.mjs`, carrega `sw.js` en un `vm` amb `self`, `caches` i `fetch` falsos):
  - Un MP3, un `.m3u8`, `__baixades__/x`, `api.radio-browser.info` i un POST → no criden `respondWith`.
  - Navegació amb xarxa → la resposta de la xarxa, i en queda còpia; sense xarxa → l'`index.html` desat.
  - `salut.js` sense xarxa → el desat.
  - `activate` esborra `radio-app-0` i conserva `radio-baixades`.
  - `index.html` registra `sw.js` només amb `https:` o `localhost`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** `sw.js`: `install` desa la carcassa peça a peça (la que falla no atura res; les de CDN amb `mode: 'no-cors'`) i `skipWaiting`; `activate` esborra els `radio-app-*` vells i fa `clients.claim`; `fetch` només per a GET de navegació dins l'abast o de la carcassa: xarxa primer, i si falla, el desat. A `index.html`, el registre, i en arrencar amb `navigator.onLine === false` i baixades: mode podcast, «Descarregats» obert i avís `senseConnexio`.
- [ ] **Step 4:** `npm test` → PASS.

### Task 3: La pàgina: botons, «Descarregats» i so

**Files:**
- Modify: `index.html`
- Test: `test/baixar-podcasts.test.mjs` (estructura, com `escoltar-millor.test.mjs`)

**Interfaces:**
- Consumes: `Baixades.*` (Task 1).
- Produces a `index.html`: `baixador` (natiu si hi ha `Capacitor.Plugins.Baixades`, web si hi ha `caches` i context segur, si no `null`), `baixades` (`localStorage` `baixades`: `{id,url,titol,podcast,art,artLocal,data,dur,bytes,quan}`), `enCursBaix` (Map), `baixaEpisodi(pod, ep)`, `esborraBaixada(id, preguntar)`, `esborraTotesBaixades()`, `pintaBotoBaixada(id)`, `pintaBaixades()`, `toggleBaixPanel(tancar)`, `conciliaBaixades()`.
- Textos (`BAIXADES_TEXT`, 10 idiomes): `baixar`, `cancelaBaixada`, `esborrarBaixada`, `descarregats`, `esborrarTot`, `confirmaTot`, `nomesApp`, `actualitzaApp`, `errorBaixada`, `senseEspai`, `lliure`, `senseBaixades`, `senseConnexio`.

- [ ] **Step 1: Tests que fallen:** `baixades.js` es carrega abans del codi de la pàgina; cada fila de `paintEpisodes` té el botó de baixar (sense `baixador`, no); `#baix-bar` amb el desplegable; `playStation` posa `urlLocal` com a primer candidat quan l'episodi és baixat, i `radioLast` no desa el candidat local; amb altaveu (`desti`) no es fa servir el local; `pintaBaixades` escapa el que ve de fora; els 13 textos en 10 idiomes; la confirmació abans d'esborrar.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar:
  - Botó a cada fila, al costat del ♡: ↓; mentre baixa, anell SVG amb el % (tocar-lo el cancel·la); baixat, ✓ groc (tocar-lo: `confirm(esborrarBaixada)` i esborra). S'actualitza en el moment, sense repintar la llista.
  - Botó «DESCARREGATS (n · mida)» al costat de les preferides, només en mode podcast i si n'hi ha. El desplegable mostra per a cada episodi la caràtula, el títol, el podcast, la mida i la paperera; en tocar-lo, sona. A sota, «Esborrar-ho tot» (amb `confirm`) i l'espai `lliure`.
  - En arrencar: `conciliaBaixades()`; amb el natiu, `enCurs()` i `segueix()` per a les que baixaven.
  - Errors: `cors` → `nomesApp` (a l'app 1.0, `actualitzaApp`); `espai` → `senseEspai`; `xarxa`/`http` → `errorBaixada`; `cancel` → res.
  - `navigator.storage.persist()` la primera vegada que es baixa al navegador.
- [ ] **Step 4:** `npm test` → PASS; sintaxi dels scripts en línia OK.

### Task 4: App d'Android 1.1

**Files:**
- Create: `app-android/android/app/src/main/java/cat/mrdonut/radio/Baixada.java` (pur: `idValid`, `rang`, `tipus`, `resol`)
- Create: `…/BaixadesPlugin.java`, `…/ClientRadio.java`
- Modify: `…/MainActivity.java`, `app-android/android/app/build.gradle` (versionCode 2, versionName "1.1")
- Test: `app-android/android/app/src/test/java/cat/mrdonut/radio/BaixadaTest.java`

**Interfaces:**
- `Baixada.idValid(String) → boolean` (`[0-9a-f]{16}`); `Baixada.rang(String capcalera, long total) → long[]{inici, fi}` o `null` si no es pot servir; `Baixada.tipus(byte[] inici) → String` (`ID3`/sincronia MP3 → `audio/mpeg`; `ftyp` → `audio/mp4`; si no, `application/octet-stream`); `Baixada.resol(String base, String location) → String`.
- `BaixadesPlugin` compleix el contracte de la Task 1.

- [ ] **Step 1: Tests que fallen** (`BaixadaTest`): `rang("bytes=100-", 1000)` → `{100, 999}`; `rang("bytes=100-199", 1000)` → `{100, 199}`; `rang("bytes=900-2000", 1000)` → `{900, 999}`; `rang("bytes=1000-", 1000)` → `null`; `idValid("../../x")` false; `tipus` dels tres casos; `resol("https://a/b/c.mp3", "/d.mp3")` → `https://a/d.mp3`, i `http://` absolut tal qual.
- [ ] **Step 2:** `./gradlew testDebugUnitTest` → FAIL.
- [ ] **Step 3:** Implementar:
  - `BaixadesPlugin`: un fil per baixada; `HttpURLConnection` amb redireccions a mà (10 com a molt; https→http també) i l'`ua` de la pàgina. Escriu `<id>.part`, i en acabar el reanomena a `<id>`. Avisos de `progres` cada 500 ms. Abans de començar, si `content-length` + 50 MB no hi cap, error `espai`. `cancela` atura la baixada i esborra el `.part`; `esborra` treu `<id>` i `<id>.img`. En carregar el connector esborra els `.part`.
  - `ClientRadio extends BridgeWebViewClient`: per a GET a `…/__baixades__/<id>[.img]` del mateix host que la pàgina (no de document) serveix el fitxer: 200 sencer, o 206 amb `Content-Range`, `Accept-Ranges`, `Content-Length` i el salt al byte. Si no, `super`. També com a `ServiceWorkerClient`, i si no és seu, delega en `bridge.getLocalServer()`.
  - `MainActivity`: `registerPlugin(BaixadesPlugin.class)`; després de `super.onCreate`, el client propi.
- [ ] **Step 4:** `./gradlew testDebugUnitTest` → PASS; `assembleDebug` → `dist/radio.apk` (server.url de Pages). Per a la prova: `dist/radio-proves.apk` amb `server.url = http://<IP del Mac>:8642/`, i després `capacitor.config.json` com era i `cap sync`.

### Task 5: Comprovació
- Navegador (servidor local, `localhost`): baixar un episodi amb CORS i veure el %, escoltar-lo des del desat (el candidat és `blob:`) i avançar-hi. Un iVoox → `nomesApp`. Esborrar-ne un i esborrar-ho tot. Aturar el servidor i recarregar: s'obre, «Descarregats» obert, i l'episodi sona. Recàrrega a mitja baixada: no queda res a mitges.
- Mòbil (l'usuari), en dues fases:
  1. Amb `radio-proves.apk` contra el Mac: baixar un iVoox i un altre, avançar-hi, esborrar.
  2. Després de publicar, amb `radio.apk` 1.1: mode avió, obrir l'app, sona el baixat.
