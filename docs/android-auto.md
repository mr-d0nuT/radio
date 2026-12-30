# Ràdio en Android Auto (app 2.3)

## Qué hay en la pantalla del coche

- **Cuatro pestañas** (Android Auto no enseña más):
  - **Radio**: tus preferidas a la vista y, encima, las carpetas Recientes y Emisoras (por países).
  - **Podcasts**: los preferidos, los de la app y la carpeta «Descargados».
  - **Spotyseek**: «Todo mezclado», tus favoritas, todas las canciones, cada lista y las carpetas del teléfono que hayas añadido.
  - **DJ**: con qué quieres que pinche: lo que marcaste en el DJ del móvil, toda la biblioteca, las favoritas o una lista. Un toque y empieza.

  Spotyseek y DJ salen cuando hay canciones en el teléfono. Para el DJ hacen falta dos como mínimo.
- **Un podcast se abre** y muestra sus últimos 50 episodios: el móvil lee el canal RSS directamente.
- **Controles**: play/pausa, siguiente y anterior (dentro de la lista de donde sale lo que suena), y la cola con esa lista.
- **Corazón**: añade o quita de las preferidas la emisora o la canción que suena (las canciones de una carpeta del teléfono no tienen corazón, igual que en la app). Si la web está cerrada, se apunta y la web lo aplica al abrirse.
- **Temporizador para dormir**: cada toque cambia entre 15, 30, 60 y 90 minutos y apagado.
- **Episodios**: barra de progreso, −15 s y +30 s. Se acuerda de por dónde ibas, y los descargados suenan desde el móvil.
- **Canciones**: barra de progreso, siguiente y anterior dentro de la lista, y un botón para mezclar el orden. Al acabar una, viene la siguiente.
- **DJ**: «siguiente» mezcla ya la canción que viene. Otro botón cambia la intensidad (PRECISO, CLUB, FESTIVAL). Bajo el título se lee qué canción viene o con qué técnica está mezclando.
- **Voz para el DJ**: «Pon DJ en Ràdio», «DJ festival» o «DJ» y el nombre de una lista.
- **Búsqueda**: la lupa y la voz («Pon Catalunya Ràdio en Ràdio») buscan en lo que tienes, canciones incluidas, y en Radio Browser.
- **Metadatos**: el nombre de la emisora y, si la web conoce la canción, la canción debajo.
- **Carátula**: el logo de cada emisora dentro de un disco de vinilo, como el de la app, pero quieto: en el coche no se puede animar nada. Si la emisora no tiene logo, el disco lleva su inicial sobre el amarillo de la app. Este disco también sale en el reproductor de la pantalla de bloqueo del móvil.

### Quién hace sonar cada cosa

Lo que se elige en el coche lo hace sonar siempre la app, no la página: por cable, Android Auto no se lleva el sonido de la página (`QuiSona.java`).

- **Emisoras, episodios y canciones**: el reproductor propio (`ReproNatiu.java`). Las canciones se leen del teléfono y no gastan datos. Funcionan con la app cerrada.
- **DJ**: el motor es el mismo de la app, dentro de una página sin pantalla (`cotxe.html`, `cotxe.js`) que abre el servicio. El sonido llega a trozos a la app y sale por un `AudioTrack` (`DJCotxe.java`). También funciona con la app cerrada.

Nunca suenan dos cosas a la vez. Si después le das al play en la app, la app toma el relevo.

### Lo que Android Auto no permite

Google no deja que una app de música dibuje su propia pantalla en el coche. Por eso se quedan en el móvil:

- el ecualizador, las visualizaciones y el disco que gira;
- elegir altavoces (Sonos, Chromecast);
- los platos del DJ y sus mandos;
- buscar y descargar canciones en Spotyseek: en el coche solo está lo que ya tienes guardado;
- añadir emisoras propias;
- la búsqueda de podcasts nuevos.

Con la app cerrada, el reproductor propio no sabe la canción que suena. La canción solo sale cuando suena la web.

## 1. Instalar

1. **Publicar la web** (push de `HEAD:main`) antes que el APK. La app carga la web de Pages, y es ella la que pasa las listas al coche.
2. **El APK** está en `app-android/android/app/build/outputs/apk/debug/app-debug.apk`. Puedes instalarlo desde el release o directamente por cable:

   ```bash
   /opt/homebrew/share/android-commandlinetools/platform-tools/adb install -r app-android/android/app/build/outputs/apk/debug/app-debug.apk
   ```

   Si Android dice que la firma no coincide, **no desinstales** la app: perderías las preferidas, que viven en la app. Avisa antes.
3. **Abre la app una vez** con la web nueva para que mande las listas al coche. A partir de ahí, se actualizan solas cada vez que cambian.

## 2. Activar Android Auto para una app que no viene de Play Store

Android Auto solo muestra apps de Play Store, salvo que actives sus ajustes de desarrollador:

1. En el móvil, abre los **ajustes de Android Auto**. Según el móvil están en *Ajustes → Dispositivos conectados → Preferencias de conexión → Android Auto*, o en *Ajustes → Aplicaciones → Android Auto*.
2. Baja hasta **Versión** y tócala unas **10 veces**, hasta que pregunte si quieres activar los ajustes de desarrollador. Acepta.
3. Menú **⋮** (arriba a la derecha) → **Ajustes de desarrollador** → marca **Fuentes desconocidas** («Unknown sources»).
4. De vuelta en los ajustes de Android Auto → **Personalizar menú de aplicaciones** (o «Launcher»): comprueba que **Ràdio** está marcada.
5. Si Ràdio no aparece, fuerza el cierre de Android Auto (*Ajustes → Aplicaciones → Android Auto → Forzar detención*) y vuelve a conectar.

## 3. Probar en el Mac con el Desktop Head Unit (DHU)

El DHU es un «coche» de Google que se abre en una ventana del Mac.

1. **Instalarlo** (una vez, necesita internet):

   ```bash
   sdkmanager "extras;google;auto"
   ```

2. **En el móvil**:
   - Activa la depuración USB (*Opciones para desarrolladores → Depuración USB*) y conéctalo por cable.
   - En los ajustes de Android Auto, menú **⋮ → Iniciar servidor de la unidad principal** («Start head unit server»). Este menú solo sale con los ajustes de desarrollador activados.
3. **En el Mac**:

   ```bash
   /opt/homebrew/share/android-commandlinetools/platform-tools/adb forward tcp:5277 tcp:5277
   ```

   ```bash
   /opt/homebrew/share/android-commandlinetools/extras/google/auto/desktop-head-unit
   ```

   Si macOS lo bloquea por no estar firmado, ábrelo una vez desde Finder con clic derecho → Abrir.
4. En la ventana del DHU, toca el icono de aplicaciones de audio y elige **Ràdio**.

## 4. Qué comprobar (en el DHU y luego en el coche)

**Con la app cerrada** (quítala de recientes):

1. Abre Ràdio en el coche. Salen las cuatro pestañas, y Radio tiene tus emisoras, cada una con su logo dentro de un disco.
2. Toca una emisora. Suena, y en pantalla salen el nombre y el disco con el logo.
3. Prueba pausa y play, siguiente y anterior. Las dos últimas recorren la misma pestaña.
4. Toca el corazón y quita la emisora de preferidas. Al abrir la app en el móvil, ya no es preferida.
5. Toca el temporizador: pone «Dormir: 15 min», y a los 15 minutos se para.
6. En Podcasts, abre un podcast y pon un episodio. Prueba la barra, −15 s y +30 s. Páralo, vuelve a ponerlo, y sigue por donde iba.
7. Con la lupa, busca una emisora que no tengas («Rac 1») y ponla. Desde entonces sale en Recientes.
8. Desconecta el cable: la radio se para (no salta al altavoz del móvil).

**Con la app abierta** y sonando:

9. El coche muestra lo que suena en la app, con la canción si la sabe. Pausa, siguiente y anterior mandan sobre la app.
10. Elige otra emisora en el coche: cambia también en la app.
11. Toca el corazón en el coche: cambia también en la app.

**Spotyseek y DJ**, con la app cerrada:

12. En Spotyseek, abre una lista y toca una canción. Suena con su portada, la barra avanza y, al acabar, viene la siguiente.
13. Toca «Todo mezclado» y pulsa siguiente y anterior: anterior vuelve a la que sonaba.
14. En DJ, toca una lista. En unos segundos suena, y el sonido sale por el coche, no por el móvil.
15. Pulsa siguiente: mezcla la que viene. Cambia la intensidad. Pausa y play.
16. Bloquea el móvil y deja que pinche 10 minutos: no se tiene que cortar.
17. Con el DJ sonando, elige una emisora: el DJ calla. Y al revés.
18. Recibe una llamada: calla y vuelve solo al colgar.
