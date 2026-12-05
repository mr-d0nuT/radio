# Altavoces WiFi: reproducir la radio en el Sonos (y en otros altavoces)

Fecha: 2026-12-05 · Repo: `mr-d0nuT/radio` · Web: https://mr-d0nut.github.io/radio/

## Intención

El usuario usa la app desde **Android, iPhone y MacBook**. En casa tiene un **Sonos Beam (Gen 2)**
(modelo S31, sala "Altafulla", IP 192.168.1.24, en la misma WiFi que el MacBook). Quiere elegir un
altavoz de la WiFi y que la emisora suene allí, **como hace Spotify**: la app busca los altavoces,
los enseña en una lista, tocas uno y suena en él. Tiene que funcionar con **cualquier altavoz WiFi**,
no solo con Sonos.

Spotify lo consigue porque es una app instalada (puede buscar en la red local) y porque el altavoz
descarga la música por su cuenta: el móvil solo da la orden. Copiamos ese sistema.

## Objetivos

1. **Android: app instalada (APK)** con la radio dentro y una lista propia de altavoces de la WiFi:
   - **Sonos**, por UPnP local (SSDP + SOAP en el puerto 1400). El Beam 2 tiene que funcionar sí o sí.
   - **Altavoces y televisores DLNA/UPnP** (MediaRenderer con AVTransport), con el mismo mecanismo.
   - **Chromecast** y altavoces con Chromecast integrado (Google/Nest, JBL, Sony…), con el SDK de Cast
     de Android.
   - El altavoz reproduce el stream directamente: se puede bloquear el móvil y sigue sonando.
2. **Web (iPhone, Mac, Android con Chrome)**: un botón de altavoz que abre el selector del sistema:
   - Safari (iPhone/Mac): selector **AirPlay** (`webkitShowPlaybackTargetPicker`). El Beam 2 es AirPlay 2.
   - Chrome (Mac/Android): selector **Chromecast** (Cast Web Sender SDK, Default Media Receiver).
   - Donde no haya ninguno de los dos (Firefox), el botón no aparece.
3. Mientras suena en un altavoz, los controles de la app mandan en él: **play/pausa, volumen,
   emisora anterior/siguiente, cambiar de emisora** tocando la lista o las preferidas.
4. **Podcasts** también: un episodio se puede mandar al altavoz, empezando donde se dejó, con pausa
   y barra de avance (decisión de Claude: el usuario habló de "la radio", pero la app es de radio y
   podcasts, y Spotify hace las dos cosas).

## No objetivos

- App nativa de iPhone o Mac (exigiría cuenta de desarrollador de Apple; AirPlay ya cubre el Beam 2).
- AirPlay desde Android (los HomePod y altavoces solo-AirPlay no salen en Android).
- Agrupar o desagrupar salas de Sonos, ecualización del altavoz, alarmas: eso se hace en la app de Sonos.
- Login en la cuenta de Sonos o servidores propios. Todo es local, como hasta ahora
  ("sin servidor propio, sin cuentas").

## Anti-objetivos (sería un fracaso aunque funcione)

- Que el altavoz empiece a sonar solo al abrir la app. Nunca se conecta a un altavoz sin que el
  usuario lo toque.
- Que la reproducción normal en el dispositivo, la cadena de URLs alternativas, el ecualizador o el
  gadget flotante funcionen peor que hoy.
- Que la app de Android deje de recibir las mejoras de la web sin reinstalarla cada vez (ver diseño).

## Restricciones

- Una página web no puede buscar en la red local (ni SSDP ni mDNS) ni hablar con
  `http://192.168.x.x:1400` desde https (contenido mixto + CORS: Sonos no manda cabeceras CORS).
  Por eso la búsqueda y el control propios solo existen dentro de la app de Android.
- La web es un único `index.html` en GitHub Pages, con `mpg123.js` como fichero aparte. Se mantiene así.
- 10 idiomas en la interfaz (es, ca, fr, it, de, zh, ja, en, pt, ar). Cada texto nuevo va en todos.
- En el Mac no hay Java ni SDK de Android: hay que instalarlos (JDK 21 + command-line tools de
  Android, en el directorio del usuario, sin `sudo`). El usuario ya dio el visto bueno a ese coste.

## Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **A. Solo selectores del sistema en la web** (AirPlay / Cast) | Sin instalar nada | En Android no sale el Beam 2; la lista no es de la app |
| **B. Login en la cuenta de Sonos** (Control API en la nube + servidor intermedio) | Lista propia en cualquier dispositivo, incluso fuera de casa | Solo Sonos; cuenta de desarrollador de Sonos + servidor (Cloudflare) |
| **C. Programa puente en el Mac** | Lista propia de todo | Solo va con el Mac encendido; el móvil tendría que abrir una dirección local |
| **D. App de Android (clon del sistema de Spotify) + selectores del sistema en la web** | Lista propia, búsqueda real en la WiFi, cualquier altavoz Sonos/DLNA/Chromecast, sin cuentas ni servidor | Hay que instalar un APK en Android y las herramientas de Android en el Mac |

**Elegido: D.** El usuario pidió "clona su sistema" y dejó el cómo en manos de Claude ("si no
puedes, hacemos lo del login en Sonos; como te vaya mejor"). D es lo único que busca de verdad en
la WiFi y vale para cualquier altavoz; B queda como plan de reserva si el APK no fuera viable.

## Diseño

### 1. Módulo compartido `altaveus.js` (nuevo, junto a `index.html`)

Toda la lógica de Sonos/UPnP en JavaScript, en un fichero aparte (como `mpg123.js`), para poder
probarla en Node contra el Beam real. No sabe nada de Android: recibe un **transporte** con dos
operaciones, que en Android da el plugin nativo y en las pruebas da Node (`dgram` + `fetch`):

- `ssdp(searchTargets, timeoutMs)` → respuestas SSDP (`LOCATION`, `ST`, `SERVER`, `USN`, IP).
- `http({ url, method, headers, body, timeoutMs })` → `{ status, body }`.

Funciones:

- **Buscar**: M-SEARCH de `urn:schemas-upnp-org:device:ZonePlayer:1` y `…:MediaRenderer:1`; leer cada
  `device_description.xml`.
  - **Sonos**: preguntar `ZoneGroupTopology#GetZoneGroupState` y listar **salas**, no aparatos: solo los
    coordinadores visibles; se esconden los satélites (Sub, surrounds, pares estéreo,
    `Invisible="1"`). Si una sala está en un grupo, se muestra el grupo ("Altafulla + Cocina") y se
    habla con el coordinador.
  - **DLNA genérico**: los MediaRenderer con servicio AVTransport (excluyendo los Sonos, ya listados);
    nombre = `friendlyName`.
- **Reproducir**: `AVTransport#SetAVTransportURI` (con metadatos DIDL-Lite: título de la emisora,
  logotipo, clase `object.item.audioItem.audioBroadcast` para la radio y `audioItem.musicTrack` para
  episodios) y después `Play`.
  - **El formato exacto de la URI se decide probando en el Beam real**, no a ciegas. Candidatos para
    Sonos: `x-rincon-mp3radio://…` (lo que usan SoCo/node-sonos para radio), la URL https tal cual,
    la versión http, y `aac://…` para AAC. Igual que hace hoy `streamCandidates`, se prueba una cadena
    de candidatos y se comprueba con `GetTransportInfo` que el estado pasa a `PLAYING`; si no, se pasa
    al siguiente. El resultado de las pruebas queda documentado en el código.
  - Ventaja: el altavoz no está limitado por el contenido mixto, así que las emisoras solo-http
    también suenan en el altavoz.
- **Pausa / play / stop**: `Pause`, `Play`, `Stop`.
- **Volumen**: `RenderingControl#Get/SetVolume` (en Sonos agrupado, `GroupRenderingControl`).
- **Estado**: consultar `GetTransportInfo` (y `GetPositionInfo` para episodios) cada ~5 s mientras hay
  un altavoz activo, para enterarse si alguien lo para desde la app de Sonos. Sin suscripciones
  UPnP (necesitarían un servidor en el móvil).
- **Seek** en episodios: `Seek` con `REL_TIME`.

Errores de Sonos que hay que tratar: 701 (transición no disponible), 714 (tipo MIME ilegal → siguiente
candidato), 800 (no es el coordinador → volver a leer la topología).

### 2. App de Android (`app-android/`, Capacitor)

- Proyecto Capacitor (última versión estable) en la carpeta `app-android/` del repo, con su
  `package.json`, `capacitor.config.json` y el proyecto `android/`. `node_modules` y salidas de
  compilación en `.gitignore`.
- **La app carga la web publicada** (`server.url = https://mr-d0nut.github.io/radio/`) en lugar de
  una copia empaquetada. Decisión de Claude: el usuario mejora `index.html` a menudo, y así la app de
  Android recibe cada mejora sin reinstalar el APK. Solo hay que recompilarla si cambia el código
  nativo. `webDir` lleva una página mínima de "sin conexión". Se activa `allowMixedContent` para que,
  dentro de la app, las emisoras solo-http también suenen en el propio móvil.
- **Plugin nativo local `Altaveus`** (Java, registrado en `MainActivity`, sin paquete npm aparte):
  - `ssdp(...)`: socket UDP multicast a 239.255.255.250:1900 con `WifiManager.MulticastLock`.
  - `http(...)`: petición HTTP nativa (sin CORS ni contenido mixto). Se puede usar
    `CapacitorHttp.request` de Capacitor, pero **sin activar el parche global de `fetch`**: rompería
    la lectura en streaming que usa el análisis del ecualizador (`analitzaApart`).
  - **Chromecast** con el SDK de Cast de Android (`play-services-cast-framework`, Default Media
    Receiver `CC1AD845`): listar las rutas de MediaRouter, conectar, `RemoteMediaClient.load` con
    `STREAM_TYPE_LIVE` (radio) o `BUFFERED` (episodios), pausa/play/volumen/estado.
  - Permisos: `INTERNET`, `ACCESS_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE`,
    `ACCESS_NETWORK_STATE`; `NEARBY_WIFI_DEVICES` solo si alguna versión de Android lo pide para
    multicast.
- La web detecta que está dentro de la app con `window.Capacitor?.isNativePlatform()` y entonces el
  botón de altavoz abre la lista propia en vez del selector del sistema.
- **Segundo plano y pantalla bloqueada** (decisión de Claude, para no ir peor que Chrome en Android):
  mientras suena algo, en el móvil o en un altavoz, el plugin mantiene un *foreground service* con
  notificación multimedia (título, logotipo, play/pausa, anterior/siguiente), alimentada desde los
  datos que ya pone la web en `navigator.mediaSession`. Así el WebView no se duerme con el móvil
  bloqueado y los controles de la pantalla de bloqueo funcionan. Con un altavoz activo y la app
  delante, las **teclas de volumen** mueven el volumen del altavoz, como en Spotify.
- Se entrega un **APK de depuración** firmado con la clave de debug, para instalar a mano. Cómo
  llega al móvil (Release de GitHub, Google Drive o USB) se decide al final con el usuario.

### 3. Interfaz (en `index.html`)

- **Botón de altavoz** en la barra del reproductor, junto a "copiar enlace". Se ilumina en amarillo
  (`#ffd600`, el color de acento de la app) cuando suena en un altavoz.
- **En la app de Android**, el botón abre un panel desplegable con el mismo estilo que el de
  preferidas:

  ```
  ┌─ Reproducir en ─────────────── ⟳ ┐
  │ ✓ 📱 Este dispositivo             │
  │   🔊 Altafulla · Sonos Beam       │
  │   📺 Salón · Chromecast           │
  │   🔈 Samsung TV · DLNA            │
  │   Buscando…                       │
  └───────────────────────────────────┘
  ```

  La búsqueda empieza al abrir el panel; los altavoces aparecen a medida que responden. ⟳ busca otra vez.
- **En la web**, el botón abre directamente el selector de AirPlay o de Chromecast.
- Con un altavoz activo, el subtítulo del reproductor dice "▶ En Altafulla" (nuevo estado de
  `setStatus`), el disco gira, y play/pausa, volumen, anterior/siguiente y la lista mandan en el
  altavoz. Al cambiar de emisora se manda la nueva al mismo altavoz.
- **Volver a "Este dispositivo"** para el altavoz y sigue sonando en el móvil, como en Spotify.
- **Dos tipos de fallo** (decisión de Claude):
  - **El altavoz no responde** (apagado, otra WiFi): aviso (`toast`) "No se ha podido conectar con
    Altafulla" y se vuelve a "Este dispositivo" en pausa (no suena de golpe en el móvil).
  - **El altavoz responde pero no puede con esa emisora** (todas las variantes de URI rechazadas,
    típico con HLS o algún AAC): se sigue en el altavoz y el subtítulo dice "No suena en Altafulla".
    Antes se prueban también las alternativas de `findAlternatives` (otra URL de la misma emisora
    puede ser MP3), pero **no** se llama a `marcaOffline`: la emisora funciona, el problema es del
    altavoz, y no hay que ensuciar los datos de salud guardados.
- Se recuerda el último altavoz usado para ponerlo primero en la lista.
- **Al reabrir la app** (decisión de Claude): si el último altavoz sigue reproduciendo lo que le mandó
  esta app (su URI actual coincide con la última enviada), la app se vuelve a enganchar en silencio:
  "▶ En Altafulla" y los controles mandan en él. Esto no contradice el anti-objetivo: no empieza a
  sonar nada nuevo, solo recupera el control de lo que el usuario ya puso. Si el altavoz está parado
  o suena otra cosa, la app arranca en "Este dispositivo" como siempre.

### 4. Encaje con el reproductor actual

- Nuevo estado `destí` (`local` o `{ tipus, id, nom }`). Con un altavoz activo, `playStation` no llama
  a `loadCandidate` para el `<audio>` local: manda al altavoz la cadena de `streamCandidates(station)`
  más las variantes de URI del apartado 1. `togglePlay`, `setVolume` y `step` miran `destí` primero.
- El `<audio>` local se pausa mientras suena en un altavoz. El ecualizador: si el análisis aparte
  (`analitzaApart`) puede seguir leyendo el stream, se mantiene animado; si no, se queda quieto
  (decisión del constructor).
- **AirPlay en Safari**: un `<audio>` conectado a Web Audio (`createMediaElementSource`, modo CORS)
  puede no enviarse bien por AirPlay. Antes de abrir el selector se pasa el elemento a modo sin
  CORS (`useAudioMode(false)`), dentro del mismo gesto del usuario. Hay que comprobarlo en Safari del Mac.
- Textos nuevos (≈10: "Reproducir en", "Este dispositivo", "Buscando…", "En {sala}", "No se ha
  podido conectar con {sala}", "No hay altavoces en esta WiFi", etc.) en los 10 idiomas.

## Pruebas y verificación

- `altaveus.js` se prueba en Node desde el MacBook contra el **Beam real**: búsqueda, lista de
  salas, reproducir varias emisoras (MP3 https, MP3 solo-http, AAC, HLS, una de enacast), pausa,
  volumen y un episodio con seek. **Hará sonar el altavoz de casa**: se pide permiso al usuario antes.
- La web se prueba en el navegador (Chrome y Safari del Mac) para que nada de lo que ya existe se
  rompa, y el botón de AirPlay/Cast.
- El APK se compila en el Mac. La búsqueda multicast no funciona en el emulador de Android, así que
  la prueba final de la app es en el móvil Android del usuario, en casa.
- **Nada se publica en GitHub Pages hasta que el usuario lo apruebe** (decisión de Claude). Para
  probar en el móvil antes de publicar se compila un **APK de pruebas** que carga la web desde el
  Mac por la WiFi (`server.url = http://<IP del Mac>:<puerto>`). Cuando todo funciona y el usuario
  da el visto bueno, se publica la web y se compila el **APK definitivo** apuntando a GitHub Pages.
- El README se actualiza (qué hace, límites conocidos).

## Lo que queda en manos del constructor

- Nombres de funciones y organización interna de `altaveus.js` y del plugin.
- Iconos del panel y del botón, siguiendo el estilo SVG actual.
- Si el ecualizador sigue animado mientras suena en un altavoz.
- Versiones exactas de Capacitor, JDK, SDK de Android y del SDK de Cast.
