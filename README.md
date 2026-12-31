https://mr-d0nut.github.io/radio/

**App d'Android (`radio.apk`):** https://github.com/mr-d0nuT/radio/releases/latest/download/radio.apk

# Ràdio

Emissores de ràdio en directe i podcasts d'arreu del món, en un sol fitxer
HTML. Sense servidor propi, sense comptes i sense dependències: només
[Radio Browser](https://www.radio-browser.info/) per a les emissores i el
catàleg d'Apple per als podcasts.

## Què fa

- **15 països i 10 idiomes.** Les banderes canvien alhora la llista i la
  llengua de la interfície, i els noms de les regions es tradueixen.
- **Totes les emissores de cada país**, no una mostra: 6.504 als Estats
  Units, 1.092 a Espanya. Es pinten per tandes mentre baixes.
- **Podcasts per país**, amb la llista d'episodis, barra d'avanç i tot el
  que ja fa el reproductor.
- **Equalitzador real.** Llegeix l'espectre del so que sona amb la Web Audio
  API. Cinc estils; es canvien tocant-lo.
- **El fons es tenyeix** amb el color del logotip de l'emissora. Les que no
  en tenen, amb un color propi tret del seu nom.
- **Gadget flotant** per damunt de l'escriptori (Document Picture-in-Picture).
- **Preferits**, fins a deu d'emissores i deu de podcasts, per separat.
- **Es desa al dispositiu.** En tornar, la llista surt a l'instant i només
  es comprova si aquell país ha canviat: una consulta d'1,5 kB.
- **Altaveus de casa**: Sonos, DLNA, Chromecast i AirPlay. Vegeu més avall.

## Altaveus

Fa sonar la ràdio o el podcast en un altaveu de casa, com Spotify.

- **A l'app d'Android**, el botó de l'altaveu busca a la WiFi els **Sonos**
  (agrupats o amb Sub i surrounds: una sola entrada per sala), qualsevol
  altaveu o tele **DLNA/UPnP** i els **Chromecast**. Se'n tria un i l'emissora
  hi passa. El mòbil fa de comandament: play i pausa, canviar d'emissora,
  volum (també amb les tecles del mòbil) i avanç dels episodis. En tornar a
  obrir l'app, en recupera el control si l'altaveu encara sona el que li va
  enviar.
- **Amb el mòbil bloquejat** continua sonant, amb notificació i controls a la
  pantalla de bloqueig. El mode DJ, també.
- **Si l'app es tanca sola**, en tornar-la a obrir diu per què (Android 11 o
  més) i deixa compartir l'informe. Si no es comparteix, no surt del mòbil.
- **A la web** (iPhone, Mac), el mateix botó obre el selector del sistema:
  **AirPlay** a Safari (Sonos amb AirPlay 2 com el Beam, HomePod, Apple TV) i
  **Chromecast** a Chrome.

Una pàgina web no pot buscar aparells a la WiFi ni parlar-hi; per això, a
Android, cal l'app. És un embolcall mínim (Capacitor) que carrega aquesta
mateixa web de GitHub Pages: cada canvi a `index.html` li arriba sense
reinstal·lar res. Només cal recompilar-la si canvia el codi natiu
(`app-android/`).

Per instal·lar-la, descarrega [radio.apk](https://github.com/mr-d0nuT/radio/releases/latest/download/radio.apk) i obre-la al mòbil deixant que el navegador instal·li apps quan t'ho demani. És una APK de depuració, fora de la Play Store.

> Les compilacions més recents es generen automàticament a [GitHub Actions → Build radio.apk](https://github.com/mr-d0nuT/radio/actions/workflows/build-apk.yml) (artifact **`radio-apk`**).

## Detalls que costen de veure

Bona part de la feina és envoltar les febleses de les fonts:

- **Streams http en una pàgina https.** El navegador els bloqueja i no es pot
  desactivar. Es prova el mateix stream per https, després altres fitxes de
  la mateixa emissora, i si res funciona s'ofereix obrir-lo en una pestanya.
- **La redirecció d'enacast** perd les capçaleres CORS, i això deixava 46
  emissores sense equalitzador. S'hi va directament, saltant-la.
- **Canals de podcast il·legibles.** Un mateix programa sol tenir-ne més d'un;
  si el que dona Apple no es pot llegir, es proven els altres.
- **Feeds en ISO-8859-1.** `response.text()` sempre descodifica en UTF-8, així
  que els accents sortien trencats. Es llegeixen en cru i es descodifiquen amb
  la codificació que declaren.
- **Emissores penjades** que ni responen ni fallen: hi ha un temps màxim
  d'espera abans de passar a la següent.
- **Duplicats**: la mateixa emissora hi surt sovint dues vegades. Es filtren
  per stream i per nom.
- **Cada Sonos vol la URL a la seva manera.** `x-rincon-mp3radio://` amb la URL
  https sencera serveix per a MP3, AAC i HLS; `aac://`, només per a AAC. Es
  proven per ordre fins que una sona, i si cap no ho fa, altres fitxes de la
  mateixa emissora. L'ordre surt de proves amb un Beam de debò.
- **Un Sonos agrupat** només obeeix el coordinador del grup. Si en contesta un
  altre ("no sóc jo", error 800), es torna a llegir el grup i es repeteix.

## Emissores que no hi són

Radio Browser no ho té tot: **25 ràdios municipals catalanes** hi falten
(Esparreguera, Granollers, Vic, Cambrils...). Venen incloses. Amb el botó **+**
en pots afegir qualsevol altra amb el nom i la URL del stream.

Per als podcasts en català, Apple no té botiga catalana, així que es busca per
productora — Catalunya Ràdio, RAC1, La Sotana, VilaWeb — i es filtra.

## Límits coneguts

- El gadget flotant *always-on-top* només va a Chrome i Edge 116+. A Safari i
  Firefox s'obre en una finestra a part; a iOS no hi és.
- L'equalitzador necessita que el servidor de l'emissora enviï capçaleres CORS.
  Les que no ho fan sonen igual, però sense barres.
- A iOS el volum és de maquinari: els controls s'amaguen sols.
- El llistat de podcasts és el top 100 de cada país. Per a la resta, el cercador
  arriba a tot el catàleg.
- Des de Chrome al Mac no es pot enviar res al Sonos (Chrome no té AirPlay i el
  Sonos no és Chromecast): cal Safari. Des d'Android no es pot enviar a un
  HomePod.
- Algunes emissores HLS (`.m3u8`) no sonen en alguns Sonos. Aleshores surt
  "No sona a {sala}" i es queda a l'altaveu.
- La cerca d'altaveus no funciona a l'emulador d'Android: no hi passa el
  multicast.

## Desenvolupar

```
npm test                                 # proves (Node 24)
node tools/servidor-prova.mjs --pont     # la web a la WiFi; amb ?pont=1, altaveus des del Mac
node tools/prova-beam.mjs cerca          # parlar amb els altaveus des del terminal
cd app-android && npm run apk            # compilar l'APK (cal el JDK 21 i l'SDK d'Android)
node pc/compila.mjs node-v24.14.0-win-x64.zip   # l'app per a Windows (el zip oficial del Node, de nodejs.org)
```

---

©mr_d0nuT
