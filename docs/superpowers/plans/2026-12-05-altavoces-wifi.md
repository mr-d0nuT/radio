# Altavoces WiFi Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Elegir un altavoz de la WiFi (Sonos, DLNA, Chromecast) y que la emisora o el episodio suene allí, desde una app de Android, y desde la web con los selectores AirPlay/Cast del sistema.

**Architecture:** Toda la lógica UPnP/Sonos vive en `altaveus.js` (JS puro, transporte inyectable), probada en Node contra el Beam real. `index.html` añade un "destino" (`destí`) al reproductor y un panel de altavoces. Una app Capacitor en `app-android/` carga la web publicada y aporta un plugin nativo `Altaveus` (SSDP, HTTP, Cast, notificación). Un servidor de desarrollo con puente (`tools/servidor-prova.mjs`) permite probar la interfaz completa desde el navegador del Mac contra el Beam.

**Tech Stack:** HTML/JS sin build, Node 24 (`node --test`), Capacitor 9.1, Java (Android), Google Cast SDK (`play-services-cast-framework`), Cast Web Sender SDK, AirPlay de WebKit.

**Spec:** `docs/superpowers/specs/2026-12-05-altavoces-wifi-design.md`

## Global Constraints

- La web sigue siendo `index.html` + ficheros sueltos en la raíz (`mpg123.js`, ahora también `altaveus.js`). Sin build ni dependencias npm en la web.
- Textos nuevos en los 10 idiomas: es, ca, fr, it, de, zh, ja, en, pt, ar, en un bloque `ALTAVEUS_TEXT` fusionado en `i18nExtra` como `POD_TEXT`.
- Color de acento `#ffd600`. Iconos SVG en línea con el estilo actual (`stroke="currentColor"`, `stroke-width="2"`).
- Nunca empezar a sonar en un altavoz sin un toque del usuario. El re-enganche al reabrir solo recupera el control si la URI actual del altavoz es la última que mandó esta app.
- Altavoz que no responde → `toast` + volver a `local` en pausa. Altavoz que rechaza la emisora → seguir en el altavoz, estado "No suena en {sala}", sin `marcaOffline`.
- No activar el parche global de `fetch` de CapacitorHttp.
- Nada se sube a GitHub (ni push ni Pages) sin el visto bueno del usuario.
- Sonos: hablar siempre con el coordinador del grupo; esconder miembros `Invisible="1"` y satélites.
- Volumen en la API: entero 0–100 para UPnP; 0–1 para Cast (el controlador de `index.html` convierte).

## Review Focus

1. **Beam agrupado o con satélites (Sub/surrounds)**: la lista muestra una sola entrada por grupo y las órdenes van al coordinador. → Task 1, prueba `parseTopologia agrupa y esconde satélites`.
2. **Emisora que el altavoz no puede reproducir (HLS, AAC raro)**: se prueban todas las variantes y alternativas, se queda en el altavoz con "No suena en {sala}" y no se toca la salud guardada. → Task 2 `reprodueix devuelve rebutjat` + Task 3 `rechazo no llama a marcaOffline`.
3. **Altavoz apagado a mitad de reproducción**: la consulta de estado falla → aviso y vuelta a local en pausa, sin sonar de golpe en el móvil. → Task 3 `altavoz inabastable vuelve a local en pausa`.
4. **Nombres con `&`, `<`, comillas o acentos** (p. ej. "Ràdio Sant Boi & Co"): DIDL bien escapado dentro del SOAP. → Task 1 `didl escapa caracteres`, Task 2 `SOAP doble escape`.
5. **Cambiar de emisora deprisa mientras el altavoz aún prueba variantes**: una cadena vieja no puede pisar a la nueva. → Task 3 `cadena antigua se descarta`.

---

### Task 1: `altaveus.js` — parsers, variantes de URI y DIDL (puros)

**Files:**
- Create: `altaveus.js`
- Create: `test/altaveus-pur.test.mjs`
- Create: `test/fixtures/beam-descripcio.xml` (capturado del Beam real, `http://192.168.1.24:1400/xml/device_description.xml`)
- Create: `test/fixtures/beam-topologia.xml` (respuesta SOAP real de `GetZoneGroupState`)
- Create: `test/fixtures/topologia-grup.xml` (sintético: grupo Altafulla+Cocina, con Sub y dos surrounds `Invisible="1"`)
- Create: `test/fixtures/dlna-descripcio.xml` (sintético: MediaRenderer genérico con AVTransport y RenderingControl, `URLBase` ausente)
- Create: `package.json` (raíz, solo `{"private":true,"scripts":{"test":"node --test test/"}}`)

**Interfaces:**
- Produces (en `globalThis.Altaveus` y `module.exports`):
  - `parseDescripcio(xml: string, location: string) → { udn, nom, model, fabricant, esSonos: bool, serveis: { avTransport?: url, rendering?: url, grupRendering?: url, topologia?: url } }` — URLs absolutas resueltas contra `URLBase` o `location`.
  - `parseTopologia(xml: string) → Array<{ id: coordinatorUUID, nom: string, ipCoordinador: string, membres: string[] }>` — `nom` = salas visibles unidas con " + ", coordinador primero.
  - `variantsUri(url: string, opcions: { episodi: bool }) → string[]` — sin duplicados, en orden de prueba.
  - `didl({ titol, logo, uri, episodi }) → string` — XML escapado una vez.
  - `escapaXml(s: string) → string`.

- [ ] **Step 1: Capturar fixtures del Beam** con `curl` (lectura, no suena nada) y escribir los dos sintéticos.
- [ ] **Step 2: Escribir las pruebas que fallan**

```js
test('parseDescripcio lee el Beam', () => {
  const d = parseDescripcio(beamXml, 'http://192.168.1.24:1400/xml/device_description.xml');
  assert.equal(d.esSonos, true); assert.equal(d.model, 'Sonos Beam');
  assert.equal(d.serveis.avTransport, 'http://192.168.1.24:1400/MediaRenderer/AVTransport/Control');
  assert.equal(d.serveis.topologia, 'http://192.168.1.24:1400/ZoneGroupTopology/Control');
});
test('parseDescripcio DLNA sin URLBase resuelve contra location', ...)  // avTransport absoluta con host:puerto de location
test('parseTopologia del Beam real', () => {
  assert.deepEqual(parseTopologia(beamTopo).map(g => g.nom), ['Altafulla']);
  assert.equal(parseTopologia(beamTopo)[0].ipCoordinador, '192.168.1.24');
});
test('parseTopologia agrupa y esconde satélites', () => {
  const g = parseTopologia(grupXml);
  assert.equal(g.length, 1); assert.equal(g[0].nom, 'Altafulla + Cocina');
});
test('variantsUri radio https mp3', () => {
  assert.deepEqual(variantsUri('https://a.b/c.mp3', { episodi: false }).slice(0, 2),
    ['x-rincon-mp3radio://a.b/c.mp3', 'https://a.b/c.mp3']);  // orden provisional; Task 2 lo fija con el Beam
});
test('variantsUri episodio no usa x-rincon-mp3radio', ...)
test('didl escapa caracteres', () => {
  const x = didl({ titol: 'Ràdio <Sant> Boi & "Co"', logo: '', uri: 'https://a/b?x=1&y=2', episodi: false });
  assert.match(x, /Ràdio &lt;Sant&gt; Boi &amp; &quot;Co&quot;/);
  assert.match(x, /object\.item\.audioItem\.audioBroadcast/);
});
```

- [ ] **Step 3: Ejecutar** `npm test` → FAIL (`Altaveus` sin definir).
- [ ] **Step 4: Implementar** en `altaveus.js`. Parseo XML con `DOMParser` si existe y, en Node, con un parser mínimo por expresiones regulares de etiquetas planas (los documentos UPnP son simples; no añadir dependencias). La topología llega escapada dentro del SOAP: desescapar antes de parsear. Variantes iniciales: radio → `x-rincon-mp3radio://<sin esquema>`, URL original, versión `http:` si era https, `aac://<URL>` si la URL contiene `aac`; episodio → URL original y versión `http:`.
- [ ] **Step 5: Ejecutar** `npm test` → PASS.
- [ ] **Step 6: Commit** `feat(altaveus): parsers UPnP, variantes de URI y DIDL`.

### Task 2: `altaveus.js` — búsqueda y control SOAP; transporte Node; prueba en el Beam

**Files:**
- Modify: `altaveus.js`
- Create: `test/altaveus-control.test.mjs`
- Create: `tools/transport-node.mjs` (`ssdp` con `node:dgram`, `http` con `fetch` + `AbortSignal.timeout`)
- Create: `tools/prova-beam.mjs` (CLI: `cerca`, `toca <url> [titol]`, `pausa`, `continua`, `atura`, `volum [n]`, `estat`)

**Interfaces:**
- Consumes: Task 1.
- Produces: `Altaveus.crea(transport) → api`, con
  - `transport.ssdp(targets: string[], timeoutMs: number) → Promise<Array<{ ip, location, st, server, usn }>>`
  - `transport.http({ url, method, headers, body, timeoutMs }) → Promise<{ status: number, body: string }>` (lanza si no hay respuesta)
  - `api.cerca({ timeoutMs = 3000 }) → Promise<Altaveu[]>`; `Altaveu = { id, nom, model, tipus: 'sonos'|'dlna', serveis }`. Sonos: uno por grupo (Task 1). DLNA: MediaRenderers con `avTransport` que no sean Sonos.
  - `api.reprodueix(a, { urls: string[], titol, logo, episodi, inici = 0, esCancelat = () => false }) → Promise<{ ok: true, uri } | { ok: false, motiu: 'inabastable' | 'rebutjat' }>` — para cada URL × `variantsUri`: `SetAVTransportURI` + `Play`; espera hasta 6 s a que `GetTransportInfo` dé `PLAYING`; si es episodio e `inici > 0`, `Seek REL_TIME`. Para si `esCancelat()`.
  - `api.pausa(a)`, `api.continua(a)`, `api.atura(a)` → `Promise<void>`
  - `api.volum(a) → Promise<number>`, `api.posaVolum(a, n: 0..100) → Promise<void>` (Sonos agrupado: `GroupRenderingControl`)
  - `api.estat(a) → Promise<{ estat: 'PLAYING'|'PAUSED_PLAYBACK'|'STOPPED'|'TRANSITIONING'|'NO_MEDIA_PRESENT', uri: string, posicio: number, durada: number }>`
  - `api.salta(a, segons: number) → Promise<void>`
  - Errores: `AltaveuError { codi: 'inabastable' | 'upnp', upnp?: number }`. 800 → releer topología y reintentar una vez con el coordinador nuevo.

- [ ] **Step 1: Pruebas que fallan** con un transporte falso que registra peticiones y responde desde un mapa `SOAPACTION → XML`:

```js
test('reprodueix manda SetAVTransportURI y Play al coordinador', ...)   // acción, URL de control y CurrentURI = primera variante
test('reprodueix pasa a la siguiente variante tras 714', ...)           // 1ª variante → fault 714, 2ª → PLAYING; ok:true, uri = 2ª
test('reprodueix devuelve rebutjat si todas fallan', ...)               // { ok:false, motiu:'rebutjat' }
test('reprodueix devuelve inabastable si el transporte lanza', ...)     // { ok:false, motiu:'inabastable' }
test('reprodueix se detiene si esCancelat', ...)                        // ninguna petición tras cancelar
test('SOAP doble escape', ...)  // CurrentURIMetaData contiene '&amp;lt;Sant&amp;gt;' y CurrentURI '&amp;' en la query
test('cerca agrupa Sonos y añade DLNA', ...)                            // 2 respuestas SSDP del Beam + 1 DLNA → ['Altafulla', 'Samsung TV']
test('posaVolum limita a 0..100', ...)                                  // posaVolum(a, 140) → DesiredVolume 100
```

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implementar** `crea` y las funciones de control. SOAP: sobre `s:Envelope` estándar, cabeceras `Content-Type: text/xml; charset="utf-8"` y `SOAPACTION: "urn:schemas-upnp-org:service:<Servei>:1#<Accio>"`; fault → leer `<errorCode>`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Prueba real en el Beam** (el usuario lo autorizó; suena en casa): `node tools/prova-beam.mjs cerca`, y `toca` con una emisora de cada tipo: MP3 https (`https://streaming.enacast.com/radioblanes128.mp3`), una solo-http de Radio Browser, una AAC y una HLS (`.m3u8`), más un episodio MP3 con `inici`. Apuntar qué variante funciona en cada caso. Probar `pausa`, `volum 15`, `estat`, `atura`. Dejar el volumen como estaba.
- [ ] **Step 6: Fijar el orden de `variantsUri`** según lo observado, actualizar su prueba de Task 1, y documentar el resultado en un comentario sobre `variantsUri`.
- [ ] **Step 7:** `npm test` → PASS. **Commit** `feat(altaveus): búsqueda y control UPnP de Sonos y DLNA`.

### Task 3: `index.html` — destino, panel de altavoces y servidor de pruebas con puente

**Files:**
- Modify: `index.html` (marcado del botón junto a `#btn-copy-link` ~línea 737; nuevo panel; bloque `ALTAVEUS_TEXT` tras `OFFLINE_TEXT` ~línea 968; lógica nueva antes de `function playStation` ~línea 4222; ganchos en `playStation`, `togglePlay`, `setVolume`, `step`, `setStatus`)
- Create: `tools/servidor-prova.mjs` (sirve la raíz del repo en `0.0.0.0:8642`; con `--pont` expone `POST /__pont/ssdp` y `POST /__pont/http` usando `tools/transport-node.mjs`, y solo deja pasar destinos con IP privada)
- Create: `test/desti.test.mjs`

**Interfaces:**
- Consumes: `Altaveus.crea`, `api.*` (Task 2); plugin nativo `Capacitor.Plugins.Altaveus` (Task 5/6, opcional en esta tarea).
- Produces (globales del script de `index.html`):
  - `let destí = null` (`null` = este dispositivo) o `{ tipus: 'sonos'|'dlna'|'cast', id, nom, altaveu }`.
  - `transportAltaveus() → transport | null` — nativo si `window.Capacitor?.isNativePlatform?.()`; puente HTTP si la página se sirve desde `servidor-prova` con `?pont=1`; si no, `null` (web normal → selectores del sistema, Task 4).
  - `controlador(desti) → { reprodueix(opts), pausa(), continua(), atura(), volum(), posaVolum(n0a100), estat(), salta(s) }` — UPnP vía `Altaveus.crea(transport)`; Cast vía plugin (Task 6).
  - `obreAltaveus()` / `tancaAltaveus()` — panel; `triaDesti(d | null)` — cambiar de destino.
  - `setStatus('remot')`, `setStatus('remotFalla')` — "▶ En {sala}" / "No suena en {sala}".
  - `localStorage.radioDesti = JSON.stringify({ tipus, id, nom, uri })` — último altavoz y última URI enviada.
- Lógica, en pocas líneas:
  - `playStation` con `destí` → no llama a `loadCandidate`; pausa el `<audio>` local; llama a `reprodueix` con `streamCandidates(station)` y un `generacio` creciente (`esCancelat = () => gen !== generacio`); si `rebutjat`, prueba `findAlternatives` antes de rendirse; nunca `marcaOffline`.
  - Sondeo cada 5 s de `estat()`: falla → `inabastable`; `STOPPED`/otra URI → mostrar pausa y soltar el control sin desconectar nada.
  - `triaDesti(null)` → `atura()` del altavoz y `playStation(currentStation, true)` en local.
  - Al arrancar: si hay `radioDesti` y `transportAltaveus()`, `estat()` en silencio; si `uri` coincide y está `PLAYING`, re-enganchar.
  - Con `destí`, el deslizador de volumen y la tecla M mandan en el altavoz (`volum()` al conectar para situar el deslizador).

- [ ] **Step 1: Pruebas que fallan** en `test/desti.test.mjs`. Extraer la lógica pura de decisión a funciones pequeñas de `altaveus.js` para poder probarlas sin DOM: `Altaveus.decideixEstat({ resultat, estat, uriEnviada }) → 'sona' | 'pausa' | 'rebutjat' | 'inabastable' | 'perdut'` y `Altaveus.potReenganxar(guardat, estat) → bool`.

```js
test('altavoz inabastable vuelve a local en pausa', ...)   // decideixEstat({resultat:{ok:false,motiu:'inabastable'}}) === 'inabastable'
test('rechazo no llama a marcaOffline', ...)               // 'rebutjat'; y en index.html la rama 'rebutjat' no contiene marcaOffline (grep en la prueba)
test('cadena antigua se descarta', ...)                    // dos reprodueix con transporte lento: solo la 2ª URI se manda tras cancelar la 1ª
test('reenganche solo si la URI coincide y suena', ...)    // potReenganxar({uri:'x'}, {estat:'PLAYING', uri:'x'}) true; uri distinta o STOPPED → false
test('otra URI en el altavoz = perdut', ...)               // decideixEstat({estat:{estat:'PLAYING',uri:'y'}, uriEnviada:'x'}) === 'perdut'
```

- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** implementar esas dos funciones → `npm test` PASS.
- [ ] **Step 4: Implementar** `servidor-prova.mjs` y la interfaz en `index.html`: botón de altavoz (oculto si `transportAltaveus()` es `null` y no hay selector del sistema), panel con el aspecto del spec (búsqueda al abrir, resultados a medida que llegan, ⟳, "Este dispositivo" marcado por defecto, último altavoz primero), estados, ganchos y textos en los 10 idiomas.
- [ ] **Step 5: Verificar en el navegador del Mac** con `node tools/servidor-prova.mjs --pont` y `http://localhost:8642/?pont=1`: abrir panel → sale "Altafulla"; tocarlo → suena en el Beam con el subtítulo "▶ En Altafulla"; cambiar de emisora, pausa, volumen; HLS → "No suena en Altafulla" y sigue en el altavoz; volver a "Este dispositivo" → para el Beam y suena en el Mac; recargar la página con el Beam sonando → re-engancha. Sin `?pont=1`, la app se comporta como hoy (reproducción local, ecualizador, preferidas).
- [ ] **Step 6:** `npm test` → PASS. **Commit** `feat: reproducir en altavoces de la WiFi desde la app`.

### Task 4: Web — selectores AirPlay y Chromecast del sistema

**Files:**
- Modify: `index.html`

**Interfaces:**
- Consumes: botón de altavoz y `destí` de Task 3.
- Produces: `selectorSistema() → 'airplay' | 'cast' | null`; con `transportAltaveus() === null`, el botón llama a `obreSelectorSistema()`.
  - AirPlay: `useAudioMode(false)` (sin CORS) y `audio.webkitShowPlaybackTargetPicker()` en el mismo gesto; `webkitcurrentplaybacktargetiswirelesschanged` → icono amarillo y subtítulo "▶ AirPlay".
  - Cast: cargar bajo demanda `https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1`, `receiverApplicationId = chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID`; al conectar, `destí = { tipus: 'castweb', … }` con su propio `controlador` (`RemotePlayerController`), mismo flujo que Task 3.
- [ ] **Step 1: Implementar.**
- [ ] **Step 2: Verificar** en Chrome del Mac (botón visible, abre el diálogo de Cast; sin Chromecast en casa la lista sale vacía y no hay errores en consola) y en Safari del Mac (abre el selector AirPlay con "Altafulla"; elegirlo suena en el Beam). Firefox: botón oculto.
- [ ] **Step 3: Commit** `feat: botón de altavoz con AirPlay y Chromecast en la web`.

### Task 5: App de Android — proyecto, plugin SSDP/HTTP, APK de pruebas

**Files:**
- Create: `app-android/package.json`, `app-android/capacitor.config.json`, `app-android/www/index.html` (página "sin conexión"), `app-android/android/**` (generado por `npx cap add android`)
- Create: `app-android/android/app/src/main/java/cat/mrdonut/radio/AltaveusPlugin.java`
- Modify: `app-android/android/app/src/main/java/cat/mrdonut/radio/MainActivity.java` (`registerPlugin(AltaveusPlugin.class)` antes de `super.onCreate`)
- Modify: `app-android/android/app/src/main/AndroidManifest.xml` (permisos del spec + `usesCleartextTraffic="true"`)
- Create: `.gitignore` (`node_modules/`, `app-android/android/**/build/`, `app-android/android/.gradle/`, `*.apk` fuera de `dist/`)

**Interfaces:**
- Produces (JS: `Capacitor.Plugins.Altaveus`):
  - `ssdp({ targets: string[], timeoutMs: number }) → { respostes: [{ ip, location, st, server, usn }] }` — con `MulticastLock`.
  - `http({ url, method, headers, body, timeoutMs }) → { status, body }` — `HttpURLConnection`; rechaza con código `INABASTABLE` si no conecta.
- Config: `appId: "cat.mrdonut.radio"`, `appName: "Ràdio"`, `server.url` según variante (`http://<IP del Mac>:8642` para pruebas, `https://mr-d0nut.github.io/radio/` definitivo), `server.cleartext: true` en pruebas, `android.allowMixedContent: true`. Iconos desde `icon-512.png`.
- [ ] **Step 1: Instalar herramientas** sin `sudo`: `brew install openjdk@21` y `brew install --cask android-commandlinetools`; `sdkmanager` con la plataforma y build-tools que pida Capacitor 9.1; aceptar licencias del SDK (las de Google para el SDK de Android, necesarias para compilar).
- [ ] **Step 2: Crear el proyecto** (`npm i @capacitor/core@9.1.0 @capacitor/android@9.1.0 @capacitor/cli@9.1.0`, `npx cap add android`) y el plugin.
- [ ] **Step 3: Compilar** `./gradlew assembleDebug` → `BUILD SUCCESSFUL`; copiar a `app-android/dist/radio-proves.apk`.
- [ ] **Step 4: Verificar en emulador si cabe** (imagen arm64; la búsqueda multicast no funciona en el emulador, pero sí `http` al Beam): la app abre la web del servidor de pruebas y `Capacitor.Plugins.Altaveus.http` lee `device_description.xml` del Beam. Si no hay emulador, verificar al menos que el APK contiene el plugin (`aapt dump` / `unzip -l`).
- [ ] **Step 5: Commit** `feat(android): app Capacitor con búsqueda SSDP y HTTP nativo`.

### Task 6: Android — Chromecast nativo

**Files:**
- Create: `app-android/android/app/src/main/java/cat/mrdonut/radio/CastOptionsProvider.java`, `CastControl.java`
- Modify: `AltaveusPlugin.java`, `AndroidManifest.xml` (meta-data `OPTIONS_PROVIDER_CLASS_NAME`), `app/build.gradle` (`com.google.android.gms:play-services-cast-framework` y `androidx.mediarouter:mediarouter`)
- Modify: `index.html` (`controlador` para `tipus: 'cast'`; resultados Cast en el panel)

**Interfaces:**
- Produces (plugin): `castRutes({ timeoutMs }) → { rutes: [{ id, nom, model }] }`; `castReprodueix({ id, url, titol, logo, viu: bool, inici, contentType }) → { ok }`; `castControl({ accio: 'pausa'|'continua'|'atura'|'desconnecta' })`; `castVolum({ nivell: 0..1 })`; `castEstat() → { connectat, estat: 'PLAYING'|'PAUSED'|'BUFFERING'|'IDLE', posicio, durada, id, url }`. Receptor: Default Media Receiver `CC1AD845`; `STREAM_TYPE_LIVE` si `viu`, `BUFFERED` si no.
- [ ] **Step 1: Implementar.** Todo lo de MediaRouter/CastContext en el hilo principal.
- [ ] **Step 2: Compilar** → `BUILD SUCCESSFUL`. (Sin Chromecast en casa: la prueba real queda para quien tenga uno; se comprueba que la lista sin rutas no da errores.)
- [ ] **Step 3: Commit** `feat(android): Chromecast con el SDK de Cast`.

### Task 7: Android — segundo plano, notificación y teclas de volumen

**Files:**
- Create: `app-android/android/app/src/main/java/cat/mrdonut/radio/ReproService.java` (foreground service `mediaPlayback` con `MediaSessionCompat` y notificación `MediaStyle`)
- Modify: `AltaveusPlugin.java`, `MainActivity.java` (`dispatchKeyEvent` para volumen), `AndroidManifest.xml` (`FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `POST_NOTIFICATIONS`, `WAKE_LOCK`, declaración del servicio)
- Modify: `index.html` (llamar a `notificacio` cuando cambia lo que suena o el estado; escuchar `mediaBoto` y `teclaVolum`)

**Interfaces:**
- Produces (plugin): `notificacio({ titol, subtitol, logo, sona: bool })` arranca/actualiza el servicio; `notificacio({ atura: true })` lo para. Eventos `mediaBoto { accio: 'play'|'pausa'|'seguent'|'anterior' }` y `teclaVolum { delta: 1 | -1 }`. `volumTecles({ actiu: bool })` — solo con `destí` activo y la app delante; paso de 5 en la escala 0–100.
- [ ] **Step 1: Implementar.** Pedir `POST_NOTIFICATIONS` la primera vez que suena algo (Android 13+).
- [ ] **Step 2: Compilar** → `BUILD SUCCESSFUL`; si hay emulador: bloquear pantalla con una emisora sonando en local, sigue sonando y la notificación tiene play/pausa.
- [ ] **Step 3: Commit** `feat(android): sigue sonando en segundo plano, con notificación y teclas de volumen`.

### Task 8: README, APK definitivo y entrega

**Files:**
- Modify: `README.md` (apartado "Altavoces": qué hace en Android y en la web, cómo instalar el APK, límites: Beam desde Chrome del Mac no, HomePod desde Android no, HLS puede no sonar en Sonos)
- Modify: `app-android/capacitor.config.json` (`server.url` definitivo)
- [ ] **Step 1:** Revisión del conjunto con un revisor nuevo (`superpowers:requesting-code-review`) y corregir lo que encuentre.
- [ ] **Step 2:** `npm test` → PASS; compilar APK definitivo → `app-android/dist/radio.apk`.
- [ ] **Step 3: Commit** `docs: altavoces WiFi en el README`.
- [ ] **Step 4:** Preguntar al usuario por publicar (push a `main` = la web en Pages) y por cómo pasar el APK al móvil.
