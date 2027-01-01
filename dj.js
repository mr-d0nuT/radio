/*
 * DJ, LA PANTALLA — dos plats amb la portada girant, les ondes i la taula
 *
 * Aquí no hi ha so: cada control diu una ordre al motor (dj-motor.js) i el que es
 * veu surt del seu estat. Així, quan una mesa connectada mou un control, la
 * pantalla el mou també sense fer res més.
 */
(function (root) {
    'use strict';
    const Botons = root.Botons || (typeof require !== 'undefined' ? require('./botons.js') : null);
    const Mesa = root.Mesa || (typeof require !== 'undefined' ? require('./mesa.js') : null);
    const Skins = root.DJSkins || (typeof require !== 'undefined' ? require('./dj-skins.js') : null);
    const Aspecte = root.DJAspecte || (typeof require !== 'undefined' ? require('./dj-aspecte.js') : null);
    const Ritme = root.DJRitme || (typeof require !== 'undefined' ? require('./dj-ritme.js') : null);
    const Sessio = root.DJSessio || (typeof require !== 'undefined' ? require('./dj-sessio.js') : null);
    const { ESTADA } = root.DJEstructura || (typeof require !== 'undefined' ? require('./dj-estructura.js') : null);
    const Generes = root.DJGeneres || (typeof require !== 'undefined' ? require('./dj-generes.js') : null);
    const Caratula = root.DJCaratula || (typeof require !== 'undefined' ? require('./dj-caratula.js') : null);
    const Pastis = root.DJPastis || (typeof require !== 'undefined' ? require('./dj-pastis.js') : null);
    const Assaig = root.DJAssaig || (typeof require !== 'undefined' ? require('./dj-assaig.js') : null);
    const Lletra = root.DJLletra || (typeof require !== 'undefined' ? require('./dj-lletra.js') : null);
    const Karaoke = root.DJKaraoke || (typeof require !== 'undefined' ? require('./dj-karaoke.js') : null);
    const Lletres = root.DJLletres || (typeof require !== 'undefined' ? require('./dj-lletres.js') : null);
    const Porta = root.DJPorta || (typeof require !== 'undefined' ? require('./dj-porta.js') : null);
    const Gira = root.DJGira || (typeof require !== 'undefined' ? require('./dj-gira.js') : null);
    const Cabina = root.DJCabina || (typeof require !== 'undefined' ? require('./dj-cabina.js') : null);
    const Midi = root.DJMidi || (typeof require !== 'undefined' ? require('./dj-midi.js') : null);
    const Motor = root.DJMotor || (typeof require !== 'undefined' ? require('./dj-motor.js') : null);

    const TEXTOS = {
        ca: { gira: 'Gira la pantalla', giraSub: 'Els plats volen espai: de costat hi caben sencers.', giraToca: 'O toca aquí i el giro jo', comandaments: 'Torna als comandaments', senseLletra: 'No trobo la lletra d\'aquesta cançó.', taules: 'Tria la teva taula', original: 'La de sempre', senseFeina: 'Aquesta peça és de la taula de debò: a la pantalla no hi té feina.', detecta: 'Busca la meva taula', capTaula: 'Cap taula connectada.', posa: 'Tria una cançó', cancons: 'Cançons', cerca: 'Cerca a la Biblioteca…', totes: 'Tota la Biblioteca', preferides: 'Preferides', buida: 'Encara no hi ha cap cançó baixada. Baixa\'n a Spotyseek i les tindràs aquí.', cap: 'Cap cançó amb aquest nom.', surt: 'Surt', auto: 'Encadena les cançons sola', ara: 'Mescla ara mateix amb la següent', deixa: 'Deixa la mescla tal com està: segueixes tu', sona: 'Aquest plat està sonant: atura\'l abans de canviar-li la cançó.', djMotor: 'L\'app Ràdio del Mac és tancada. L\'obro i carrego la cançó…', djMotorNo: 'Obre l\'app Ràdio del Mac i torna a carregar la cançó.', carpeta: 'Tria la carpeta de les cançons', carpetaBuida: 'En aquesta carpeta no hi ha cap cançó.', carpetaError: 'No s\'ha pogut llegir aquesta carpeta.', carpetaVella: 'Tens dues Ràdio obertes. Tanca-les totes dues i obre només la més nova.', carpetaNom: 'Carpeta', carpetaObre: 'Torna a obrir la carpeta', tancada: 'Tria una carpeta amb les teves cançons i ja pots punxar, sense instal·lar res. Si fas servir l\'app Ràdio del Mac, obre-la i també hi tindràs la seva Biblioteca.', obreApp: 'Obre l\'app Ràdio', mes: '{n} més: escriu al cercador per trobar-les.', djNoLlegeix: 'No s\'ha pogut obrir aquesta cançó.', djLlarga: 'Massa llarga per a un plat (màxim, 20 minuts).', djSenseMes: 'No queden cançons per posar.', magic: 'Quadra la velocitat i el ritme amb l\'altre plat', tap: 'Pica el ritme amb el dit per corregir el BPM', treu: 'Mantén premut per esborrar', plat: 'Al plat ', mesaOk: 'Mesa connectada', mesaPermis: 'Digues que sí al permís que demana el telèfon.', mesaError: 'La mesa hi és, però no s\'ha pogut obrir. Desendolla-la i torna-la a endollar.', cascosSi: 'Als cascos sents el plat que triïs amb el botó dels cascos.', cascosNo: 'Aquest aparell només treu el so per la sala: els cascos de la mesa no podran preescoltar.', invers: 'Velocitat al revés', copia: 'Copia el diagnòstic', copiat: 'Copiat. Enganxa\'l on vulguis.', soltes: 'Cançons soltes', tria: 'Marca llistes, carpetes o cançons', triades: '{n} triades', escolta: 'Escoltant {n} de {m}: tempo, to i energia', apunt: 'A punt: ordenades com ho faria un DJ', senseTriar: 'AUTO barreja tota la Biblioteca', tot: 'Tria-ho tot', marca: 'Tria per a la sessió', ordreTitol: 'L\'ordre de la sessió', comenca: 'Comença', mal: 'No s\'ha pogut escoltar' },
        es: { gira: 'Gira la pantalla', giraSub: 'Los platos necesitan sitio: en horizontal caben enteros.', giraToca: 'O toca aquí y lo giro yo', comandaments: 'Volver a los controles', senseLletra: 'No encuentro la letra de esta canción.', taules: 'Elige tu mesa', original: 'La de siempre', senseFeina: 'Esta pieza es de la mesa real: en pantalla no tiene función.', detecta: 'Buscar mi mesa', capTaula: 'Ninguna mesa conectada.', posa: 'Elige una canción', cancons: 'Canciones', cerca: 'Buscar en la Biblioteca…', totes: 'Toda la Biblioteca', preferides: 'Favoritas', buida: 'Aún no hay canciones descargadas. Descárgalas en Spotyseek y las tendrás aquí.', cap: 'Ninguna canción con ese nombre.', surt: 'Salir', auto: 'Encadena las canciones sola', ara: 'Mezcla ahora mismo con la siguiente', deixa: 'Deja la mezcla tal como está: sigues tú', sona: 'Este plato está sonando: páralo antes de cambiarle la canción.', djMotor: 'La app Ràdio del Mac está cerrada. La abro y cargo la canción…', djMotorNo: 'Abre la app Ràdio del Mac y vuelve a cargar la canción.', carpeta: 'Elige la carpeta de las canciones', carpetaBuida: 'En esta carpeta no hay ninguna canción.', carpetaError: 'No se ha podido leer esta carpeta.', carpetaVella: 'Tienes dos Ràdio abiertas. Cierra las dos y abre solo la más nueva.', carpetaNom: 'Carpeta', carpetaObre: 'Volver a abrir la carpeta', tancada: 'Elige una carpeta con tus canciones y ya puedes pinchar, sin instalar nada. Si usas la app Ràdio del Mac, ábrela y también tendrás aquí su Biblioteca.', obreApp: 'Abrir la app Ràdio', mes: '{n} más: escribe en el buscador para encontrarlas.', djNoLlegeix: 'No se ha podido abrir esta canción.', djLlarga: 'Demasiado larga para un plato (máximo, 20 minutos).', djSenseMes: 'No quedan canciones por poner.', magic: 'Cuadra la velocidad y el ritmo con el otro plato', tap: 'Marca el ritmo con el dedo para corregir el BPM', treu: 'Mantén pulsado para borrar', plat: 'Al plato ', mesaOk: 'Mesa conectada', mesaPermis: 'Di que sí al permiso que pide el teléfono.', mesaError: 'La mesa está, pero no se ha podido abrir. Desenchúfala y vuelve a enchufarla.', cascosSi: 'En los cascos oyes el plato que elijas con el botón de los cascos.', cascosNo: 'Este aparato solo saca el sonido por la sala: los cascos de la mesa no podrán preescuchar.', invers: 'Velocidad al revés', copia: 'Copiar el diagnóstico', copiat: 'Copiado. Pégalo donde quieras.', soltes: 'Canciones sueltas', tria: 'Marca listas, carpetas o canciones', triades: '{n} elegidas', escolta: 'Escuchando {n} de {m}: tempo, tono y energía', apunt: 'Listo: ordenadas como lo haría un DJ', senseTriar: 'AUTO mezcla toda la Biblioteca', tot: 'Elegirlo todo', marca: 'Elegir para la sesión', ordreTitol: 'El orden de la sesión', comenca: 'Empezar', mal: 'No se ha podido escuchar' },
        en: { gira: 'Turn your screen', giraSub: 'The decks need room: sideways, they fit in full.', giraToca: 'Or tap here and I’ll turn it', comandaments: 'Back to the controls', senseLletra: 'I can\'t find the lyrics for this song.', taules: 'Choose your controller', original: 'The original', senseFeina: 'This part belongs to the real controller: it does nothing on screen.', detecta: 'Find my controller', capTaula: 'No controller connected.', posa: 'Pick a song', cancons: 'Songs', cerca: 'Search the Library…', totes: 'Whole Library', preferides: 'Favourites', buida: 'No downloaded songs yet. Get some in Spotyseek and they will show up here.', cap: 'No song by that name.', surt: 'Exit', auto: 'Chain songs automatically', ara: 'Mix into the next song now', deixa: 'Leave the mix as it is: you take over', sona: 'This deck is playing: stop it before changing its song.', djMotor: 'The Ràdio app on your Mac is closed. Opening it to load the song…', djMotorNo: 'Open the Ràdio app on your Mac and load the song again.', carpeta: 'Choose the song folder', carpetaBuida: 'There are no songs in this folder.', carpetaError: 'This folder could not be read.', carpetaVella: 'Two Ràdio apps are open. Quit both and open only the newest one.', carpetaNom: 'Folder', carpetaObre: 'Reopen the folder', tancada: 'Choose a folder with your songs and start mixing, nothing to install. If you use the Ràdio app for Mac, open it to get its Library here too.', obreApp: 'Open the Ràdio app', mes: '{n} more: type in the search box to find them.', djNoLlegeix: 'This song could not be opened.', djLlarga: 'Too long for a deck (20 minutes at most).', djSenseMes: 'No songs left to play.', magic: 'Match speed and beat with the other deck', tap: 'Tap the beat to correct the BPM', treu: 'Hold to delete', plat: 'To deck ', mesaOk: 'Mixer connected', mesaPermis: 'Say yes to the permission your phone asks for.', mesaError: 'The mixer is there but could not be opened. Unplug it and plug it back in.', cascosSi: 'Your headphones play the deck you pick with the headphone button.', cascosNo: 'This device only sends sound to the main output: the mixer headphones cannot preview.', invers: 'Reverse tempo fader', copia: 'Copy diagnostics', copiat: 'Copied. Paste it anywhere.', soltes: 'Loose songs', tria: 'Tick playlists, folders or songs', triades: '{n} chosen', escolta: 'Listening {n} of {m}: tempo, key and energy', apunt: 'Ready: ordered the way a DJ would', senseTriar: 'AUTO mixes the whole Library', tot: 'Choose everything', marca: 'Choose for the set', ordreTitol: 'The order of the set', comenca: 'Start', mal: 'Could not be analysed' },
        fr: { gira: 'Tourne ton écran', giraSub: 'Les platines ont besoin de place : à l’horizontale, tout rentre.', giraToca: 'Ou touche ici et je le tourne', comandaments: 'Retour aux commandes', senseLletra: 'Je ne trouve pas les paroles de ce titre.', taules: 'Choisis ta table', original: 'L\'originale', senseFeina: 'Cette pièce appartient à la vraie table : elle ne fait rien à l\'écran.', detecta: 'Chercher ma table', capTaula: 'Aucune table connectée.', posa: 'Choisis un titre', cancons: 'Titres', cerca: 'Chercher dans la Bibliothèque…', totes: 'Toute la Bibliothèque', preferides: 'Favoris', buida: 'Aucun titre téléchargé. Télécharge-les dans Spotyseek et ils seront ici.', cap: 'Aucun titre à ce nom.', surt: 'Sortir', auto: 'Enchaîne les titres toute seule', ara: 'Mixer tout de suite avec le suivant', deixa: 'Laisser le mix tel quel : à toi de jouer', sona: 'Cette platine joue : arrête-la avant de changer de titre.', djMotor: 'L\'app Ràdio du Mac est fermée. Je l\'ouvre et je charge le titre…', djMotorNo: 'Ouvre l\'app Ràdio du Mac et recharge le titre.', carpeta: 'Choisis le dossier des titres', carpetaBuida: 'Aucun titre dans ce dossier.', carpetaError: 'Impossible de lire ce dossier.', carpetaVella: 'Deux Ràdio sont ouvertes. Quitte les deux et ouvre seulement la plus récente.', carpetaNom: 'Dossier', carpetaObre: 'Rouvrir le dossier', tancada: 'Choisis un dossier avec tes titres et mixe tout de suite, sans rien installer. Si tu utilises l\'app Ràdio du Mac, ouvre-la pour avoir aussi sa Bibliothèque ici.', obreApp: 'Ouvrir l\'app Ràdio', mes: '{n} de plus : utilise la recherche pour les trouver.', djNoLlegeix: 'Impossible d\'ouvrir ce titre.', djLlarga: 'Trop long pour une platine (20 minutes maximum).', djSenseMes: 'Plus aucun titre à jouer.', magic: 'Cale la vitesse et le rythme sur l\'autre platine', tap: 'Tape le rythme pour corriger le BPM', treu: 'Maintiens pour effacer', plat: 'Platine ', mesaOk: 'Table connectée', mesaPermis: 'Accepte l\'autorisation demandée par le téléphone.', mesaError: 'La table est là, mais impossible de l\'ouvrir. Débranche-la puis rebranche-la.', cascosSi: 'Au casque, tu entends la platine choisie avec le bouton casque.', cascosNo: 'Cet appareil n\'envoie le son que vers la salle : pas de préécoute au casque.', invers: 'Tempo inversé', copia: 'Copier le diagnostic', copiat: 'Copié. Colle-le où tu veux.', soltes: 'Titres isolés', tria: 'Coche des listes, des dossiers ou des titres', triades: '{n} choisis', escolta: 'Écoute {n} sur {m} : tempo, tonalité et énergie', apunt: 'Prêt : dans l\'ordre qu\'un DJ choisirait', senseTriar: 'AUTO mixe toute la Bibliothèque', tot: 'Tout choisir', marca: 'Choisir pour le set', ordreTitol: 'L\'ordre du set', comenca: 'Commencer', mal: 'Analyse impossible' },
        it: { gira: 'Gira lo schermo', giraSub: 'I piatti vogliono spazio: in orizzontale ci stanno interi.', giraToca: 'O tocca qui e lo giro io', comandaments: 'Torna ai controlli', senseLletra: 'Non trovo il testo di questo brano.', taules: 'Scegli la tua console', original: 'L\'originale', senseFeina: 'Questo pezzo è della console vera: sullo schermo non fa nulla.', detecta: 'Cerca la mia console', capTaula: 'Nessuna console collegata.', posa: 'Scegli un brano', cancons: 'Brani', cerca: 'Cerca nella Libreria…', totes: 'Tutta la Libreria', preferides: 'Preferiti', buida: 'Nessun brano scaricato. Scaricali in Spotyseek e li troverai qui.', cap: 'Nessun brano con questo nome.', surt: 'Esci', auto: 'Concatena i brani da sola', ara: 'Mixa subito con il prossimo', deixa: 'Lascia il mix così com\'è: continui tu', sona: 'Questo piatto sta suonando: fermalo prima di cambiare brano.', djMotor: 'L\'app Ràdio del Mac è chiusa. La apro e carico il brano…', djMotorNo: 'Apri l\'app Ràdio del Mac e ricarica il brano.', carpeta: 'Scegli la cartella dei brani', carpetaBuida: 'In questa cartella non ci sono brani.', carpetaError: 'Impossibile leggere questa cartella.', carpetaVella: 'Ci sono due Ràdio aperte. Chiudile entrambe e apri solo la più recente.', carpetaNom: 'Cartella', carpetaObre: 'Riapri la cartella', tancada: 'Scegli una cartella con i tuoi brani e inizia a mixare, senza installare nulla. Se usi l\'app Ràdio del Mac, aprila e avrai qui anche la sua Libreria.', obreApp: 'Apri l\'app Ràdio', mes: 'Altri {n}: scrivi nella ricerca per trovarli.', djNoLlegeix: 'Impossibile aprire questo brano.', djLlarga: 'Troppo lungo per un piatto (massimo 20 minuti).', djSenseMes: 'Non ci sono altri brani.', magic: 'Allinea velocità e ritmo con l\'altro piatto', tap: 'Batti il ritmo per correggere il BPM', treu: 'Tieni premuto per cancellare', plat: 'Sul piatto ', mesaOk: 'Console collegata', mesaPermis: 'Accetta il permesso richiesto dal telefono.', mesaError: 'La console c\'è, ma non si apre. Scollegala e ricollegala.', cascosSi: 'In cuffia senti il piatto che scegli con il tasto cuffia.', cascosNo: 'Questo dispositivo manda il suono solo alla sala: niente preascolto in cuffia.', invers: 'Tempo invertito', copia: 'Copia la diagnostica', copiat: 'Copiato. Incollalo dove vuoi.', soltes: 'Brani sciolti', tria: 'Spunta liste, cartelle o brani', triades: '{n} scelti', escolta: 'Ascolto {n} di {m}: tempo, tonalità ed energia', apunt: 'Pronto: in ordine come farebbe un DJ', senseTriar: 'AUTO mixa tutta la Libreria', tot: 'Scegli tutto', marca: 'Scegli per il set', ordreTitol: 'L\'ordine del set', comenca: 'Inizia', mal: 'Impossibile analizzarlo' },
        de: { gira: 'Dreh den Bildschirm', giraSub: 'Die Decks brauchen Platz: im Querformat passen sie ganz drauf.', giraToca: 'Oder tippe hier, dann drehe ich es', comandaments: 'Zurück zu den Reglern', senseLletra: 'Ich finde den Text zu diesem Song nicht.', taules: 'Wähle deinen Controller', original: 'Das Original', senseFeina: 'Dieses Teil gehört zum echten Controller: auf dem Bildschirm hat es keine Funktion.', detecta: 'Meinen Controller suchen', capTaula: 'Kein Controller verbunden.', posa: 'Titel wählen', cancons: 'Titel', cerca: 'In der Bibliothek suchen…', totes: 'Ganze Bibliothek', preferides: 'Favoriten', buida: 'Noch keine Titel geladen. Lade sie in Spotyseek, dann sind sie hier.', cap: 'Kein Titel mit diesem Namen.', surt: 'Beenden', auto: 'Titel automatisch aneinanderreihen', ara: 'Jetzt in den nächsten Titel mixen', deixa: 'Mix so lassen, wie er ist: du übernimmst', sona: 'Dieses Deck spielt: erst stoppen, dann Titel wechseln.', djMotor: 'Die Ràdio-App auf dem Mac ist geschlossen. Ich öffne sie und lade den Titel…', djMotorNo: 'Öffne die Ràdio-App auf dem Mac und lade den Titel erneut.', carpeta: 'Ordner mit den Titeln wählen', carpetaBuida: 'In diesem Ordner sind keine Titel.', carpetaError: 'Dieser Ordner konnte nicht gelesen werden.', carpetaVella: 'Zwei Ràdio-Apps sind offen. Beende beide und öffne nur die neueste.', carpetaNom: 'Ordner', carpetaObre: 'Ordner wieder öffnen', tancada: 'Wähle einen Ordner mit deinen Titeln und leg los, ganz ohne Installation. Wenn du die Ràdio-App auf dem Mac nutzt, öffne sie, dann ist auch ihre Bibliothek hier.', obreApp: 'Ràdio-App öffnen', mes: '{n} weitere: über die Suche zu finden.', djNoLlegeix: 'Dieser Titel lässt sich nicht öffnen.', djLlarga: 'Zu lang für ein Deck (höchstens 20 Minuten).', djSenseMes: 'Keine weiteren Titel.', magic: 'Tempo und Takt an das andere Deck anpassen', tap: 'Takt tippen, um den BPM zu korrigieren', treu: 'Zum Löschen gedrückt halten', plat: 'Auf Deck ', mesaOk: 'Mixer verbunden', mesaPermis: 'Erlaube den Zugriff, nach dem das Telefon fragt.', mesaError: 'Der Mixer ist da, lässt sich aber nicht öffnen. Zieh ihn ab und steck ihn wieder an.', cascosSi: 'Im Kopfhörer hörst du das Deck, das du mit der Kopfhörertaste wählst.', cascosNo: 'Dieses Gerät gibt nur den Hauptausgang aus: Vorhören im Kopfhörer geht nicht.', invers: 'Tempo umkehren', copia: 'Diagnose kopieren', copiat: 'Kopiert. Füge sie ein, wo du willst.', soltes: 'Einzelne Titel', tria: 'Listen, Ordner oder Titel ankreuzen', triades: '{n} gewählt', escolta: 'Höre {n} von {m}: Tempo, Tonart und Energie', apunt: 'Fertig: sortiert wie von einem DJ', senseTriar: 'AUTO mixt die ganze Bibliothek', tot: 'Alles wählen', marca: 'Für das Set wählen', ordreTitol: 'Die Reihenfolge des Sets', comenca: 'Starten', mal: 'Konnte nicht analysiert werden' },
        zh: { gira: '请旋转屏幕', giraSub: '唱盘需要空间：横屏才能完整显示。', giraToca: '或点按此处自动旋转', comandaments: '返回控制台', senseLletra: '找不到这首歌的歌词。', taules: '选择你的控制器', original: '原版', senseFeina: '这是实体控制器上的部件，在屏幕上没有作用。', detecta: '查找我的控制器', capTaula: '未连接控制器。', posa: '选择歌曲', cancons: '歌曲', cerca: '搜索音乐库…', totes: '全部音乐库', preferides: '收藏', buida: '还没有已下载的歌曲。请在 Spotyseek 下载，之后会显示在这里。', cap: '没有这个名字的歌曲。', surt: '退出', auto: '自动连续混音', ara: '立即混入下一首', deixa: '保持当前混音,由你接手', sona: '此唱盘正在播放：请先停止再换歌。', djMotor: 'Mac 上的 Ràdio 应用已关闭。正在打开并加载歌曲…', djMotorNo: '请打开 Mac 上的 Ràdio 应用，然后重新加载歌曲。', carpeta: '选择歌曲文件夹', carpetaBuida: '这个文件夹里没有歌曲。', carpetaError: '无法读取这个文件夹。', carpetaVella: '有两个 Ràdio 同时打开。请全部退出，只打开最新的那个。', carpetaNom: '文件夹', carpetaObre: '重新打开文件夹', tancada: '选择一个存放歌曲的文件夹即可开始打碟，无需安装任何东西。如果你使用 Mac 上的 Ràdio 应用，打开它后，它的资料库也会显示在这里。', obreApp: '打开 Ràdio 应用', mes: '还有 {n} 首：请用搜索查找。', djNoLlegeix: '无法打开这首歌曲。', djLlarga: '歌曲太长（最长 20 分钟）。', djSenseMes: '没有更多歌曲了。', magic: '与另一唱盘同步速度和节拍', tap: '敲击节拍以修正 BPM', treu: '长按删除', plat: '唱盘 ', mesaOk: '控制器已连接', mesaPermis: '请允许手机请求的权限。', mesaError: '检测到控制器，但无法打开。请拔下后重新插入。', cascosSi: '耳机播放你用耳机按钮选择的唱盘。', cascosNo: '此设备只能输出主声道：控制器耳机无法预听。', invers: '速度推子反向', copia: '复制诊断信息', copiat: '已复制，可粘贴到任意位置。', soltes: '单曲', tria: '勾选歌单、文件夹或歌曲', triades: '已选 {n} 首', escolta: '正在分析 {n}/{m}：速度、调性和能量', apunt: '就绪：已按 DJ 的方式排序', senseTriar: 'AUTO 混合整个音乐库', tot: '全选', marca: '选入这一场', ordreTitol: '这一场的播放顺序', comenca: '开始', mal: '无法分析' },
        ja: { gira: '画面を横にしてね', giraSub: 'ターンテーブルには広さが必要。横向きなら全部入ります。', giraToca: 'ここをタップして回転', comandaments: 'コントロールに戻る', senseLletra: 'この曲の歌詞が見つかりません。', taules: 'コントローラーを選ぶ', original: 'オリジナル', senseFeina: 'これは実機の部品です。画面上では機能しません。', detecta: 'コントローラーを探す', capTaula: 'コントローラーが接続されていません。', posa: '曲を選ぶ', cancons: '曲', cerca: 'ライブラリを検索…', totes: 'ライブラリ全体', preferides: 'お気に入り', buida: 'ダウンロード済みの曲がありません。Spotyseek でダウンロードするとここに表示されます。', cap: 'その名前の曲はありません。', surt: '終了', auto: '自動で曲をつなぐ', ara: '今すぐ次の曲へミックス', deixa: 'ミックスをこのまま止めて、自分で続ける', sona: 'このデッキは再生中です。停止してから曲を変えてください。', djMotor: 'MacのRàdioアプリが閉じています。開いて曲を読み込みます…', djMotorNo: 'MacのRàdioアプリを開いて、もう一度曲を読み込んでください。', carpeta: '曲のフォルダを選ぶ', carpetaBuida: 'このフォルダに曲はありません。', carpetaError: 'このフォルダを読み込めませんでした。', carpetaVella: 'Ràdio が2つ開いています。両方とも終了して、新しいほうだけを開いてください。', carpetaNom: 'フォルダ', carpetaObre: 'フォルダを開き直す', tancada: '曲の入ったフォルダを選べば、何もインストールせずにすぐミックスできます。MacのRàdioアプリを使っている場合は、開くとそのライブラリもここに表示されます。', obreApp: 'Ràdioアプリを開く', mes: 'ほか{n}曲：検索で見つけられます。', djNoLlegeix: 'この曲を開けませんでした。', djLlarga: '長すぎます（最大 20 分）。', djSenseMes: '次の曲がありません。', magic: 'もう一方のデッキにテンポと拍を合わせる', tap: '拍をタップして BPM を直す', treu: '長押しで削除', plat: 'デッキ ', mesaOk: 'ミキサー接続済み', mesaPermis: 'スマホが求める許可を承認してください。', mesaError: 'ミキサーを開けませんでした。抜いてからもう一度つないでください。', cascosSi: 'ヘッドホンボタンで選んだデッキがヘッドホンから聞こえます。', cascosNo: 'この端末はメイン出力のみです。ヘッドホンでの試聴はできません。', invers: 'テンポを逆にする', copia: '診断情報をコピー', copiat: 'コピーしました。好きな場所に貼り付けてください。', soltes: 'その他の曲', tria: 'リスト、フォルダ、曲にチェック', triades: '{n}曲を選択', escolta: '解析中 {n}/{m}：テンポ、キー、エネルギー', apunt: '準備完了：DJのように並べました', senseTriar: 'AUTOはライブラリ全体をミックス', tot: 'すべて選ぶ', marca: 'セットに入れる', ordreTitol: 'セットの曲順', comenca: '開始', mal: '解析できませんでした' },
        ar: { gira: 'أدر الشاشة', giraSub: 'الأسطوانات تحتاج مساحة: بالعرض تظهر كاملة.', giraToca: 'أو المس هنا لأديره', comandaments: 'العودة إلى أدوات التحكم', senseLletra: 'لا أجد كلمات هذه الأغنية.', taules: 'اختر طاولتك', original: 'الأصلية', senseFeina: 'هذه القطعة من الطاولة الحقيقية: لا وظيفة لها على الشاشة.', detecta: 'ابحث عن طاولتي', capTaula: 'لا توجد طاولة متصلة.', posa: 'اختر أغنية', cancons: 'الأغاني', cerca: 'ابحث في المكتبة…', totes: 'كل المكتبة', preferides: 'المفضلة', buida: 'لا توجد أغانٍ محمّلة بعد. حمّلها من Spotyseek لتظهر هنا.', cap: 'لا توجد أغنية بهذا الاسم.', surt: 'خروج', auto: 'تشغيل الأغاني تباعًا تلقائيًا', ara: 'امزج الآن مع الأغنية التالية', deixa: 'اترك المزج كما هو وأكمل أنت', sona: 'هذا القرص يعمل: أوقفه قبل تغيير الأغنية.', djMotor: 'تطبيق Ràdio على الماك مغلق. سأفتحه وأحمّل الأغنية…', djMotorNo: 'افتح تطبيق Ràdio على الماك ثم أعد تحميل الأغنية.', carpeta: 'اختر مجلد الأغاني', carpetaBuida: 'لا توجد أغانٍ في هذا المجلد.', carpetaError: 'تعذّرت قراءة هذا المجلد.', carpetaVella: 'هناك نسختان من Ràdio مفتوحتان. أغلقهما معًا وافتح الأحدث فقط.', carpetaNom: 'مجلد', carpetaObre: 'أعد فتح المجلد', tancada: 'اختر مجلدًا فيه أغانيك وابدأ المزج فورًا دون تثبيت أي شيء. إذا كنت تستخدم تطبيق Ràdio على الماك، فافتحه لتظهر مكتبته هنا أيضًا.', obreApp: 'افتح تطبيق Ràdio', mes: '{n} أخرى: اكتب في البحث لتجدها.', djNoLlegeix: 'تعذّر فتح هذه الأغنية.', djLlarga: 'طويلة جدًا (20 دقيقة كحد أقصى).', djSenseMes: 'لا توجد أغانٍ أخرى.', magic: 'طابق السرعة والإيقاع مع القرص الآخر', tap: 'انقر الإيقاع لتصحيح BPM', treu: 'اضغط مطولاً للحذف', plat: 'إلى القرص ', mesaOk: 'الطاولة متصلة', mesaPermis: 'وافق على الإذن الذي يطلبه الهاتف.', mesaError: 'الطاولة موجودة لكن تعذّر فتحها. افصلها ثم أعد توصيلها.', cascosSi: 'تسمع في السماعات القرص الذي تختاره بزر السماعات.', cascosNo: 'هذا الجهاز يخرج الصوت الرئيسي فقط: لا يمكن الاستماع المسبق بالسماعات.', invers: 'عكس السرعة', copia: 'نسخ التشخيص', copiat: 'تم النسخ. الصقه حيث تشاء.', soltes: 'أغانٍ متفرقة', tria: 'حدّد قوائم أو مجلدات أو أغاني', triades: '{n} مختارة', escolta: 'أستمع إلى {n} من {m}: السرعة والمقام والطاقة', apunt: 'جاهز: مرتبة كما يفعل الدي جي', senseTriar: 'AUTO يمزج كل المكتبة', tot: 'اختر الكل', marca: 'اختر للجلسة', ordreTitol: 'ترتيب الجلسة', comenca: 'ابدأ', mal: 'تعذّر تحليلها' },
    };

    const VOLTA = 1.8;                      // segons que dura una volta: 33⅓ rpm
    const COLORS = [[86, 196, 255], [255, 122, 92]];
    const PUNTS = ['#4ade80', '#fbbf24', '#c084fc', '#f472b6', '#60a5fa', '#f87171', '#22d3ee', '#fb923c'];
    const LLETRA = ['a', 'b'];
    const lim = (x, a, b) => Math.max(a, Math.min(b, x));
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const temps = s => { const x = Math.max(0, Math.floor(s)); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); };

    /** Què val cada control en repòs, i cap on va quan es talla de cop (botó dret). */
    const REPOS = { vol: 1, baix: .5, mig: .5, alt: .5, filtre: .5, eco: 0, pitch: 0, creuat: .5, pre: .5, fx0: .5, fx1: .4, fx2: .5, fxFons: .5, fxTemps: .5, volum: 1, cascosMescla: 0, cascosVol: .7, volMostres: .7 };

    /**
     * La cançó que ve: la següent de la llista on som, saltant les que ja han sonat i
     * les que hi ha als plats. Quan han sonat totes, torna a començar.
     * Amb `bpm` (el que sona) i `bpmDe` (id → tempo, si ja s'ha vist), entre les sis que vindrien
     * passa al davant la que hi lliga: la que caldria estirar massa espera el seu torn.
     */
    const GRAPAT = 40;                                    // quantes de la Biblioteca s'escolten d'una tirada, si no s'ha marcat res
    /** Un ordre quan gairebé no se'n sap res: primer les ballables, després les que no s'han sentit, i al final les altres. A cada lloc, a sorts; de les ballables, a FESTIVAL la meitat ràpida va davant, i a PRECÍS la lenta. */
    function aCegues(xs, oida, llavor, dosi = 1) {
        const lloc = x => { const o = oida(x.id); return !o ? 1 : Pastis.hiVa(o) ? 0 : 2; }, pols = x => { const { b } = oida(x.id); return b < 100 ? b * 2 : b; };
        const van = dosi === 1 ? [] : xs.filter(x => lloc(x) === 0).map(pols).sort((a, b) => a - b), mig = van[van.length >> 1], seva = x => !van.length || (dosi ? pols(x) >= mig : pols(x) < mig);
        const n = new Map(xs.map(x => { const l = lloc(x), d = Assaig.daus(llavor, x.id, 'a cegues')(); return [x.id, l + (l || dosi === 1 ? d : d / 2 + (seva(x) ? 0 : .5))]; }));
        return [...xs].sort((a, b) => n.get(a.id) - n.get(b.id));
    }
    function triaSeguent(llista, darrera, alsPlats, posades, bpm = 0, bpmDe = () => 0) {
        const lliures = llista.filter(c => !alsPlats.includes(c.id));
        if (!lliures.length) return null;
        if (lliures.every(c => posades.has(c.id))) posades.clear();
        const des = llista.findIndex(c => c.id === darrera) + 1, sis = [];
        for (let i = 0; i < llista.length && sis.length < (bpm ? 6 : 1); i++) {
            const c = llista[(des + i) % llista.length];
            if (!alsPlats.includes(c.id) && !posades.has(c.id)) sis.push(c);
        }
        // Fins a un 4 % no es nota; més enllà, cada 1 % pesa com un lloc i mig a la llista
        const nota = (c, i) => { const b = bpmDe(c.id); return i + (b ? Math.max(0, Math.min(...[1, 2, .5].map(k => Math.abs(b * k / bpm - 1))) * 100 - 4) * 1.5 : 0); };
        return sis.map((c, i) => ({ c, n: bpm ? nota(c, i) : i })).sort((x, y) => x.n - y.n)[0]?.c || null;
    }

    const APOSTROFS_DJ = /['’‘`´ʼ‛′＇]/g;
    const CONTRACCIONS_DJ = /\b(?:(don|can|won|shan|ain|isn|aren|wasn|weren|hasn|haven|hadn|doesn|didn|wouldn|couldn|shouldn)\s+t|(i)\s+m|(it|that|what|there|here|where|who|how|he|she|let)\s+s|(you|we|they)\s+(re|ve|ll|d)|(i)\s+(ve|ll|d)|(y)\s+all)\b/g;
    const plegaDj = s => String(s || '')
        .replace(/(l)[·•∙⋅](l)/gi, '$1$2').replace(/[ŀĿ]/g, 'l')
        .replace(/\b(?:(\p{L})\.){2,}(\p{L})?(?=$|[^\p{L}])/gu, m => m.replace(/\./g, ''))
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/[đð]/g, 'd').replace(/þ/g, 'th');
    const paraulesDj = s => {
        const pla = plegaDj(String(s || '').replace(APOSTROFS_DJ, '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
        return pla ? pla.replace(CONTRACCIONS_DJ, (_, nt, im, s1, ywt, ywt2, i1, i2, ya) =>
            nt ? nt + 't' : im ? 'im' : s1 ? s1 + 's' : ywt ? ywt + ywt2 : i1 ? i1 + i2 : ya + 'all').split(/\s+/).filter(Boolean) : [];
    };
    const senseAfegitsDj = s => {
        let cur = String(s || '').trim();
        for (let i = 0; i < 4 && cur; i++) {
            const next = cur
                .replace(/[([]\s*(?:(?:feat|ft|featuring|prod\.?(?:\s+by)?)\b\.?[^)\]]*|with\s+(?!(?:you|me|him|her|us|them|it|my|your|our|love|a\s|the\s)\b)[^)\]]+)[)\]]/gi, ' ')
                .replace(/[([]\s*(?:(?:\d{4}|\d{1,3}(?:st|nd|rd|th)\s+anniversary)\s*[-–—/]?\s*)?(?:newly\s+|digital(?:ly)?\s+)?(?:remaster(?:ed|izado|izada|itzat|itzada)?|versio[n]?\s+remasterizada)(?:\s+(?:version|edition|\d{4}))?\s*(?:[-–—/]\s*\d{4}\s*)?[)\]]/gi, ' ')
                .replace(/[([]\s*(?:original\s+(?:mix|version)|album\s+version|single\s+version|radio\s+edit|bonus\s+track|explicit|clean|deluxe(?:\s+edition)?)\s*[)\]]/gi, ' ')
                .replace(/(?:\s+[-–—/]\s+|\s+)(?:feat|ft|featuring)\b\.?\s+.*$/i, ' ')
                .replace(/\s+[-–—/]\s+(?:(?:\d{4}|\d{1,3}(?:st|nd|rd|th)\s+anniversary)\s*[-–—/]?\s*)?(?:newly\s+|digital(?:ly)?\s+)?(?:remaster(?:ed|izado|izada|itzat|itzada)?|versio[n]?\s+remasterizada)(?:\s+(?:version|edition|\d{4}))?(?:\s*[-–—/]\s*\d{4})?\s*$/i, ' ')
                .replace(/\s+[-–—]\s+(?:original\s+(?:mix|version)|album\s+version|single\s+version|radio\s+edit|bonus\s+track|explicit|clean)\s*$/i, ' ')
                .replace(/\s+/g, ' ').trim();
            if (next === cur) break;
            cur = next;
        }
        return cur;
    };
    const MOTS_VERSIO_DJ = new Set(['mix', 'edit', 'remix', 'rmx', 'version', 'versio', 'bootleg', 'rework', 'mashup', 'megamix', 'dub', 'vip', 'instrumental', 'acapella', 'karaoke', 'remaster', 'remastered', 'remasterizado', 'remasterizada', 'remasteritzat', 'live', 'acoustic', 'unplugged', 'club', 'extended', 'radio', 'original', 'vocal', 'short', 'long', 'full', 'album', 'single', 'special', 'main', 'festival', 'clean', 'explicit', 'deluxe']);
    const VERSIO_FINAL_DJ = /(?:^|\s+)(?:[-–—]\s*)?(?:(?:club|extended|radio|original|dub|vocal|instrumental|short|long|full|album|single|special|main|festival|vip|clean|explicit|acoustic|live|unplugged)\s+)*(?:mix|edit|remix|rmx|version|versi[oó]n?|bootleg|rework|mashup|megamix)\s*$/i;
    const VERSIO_SOLA_DJ = /(?:^|\s+)(?:[-–—]\s*)?(?:remaster(?:ed|izado|izada|itzat)?(?:\s+\d{4})?|instrumental|acapella)\s*$/i;
    const VERSIO_TRAM_DJ = /\b(?:mix|edit|remix|rmx|version|versi[oó]n?|bootleg|rework|mashup|megamix|dub|vip|instrumental|acapella|remaster(?:ed|izado|izada|itzat)?|live|acoustic|unplugged)\s*$/i;
    function senseVersioDj(q) {
        const cru = String(q || ''), totes = [...new Set(paraulesDj(cru))];
        if (!totes.length || totes.every(w => MOTS_VERSIO_DJ.has(w))) return '';
        let s = cru.replace(/_+/g, ' ');
        const sensePar = s.replace(/[([][^)\]]*(?:[)\]]|$)/g, ' ').replace(/\s+/g, ' ').trim();
        s = sensePar || s.replace(/[()[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
        const trams = s.split(/\s+[-–—]\s+/);
        if (trams.length >= 3 && VERSIO_TRAM_DJ.test(trams[trams.length - 1])) s = trams.slice(0, -1).join(' - ').trim();
        let retallat = false;
        const c1 = s.replace(VERSIO_FINAL_DJ, ' ').replace(/\s+/g, ' ').trim();
        if (c1 && c1 !== s) { s = c1; retallat = true; }
        else {
            const c2 = s.replace(VERSIO_SOLA_DJ, ' ').replace(/\s+/g, ' ').trim();
            if (c2 && c2 !== s && paraulesDj(c2).length >= 2) { s = c2; retallat = true; }
        }
        const ps = paraulesDj(s);
        if (retallat) while (ps.length > 1 && ps.slice(0, -1).includes(ps[ps.length - 1])) ps.pop();
        return !ps.length || ps.every(w => MOTS_VERSIO_DJ.has(w)) ? '' : ps.join(' ');
    }
    /** Les que lliguen amb el que es busca. Si es demana una versió («Nit (Club Edit)»), primer aquella i després les altres de la mateixa cançó. */
    const filtra = (llista, q) => {
        const cru = String(q || ''), totes = [...new Set(paraulesDj(cru))];
        if (totes.length > 0 && totes.every(w => MOTS_VERSIO_DJ.has(w))) {
            return llista.filter(c => {
                const ws = new Set(paraulesDj((c.titol || '') + ' ' + (c.sub || '') + ' ' + (c.cami || '')));
                return totes.every(w => ws.has(w));
            });
        }
        const bones = filtraTot(llista, cru), base = senseVersioDj(cru), n = new Set(paraulesDj(base)).size;
        if (!n || n >= totes.length) return bones;
        const hi = new Set(bones);
        return bones.concat(filtraTot(llista, base).filter(x => !hi.has(x)));
    };
    const filtraTot = (llista, q) => {
        const cru = String(q || ''), p = paraulesDj(cru);
        if (!p.length) return llista;
        const treuEl = s => s.replace(/(?:^|([^\p{L}\p{N}]))(?:[ldcjnsmt]|qu)['’‘`´ʼ‛′＇](\p{L}{3,})/giu, '$1$2');
        const pEl = paraulesDj(treuEl(cru));
        const pNet = paraulesDj(senseAfegitsDj(treuEl(cru)));
        return llista.filter(c => {
            const raw = (c.titol || '') + ' ' + (c.sub || '') + ' ' + (c.cami || '');
            const partit = plegaDj(raw.replace(APOSTROFS_DJ, ' ')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
            const barres = [...raw.matchAll(/\b(\p{L}{1,3})\/(\p{L}{1,3})\b/gu)].map(m => plegaDj(m[1] + m[2])).join(' ');
            const x = [paraulesDj(raw).join(' '), partit, partit.replace(/\b([ldcjnsmt]|qu)\s+(\p{L}{2,})\b/gu, '$1$2'), /[&+]/.test(raw) ? 'and' : '', barres].join(' ');
            return p.every(w => x.includes(w)) || (pEl.length > 0 && pEl.every(w => x.includes(w)))
                || (pNet.length > 0 && pNet.length < p.length && pNet.every(w => x.includes(w)));
        });
    };

    /** El que es recorda de cada cançó: CUE, punts i ritme. Les 600 darreres. */
    function creaMemoria(ls, clau = 'radioDJ', max = 600) {
        let m = {};
        try { m = JSON.parse(ls.getItem(clau) || '{}') || {}; } catch {}
        return {
            llegeix: id => m[id] || null,
            desa(id, dades) {
                const { [id]: _, ...resta } = m, claus = Object.keys(resta);
                for (const k of claus.slice(0, Math.max(0, claus.length - max + 1))) delete resta[k];
                m = { ...resta, [id]: { ...(m[id] || {}), ...dades } };
                try { ls.setItem(clau, JSON.stringify(m)); } catch {}
            },
        };
    }

    const boto = o => Botons.html(o);
    /** No hi ha cap cançó ni cap carpeta per tornar a obrir, encara que hi hagi llistes. */
    const senseRes = c => !c.perId.size && !c.secs.some(s => s.tancada);
    /** Encara no hi ha cap cançó: es pot triar una carpeta, a tot arreu. Al Mac, si l'app és tancada, també es pot obrir. */
    const htmlBuida = (t, { ambCarpeta, tancada, despertant }) => `<div class="dj-avis">${esc(tancada ? t.tancada : t.buida)}<p>${ambCarpeta ? boto({ text: t.carpeta, titol: t.carpeta, led: 'or', dades: { 'dj-carpeta': 'tria' } }) : ''}${tancada
        ? boto({ text: despertant ? '…' : t.obreApp, titol: t.obreApp, led: 'blau', dades: { 'dj-desperta': '1' }, inactiu: despertant }) : ''}</p></div>`;
    const roda = (ordre, nom) => `<label class="dj-roda" data-ctl="${ordre}" data-tipus="roda" role="slider" tabindex="0" aria-label="${nom}"><i></i><span>${nom}</span></label>`;
    const fader = (ordre, tipus, nom, dins = '') => `<div class="dj-fader ${tipus}" data-ctl="${ordre}" data-tipus="${tipus}" role="slider" tabindex="0" aria-label="${nom}">${dins}<i></i></div>`;

    function htmlPlat(d) {
        const p = LLETRA[d], led = d ? 'taronja' : 'blau';
        const o = (que, val) => ({ 'dj-fes': p + '.' + que, ...(val === undefined ? {} : { val }) });
        return `<section class="dj-plat dj-${p}" data-plat="${d}">
            <header><button type="button" class="dj-nom" data-dj-obre="${d}"><b></b><small></small></button>
                <div class="dj-ritme"><button type="button" class="dj-mig" data-dj-fes="${p}.meitat" title="÷2">½</button><button type="button" class="dj-bpm" data-dj-fes="${p}.tap"><b>–</b><small></small></button><button type="button" class="dj-mig" data-dj-fes="${p}.doble" title="×2">×2</button></div></header>
            <div class="dj-tot" data-dj-tot="${d}"><canvas></canvas><i></i><span></span></div>
            <div class="dj-cos">
                <div class="dj-tr">${boto({ cristall: true, ico: 'play', titol: 'Play', dades: o('play') })}${boto({ text: 'CUE', led: 'ambre', dades: o('cue') })}${boto({ text: 'STOP', led: 'vermell', dades: o('stop') })}${boto({ text: 'MAGIC', led, dades: o('magic'), classe: 'dj-magic' })}</div>
                <div class="dj-lloc"><div class="dj-disc" data-dj-disc="${d}"><div class="dj-vinil"><img alt="" hidden><b></b></div><span class="dj-posa"></span></div></div>
                ${fader(p + '.pitch', 'vert', 'PITCH', '<em></em>')}
            </div>
            <div><div class="dj-pads">${[1, 2, 4, 8].map(n => boto({ text: '↻' + n, titol: 'Loop ' + n, led, dades: o('bucle', n), classe: 'dj-bucle' })).join('')}${[0, 1, 2, 3].map(i => boto({ text: 'C' + (i + 1), titol: 'Hot cue ' + (i + 1), dades: o('punt', i), classe: 'dj-punt', estil: '--p:' + PUNTS[i] })).join('')}</div>
            <div class="dj-bank">${Motor.MOSTRES.map((nom, i) => Math.floor(i / 4) === d ? `<button type="button" data-hw="sample" data-i="${i}" data-d="${d}">${nom}</button>` : '').join('')}</div></div>
        </section>`;
    }

    const htmlCanal = d => { const p = LLETRA[d]; return `<div class="dj-canal dj-${p}"><div class="dj-rodes">${roda(p + '.alt', 'HIGH')}${roda(p + '.mig', 'MID')}${roda(p + '.baix', 'LOW')}${roda(p + '.filtre', 'FILTER')}${roda(p + '.eco', 'ECHO')}</div>${fader(p + '.vol', 'vert', 'VOLUME', '<em></em>')}</div>`; };

    /** `taula`: amb una de debò, la llista, AUTO i MIX són peces seves, i aquí no es repeteixen. */
    const htmlBarra = (taula = false) => `<div class="dj-barra">
            ${boto({ ico: 'creu', titol: '', dades: { 'dj-surt': '1' }, classe: 'led-m dj-surt' })}
            ${taula ? '' : boto({ text: '♫', led: 'or', dades: { 'dj-llista': '1' }, classe: 'led-m dj-obre' })}
            ${taula ? '' : boto({ text: 'AUTOMIX NOW!', led: 'verd', dades: { 'dj-fes': 'automix' }, classe: 'led-m dj-ara' })}
            ${taula ? '' : boto({ text: 'AUTO', led: 'verd', dades: { 'dj-fes': 'auto' }, classe: 'led-m dj-auto' })}
            ${taula ? '' : boto({ ico: 'canta', titol: 'Lyrics', led: 'rosa', dades: { 'dj-lletra': '1' }, classe: 'led-m dj-canta' })}
            ${boto({ text: 'S2', titol: 'Traktor Kontrol S2 MK3', led: 'blau', dades: { 'dj-mesa': '1' }, classe: 'led-m dj-mesa' })}
            ${boto({ ico: 'taula', titol: '', led: 'blau', dades: { 'dj-taules': '1' }, classe: 'led-m dj-skin' })}
            ${taula ? boto({ ico: 'lupa', titol: '', led: 'or', dades: { 'dj-lupa': '1' }, classe: 'led-m dj-lupa' }) : ''}
        </div>`;
    /**
     * El botó que engega AUTO: la joia de la taula, més gran i sempre verda. De fora a dins: la
     * resplendor, el metall, l'anell de llums que corre, la cúpula i el reflex. Amb AUTO parat va d'apagat a encès, tot alhora
     * (`ajPols`), per cridar; quan AUTO punxa (`.ences`) és verd fix, sense res que es mogui: mentre es mescla no gasta res.
     */
    const htmlComenca = (dades = 'data-dj-comenca="1"') => `<button type="button" ${dades} class="dj-comenca"><i class="aj-halo"></i><i class="aj-metall"></i><i class="aj-leds"></i><i class="aj-cupula"></i>`
        + `<b data-t="AUTO">AUTO</b><i class="aj-lluis"></i></button>`;
    const ESTIL_AUTO = `:is(#dj,.bib-cap,.bib-fila) .dj-comenca{--s:40px;--led:60,255,140;--pols:2.2s;position:relative;flex:none;width:var(--s);height:var(--s);margin:0 8px;padding:0;border:0;border-radius:50%;background:none;isolation:isolate;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .16s cubic-bezier(.34,1.56,.64,1)}
.dj-comenca i{position:absolute;display:block;border-radius:50%;pointer-events:none}
.aj-halo{inset:-30%;z-index:-1;background:radial-gradient(circle closest-side,rgba(var(--led),.9) 58%,rgba(var(--led),.34) 74%,transparent)}
.aj-halo,.aj-cupula::before,.dj-comenca>b::after{animation:ajPols var(--pols) cubic-bezier(.45,0,.55,1) infinite}
@keyframes ajPols{0%,100%{opacity:0}45%,60%{opacity:1}}
/* Les lletres canvien de clares a fosques de cop, a mig encendre: pel camí es quedarien grises */
.dj-comenca>b::after{animation-name:ajLletra}
@keyframes ajLletra{0%,19%,83%,100%{opacity:0}22%,80%{opacity:1}}
.aj-metall{inset:0;background:conic-gradient(from 18deg,#55585f,#fff 7%,#a3a7ae 14%,#3a3d43 25%,#9a9ea6 35%,#fff 41%,#8d9198 50%,#34373c 60%,#f6f7f9 72%,#8d9198 80%,#4c4f56 90%,#55585f);box-shadow:0 0 0 1px #050506,0 4px 9px rgba(0,0,0,.8),inset 0 1px 1px rgba(255,255,255,.85),inset 0 -1px 2px rgba(0,0,0,.7)}
.aj-metall::before{content:'';position:absolute;inset:0;border-radius:50%;background:repeating-conic-gradient(rgba(0,0,0,.55) 0 1.7deg,rgba(255,255,255,.3) 1.7deg 3.4deg,transparent 3.4deg 5deg);-webkit-mask:radial-gradient(circle closest-side,transparent 91%,#000 93%);mask:radial-gradient(circle closest-side,transparent 91%,#000 93%)}
.aj-metall::after{content:'';position:absolute;inset:8%;border-radius:50%;background:#040405;box-shadow:0 0 0 .5px rgba(255,255,255,.35),inset 0 2px 4px #000}
/* Vint-i-quatre llums: la màscara no es mou, el feix hi passa per sota */
.aj-leds{inset:9.5%;-webkit-mask:repeating-conic-gradient(from -5deg,#000 0 10deg,transparent 10deg 15deg);mask:repeating-conic-gradient(from -5deg,#000 0 10deg,transparent 10deg 15deg)}
.aj-leds::before{content:'';position:absolute;inset:0;border-radius:50%;background:conic-gradient(rgba(var(--led),.26) 0 6%,rgba(var(--led),.5) 20%,rgb(var(--led)) 40%,#fff 48.5%,rgba(var(--led),.26) 50% 56%,rgba(var(--led),.5) 70%,rgb(var(--led)) 90%,#fff 98.5%,rgba(var(--led),.26));animation:djgira 2.4s linear infinite}
.aj-cupula{inset:18.5%;background:radial-gradient(circle at 50% 30%,#1f6239,#0c301b 60%,#04120a);box-shadow:0 0 0 1.5px #060607,inset 0 -3px 6px rgba(0,0,0,.6)}
.aj-cupula::before{content:'';position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 50% 56%,color-mix(in srgb,rgb(var(--led)) 16%,#fff) 0,color-mix(in srgb,rgb(var(--led)) 55%,#fff) 36%,rgb(var(--led)) 68%,color-mix(in srgb,rgb(var(--led)) 50%,#000));box-shadow:0 0 12px rgba(var(--led),.95)}
.aj-lluis{inset:19.5%;z-index:2;overflow:hidden;background:radial-gradient(ellipse 58% 27% at 50% 13%,rgba(255,255,255,.55),rgba(255,255,255,.1) 74%,transparent 78%)}
.aj-lluis::after{content:'';position:absolute;inset:-10%;background:linear-gradient(108deg,transparent 40%,rgba(255,255,255,.85) 50%,transparent 60%);transform:translateX(-130%);animation:ajReflex 4.4s ease-in-out infinite}
@keyframes ajReflex{0%,58%{transform:translateX(-130%)}86%,100%{transform:translateX(130%)}}
.dj-comenca>b{position:absolute;inset:0;z-index:3;display:flex;align-items:center;justify-content:center;color:rgb(134,226,170);pointer-events:none;font:500 calc(var(--s)*.25)/1 "Avenir Next Condensed","Roboto Condensed",sans-serif-condensed,"Arial Narrow",sans-serif;letter-spacing:.03em}
.dj-comenca>b::after{content:attr(data-t);position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#04130a}
:is(#dj,.bib-cap,.bib-fila) .dj-comenca:active{transform:scale(.94)}
:is(#dj,.bib-cap,.bib-fila) .dj-comenca.carrega{--pols:.8s}.dj-comenca.carrega .aj-leds::before{animation-duration:.7s}
:is(#dj,.bib-cap,.bib-fila) .dj-comenca.ences :is(i,b),:is(#dj,.bib-cap,.bib-fila) .dj-comenca.ences :is(i,b)::before,:is(#dj,.bib-cap,.bib-fila) .dj-comenca.ences :is(i,b)::after{animation:none}
.dj-comenca.ences .aj-leds::before{background:rgb(var(--led))}
@media (hover:hover){:is(#dj,.bib-cap,.bib-fila) .dj-comenca:hover{transform:scale(1.05)}:is(#dj,.bib-cap,.bib-fila) .dj-comenca:hover .aj-leds::before{animation-duration:1.3s}}
@media (prefers-reduced-motion:reduce){:is(#dj,.bib-cap,.bib-fila) .dj-comenca :is(i,b),:is(#dj,.bib-cap,.bib-fila) .dj-comenca :is(i,b)::before,:is(#dj,.bib-cap,.bib-fila) .dj-comenca :is(i,b)::after{animation:none}}
@keyframes djgira{to{transform:rotate(360deg)}}
/* A la Biblioteca n'hi ha a dotzenes: les llistes criden només amb la llum, i les cançons s'estan quietes fins que s'hi va */
:is(#dj,.bib-cap,.bib-fila) .dj-comenca:not([data-dj-comenca]){--s:34px;margin:0 1px}
.dj-comenca:not([data-dj-comenca]) .aj-halo{inset:-17%}
:is(.bib-cap,.bib-fila) .dj-comenca:not(:hover) .aj-leds::before,:is(.bib-cap,.bib-fila) .dj-comenca:not(:hover) .aj-lluis::after{animation:none}
.bib-fila .dj-comenca:not(:hover) .aj-halo,.bib-fila .dj-comenca:not(:hover) .aj-cupula::before,.bib-fila .dj-comenca:not(:hover)>b::after{animation:none}
.bib-fila .dj-comenca:not(:hover) .aj-halo{opacity:.3}
:is(.bib-cap,.bib-fila) .dj-comenca[disabled]{opacity:.35;pointer-events:none}
`;
    const htmlLlista = () => `<div class="dj-llista"><div class="dj-cerca"><div class="dj-tria">${boto({ ico: 'fet', titol: '', led: 'verd', classe: 'led-m dj-marca dj-tots' })}<div class="dj-diu"><b></b><small></small><i></i></div>${boto({ ico: 'amplia', titol: '', led: 'blau', dades: { 'dj-gran': '1' }, classe: 'led-m dj-gran' })}${boto({ ico: 'comandaments', titol: '', led: 'vermell', dades: { 'dj-tanca': '1' }, classe: 'led-m dj-tanca' })}${boto({ ico: 'ordre', titol: '', led: 'blau', dades: { 'dj-ordre': '1' }, classe: 'led-m dj-ordre' })}${htmlComenca()}</div><div class="prisma"><span class="prisma-aura"></span><span class="prisma-aura dos"></span><span class="prisma-llum"></span><label class="prisma-cos"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></label></div>${boto({ ico: 'carpetaMes', titol: '', led: 'or', dades: { 'dj-carpeta': 'tria' }, classe: 'led-m dj-carpeta' })}${boto({ ico: 'mes', titol: '', led: 'verd', dades: { 'dj-nova': '1' }, classe: 'led-m dj-mes' })}</div><form class="dj-nova" hidden><input type="text" maxlength="120" autocomplete="off" enterkeyhint="done">${boto({ text: '—', titol: '', led: 'verd', dades: { 'dj-crea': '1' }, classe: 'led-m' })}</form><div class="dj-files"></div></div>
        <div class="dj-fitxa" hidden></div>`;

    const html = () => `<div id="dj" dir="ltr">
        ${htmlBarra()}
        <div class="dj-ones"><canvas></canvas></div>
        ${htmlPlat(0)}
        <section class="dj-mescla"><div class="dj-canals">${htmlCanal(0)}${htmlCanal(1)}</div>${fader('creuat', 'horitz', 'CROSSFADER')}</section>
        ${htmlPlat(1)}
        ${htmlLlista()}
    </div>`;

    /** Amb una taula de debò: a dalt, la pantalla amb les ones; a sota, la taula sencera. */
    function htmlHW(t) {
        const info = d => `<div class="hw-info" data-plat="${d}">${t.sensePlat ? `<div class="dj-disc hw-mini" data-dj-disc="${d}"><div class="dj-vinil"><img alt="" hidden><b></b></div><span class="dj-posa"></span></div>` : ''}<button type="button" class="dj-nom" data-dj-obre="${d}"><b></b><small></small><span class="hw-mescla" aria-hidden="true"><b></b></span></button></div>
            <div class="hw-ritme" data-plat="${d}"><canvas class="hw-esp"></canvas><button type="button" class="dj-bpm" data-dj-fes="${LLETRA[d]}.tap"><b>–</b><small></small></button></div>`;
        const tot = d => `<div data-plat="${d}"><div class="dj-tot" data-dj-tot="${d}"><canvas></canvas><i></i></div></div>`;
        return `<div id="dj" class="hw" dir="ltr">
        ${htmlBarra(true)}
        <div class="hw-pantalla">${info(0)}<div class="hw-ona">${tot(0)}<div class="dj-ones"><canvas></canvas></div>${tot(1)}</div>${info(1)}</div>
        <div class="hw-lloc">${Skins.htmlTaula(t)}</div>
        ${htmlLlista()}
    </div>`;
    }

    const ESTIL = `
#dj-panel{overflow:hidden}
#dj{--a:86,196,255;--b:255,122,92;position:relative;flex:1;min-width:0;min-height:0;display:grid;gap:6px;padding:6px max(8px,env(safe-area-inset-right)) calc(6px + env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));container-type:size;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#dj-panel:not(.hidden){display:flex}
#dj .dj-a{--c:var(--a)}#dj .dj-b{--c:var(--b)}
#dj .led-taronja{--led:255,122,92}
#dj button{touch-action:manipulation}
#dj .dj-apren{position:absolute;z-index:30;left:50%;top:8px;transform:translateX(-50%);display:flex;align-items:center;gap:8px;max-width:calc(100% - 16px);padding:8px 10px 8px 16px;border-radius:14px;background:rgba(14,15,20,.95);box-shadow:0 0 0 2px #ffd23c,0 10px 30px rgba(0,0,0,.7);color:#fff}
.dj-apren div{display:grid;gap:1px;min-width:0}.dj-apren div b{font-size:17px;color:#ffd23c}.dj-apren div span{font-size:13px;line-height:1.25}.dj-apren em{font-style:normal;font-size:12px;opacity:.7;margin:0 4px}
/* Premut o encès: el cristall s'omple de color i s'il·lumina per dins, amb les capes del botó de play */
#dj .btn-led{--clar:240,244,255;--ple:112,122,150;--fosc:30,34,48}
#dj .led-rosa{--clar:255,214,244;--ple:222,44,168;--fosc:92,4,66}
#dj .led-verd{--clar:150,255,190;--ple:14,170,72;--fosc:2,74,32}
#dj .led-or{--clar:255,244,170;--ple:226,164,0;--fosc:104,62,0}
#dj .led-ambre{--clar:255,232,160;--ple:226,140,0;--fosc:104,52,0}
#dj .led-blau{--clar:190,236,255;--ple:10,122,206;--fosc:2,42,92}
#dj .led-taronja{--clar:255,206,180;--ple:232,78,34;--fosc:106,22,4}
#dj .led-vermell{--clar:255,190,200;--ple:222,28,62;--fosc:98,0,22}
#dj .btn-led:not(.btn-3d):is(.encen,.viu,:active:not(:disabled)){color:#fff;text-shadow:0 0 6px rgba(var(--clar),.95),0 1px 1px rgba(0,0,0,.45);border-color:#07080c;
background:radial-gradient(75% 62% at 50% 106%,rgba(var(--clar),.95),rgba(var(--led),.55) 45%,transparent 78%),linear-gradient(180deg,rgba(var(--ple),.94),rgba(var(--fosc),.94));
box-shadow:inset 0 0 0 1.5px rgb(var(--led)),inset 0 0 0 2.5px rgba(0,0,0,.5),inset 0 0 0 3.5px rgba(var(--clar),.4),inset 0 4px 3px -1px rgba(255,255,255,.5),inset 0 -6px 7px -3px rgba(0,0,0,.4),0 1px 0 rgba(255,255,255,.14),0 4px 9px rgba(0,0,0,.5)}
#dj .btn-led:not(.btn-3d):is(.encen,.viu,:active:not(:disabled)) svg{filter:drop-shadow(0 0 4px rgba(var(--clar),.9))}
#dj .btn-led:not(.btn-3d):is(.encen,.viu,:active:not(:disabled))::before{z-index:-1;left:7%;right:7%;top:4.5px;bottom:auto;width:auto;height:40%;margin:0;opacity:1;border-radius:6px 6px 50% 50%/6px 6px 34% 34%;background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,255,255,.06));box-shadow:none}
#dj .btn-led:not(.btn-3d):is(.encen,.viu,:active:not(:disabled))::after{box-shadow:0 0 8px 1px rgba(var(--led),.9),0 0 22px 4px rgba(var(--led),.5)}
#dj .btn-led:not(.btn-3d):is(.encen,:active:not(:disabled)):not(.viu)::after{opacity:.75}
.dj-barra{grid-area:barra;display:flex;align-items:center;justify-content:center;gap:10px}
.dj-barra .dj-surt{margin-right:auto;display:none}.dj-barra .dj-skin{display:none}
.dj-barra .dj-ara{min-width:150px;letter-spacing:.06em}
@media (max-width:350px){.dj-barra{gap:6px}.dj-barra .dj-ara{min-width:0;letter-spacing:0}}
.dj-ones{grid-area:ones;position:relative;min-height:0;border-radius:10px;overflow:hidden;background:#06060c;border:1px solid rgba(255,255,255,.1);touch-action:none;cursor:ew-resize}
#dj canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.dj-plat{min-width:0;min-height:0;display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;gap:5px;padding:6px;border-radius:12px;background:linear-gradient(180deg,rgba(var(--c),.13),rgba(255,255,255,.03) 45%);border:1px solid rgba(var(--c),.3)}
.dj-plat.dj-a{grid-area:a}.dj-plat.dj-b{grid-area:b}
.dj-plat header{display:flex;align-items:center;gap:8px;min-width:0}
.dj-nom{flex:1;min-width:0;text-align:left;line-height:1.15}
.dj-nom b,.dj-nom small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dj-nom b{font-size:13px;font-weight:700}.dj-nom small{font-size:10.5px;color:rgba(255,255,255,.55);min-height:12px;font-variant-numeric:tabular-nums}
.dj-ritme{display:flex;align-items:center;gap:3px;flex:none}
.dj-bpm{min-width:50px;text-align:right;line-height:1;font-variant-numeric:tabular-nums}
.dj-bpm b{display:block;font-size:17px;font-weight:800;color:rgb(var(--c))}.dj-bpm small{font-size:9.5px;color:rgba(255,255,255,.5)}
.dj-mig{display:none;width:24px;height:28px;border-radius:7px;font-size:11px;color:rgba(255,255,255,.6)}
.dj-avis p{margin-top:12px;display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
.dj-tot{position:relative;height:22px;border-radius:6px;overflow:hidden;background:rgba(0,0,0,.45);touch-action:none;cursor:pointer}
.dj-tot>i{position:absolute;inset:0;opacity:0;pointer-events:none;will-change:transform}.dj-tot>i::before{content:'';position:absolute;top:0;bottom:0;left:0;width:2px;background:#fff;box-shadow:0 0 6px #fff}
.dj-cos{display:grid;grid-template-columns:auto minmax(0,1fr) 26px;gap:8px;min-height:0}
.dj-b .dj-cos{grid-template-columns:26px minmax(0,1fr) auto}
.dj-b .dj-tr{order:3}.dj-b .dj-lloc{order:2}.dj-b .dj-cos .dj-fader{order:1}
.dj-tr{display:grid;grid-auto-rows:minmax(0,1fr);gap:5px;width:62px;min-height:0}
#dj .dj-tr .btn-led,#dj .dj-pads .btn-led{width:100%;height:100%;min-height:26px;max-height:58px;padding:0;align-self:center;font-size:11px;letter-spacing:.04em}
#dj .dj-tr .btn-3d{--r:12px}
#dj .dj-tr .btn-3d .glif{width:22px;height:22px}
.dj-lloc{container-type:size;display:grid;place-items:center;min-height:0;min-width:0}
.dj-disc{position:relative;width:min(100cqw,100cqh);height:min(100cqw,100cqh);border-radius:50%;touch-action:none;cursor:grab;box-shadow:0 0 0 2px rgba(var(--c),.55),0 6px 22px rgba(0,0,0,.6);transition:box-shadow .2s}
.dj-disc.sona{box-shadow:0 0 0 2px rgb(var(--c)),0 0 22px rgba(var(--c),.6)}
.dj-disc.ma{cursor:grabbing;box-shadow:0 0 0 3px #fff,0 0 26px rgba(var(--c),.8)}
.dj-vinil{position:absolute;inset:0;border-radius:50%;overflow:hidden;will-change:transform;background:repeating-radial-gradient(circle,#15151b 0 2px,#0b0b10 2px 4px)}
.dj-vinil::before{content:'';position:absolute;inset:0;z-index:2;border-radius:50%;pointer-events:none;background:linear-gradient(rgb(var(--c)),rgb(var(--c))) 50% 0/4px 13% no-repeat,radial-gradient(circle,#0b0b10 0 2.5%,#d4d4d8 2.6% 4%,transparent 4.2%),repeating-radial-gradient(circle,transparent 0 5px,rgba(0,0,0,.13) 5px 6px)}
.dj-vinil img{position:absolute;inset:7%;width:86%;height:86%;border-radius:50%;object-fit:cover;pointer-events:none}
.dj-vinil>b{position:absolute;inset:7%;border-radius:50%;display:grid;place-items:center;font-size:calc(min(100cqw,100cqh)*.3);font-weight:800;color:rgba(255,255,255,.85);background:radial-gradient(circle at 35% 30%,rgba(var(--c),.75),rgba(var(--c),.22))}
.dj-vinil img:not([hidden])~b{display:none}
.dj-disc::after{content:'';position:absolute;inset:0;border-radius:50%;pointer-events:none;background:conic-gradient(from 20deg,transparent 0 8%,rgba(255,255,255,.16) 13%,transparent 19% 58%,rgba(255,255,255,.12) 63%,transparent 69%)}
.dj-posa{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:14%;font-size:12px;font-weight:700;border-radius:50%;background:rgba(8,8,14,.78)}
.dj-disc.buit .dj-posa{display:grid}.dj-disc.buit{cursor:pointer}
.dj-disc.carrega::before{content:'';position:absolute;inset:-3px;border-radius:50%;z-index:3;border:3px solid transparent;border-top-color:rgb(var(--c));animation:djgira .8s linear infinite}
@keyframes djtria{50%{box-shadow:0 0 0 2px rgb(var(--tria,var(--a))),0 0 30px rgba(var(--tria,var(--a)),.75)}}
@keyframes djgira{to{transform:rotate(1turn)}}
.dj-disc.fora{cursor:grabbing;background:radial-gradient(circle,#d4d4d8 0 2%,#0b0b10 2.2% 5%,#24242c 5.2% 60%,#17171d 60.5% 97%,#0b0b10)}
.dj-disc.fora>.dj-vinil{opacity:0}.dj-disc.fora::after{display:none}
/* El disc que s'ha tret del plat, a la mà o volant */
.dj-vol{position:fixed;z-index:9999;margin:0;pointer-events:none;will-change:transform;box-shadow:0 18px 50px rgba(0,0,0,.75),0 0 0 2px rgb(var(--c))}
.dj-bank{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin-top:4px}
.dj-bank button{touch-action:none;user-select:none;cursor:pointer;min-height:30px;font:800 clamp(8px,1vw,12px) system-ui;color:rgb(var(--c));background:rgba(var(--c),.1);border:1px solid rgba(var(--c),.5);border-radius:6px;padding:0}
.dj-bank button.prem,.dj-bank button:active{color:#081019;background:rgb(var(--c));box-shadow:0 0 10px rgba(var(--c),.4)}
.hw-pad[data-so]::after{content:attr(data-so);position:absolute;inset:0;display:grid;place-items:center;color:white;text-shadow:0 1px 3px #000;font:800 8px system-ui;pointer-events:none}
.hw-pad[data-so]>span{visibility:hidden}
.dj-pads{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px;grid-auto-rows:30px}
#dj .dj-punt{--led:226,232,255;color:rgba(255,255,255,.45)}
#dj .dj-punt.encen{color:#0b0b10;background:var(--p);border-color:var(--p)}
#dj .dj-magic{background-image:linear-gradient(115deg,transparent 42%,rgba(255,255,255,.42) 50%,transparent 58%),linear-gradient(155deg,rgba(var(--led),.5),rgba(var(--led),.16));color:#fff}
.dj-mescla{grid-area:m;min-width:0;min-height:0;display:grid;grid-template-rows:minmax(0,1fr) auto;gap:6px;padding:6px 8px;border-radius:12px;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.12)}
.dj-canals{display:grid;grid-template-columns:1fr 1fr;gap:10px;min-height:0}
.dj-canal{display:grid;grid-template-columns:minmax(0,1fr) 28px;gap:6px;min-height:0}
.dj-canal.dj-b{grid-template-columns:28px minmax(0,1fr)}.dj-canal.dj-b .dj-fader{order:-1}
.dj-rodes{display:grid;grid-auto-rows:minmax(0,1fr);min-height:0}
.dj-roda{--v:.5;position:relative;container-type:size;display:block;min-height:0;min-width:0;touch-action:none;cursor:ns-resize}
.dj-roda i{position:absolute;left:50%;--d:min(100cqw,calc(100cqh - 11px),64px);top:calc((100cqh - 11px - var(--d))/2);width:var(--d);height:var(--d);margin-left:calc(var(--d)/-2);border-radius:50%;background:radial-gradient(circle at 50% 50%,#23232d 0 58%,transparent 59%),conic-gradient(from 225deg,rgb(var(--c)) calc(var(--v)*270deg),rgba(255,255,255,.14) 0 270deg,transparent 0)}
.dj-roda i::after{content:'';position:absolute;left:50%;top:50%;width:2.5px;height:34%;margin-left:-1.25px;border-radius:2px;background:#fff;transform-origin:50% 0;transform:rotate(calc(45deg + var(--v)*270deg))}
.dj-roda span{position:absolute;left:0;right:0;--d:min(100cqw,calc(100cqh - 11px),64px);top:calc((100cqh - 11px + var(--d))/2);text-align:center;font-size:8.5px;line-height:10px;font-weight:700;letter-spacing:.03em;color:rgba(255,255,255,.6)}
.dj-fader{--v:.5;position:relative;min-height:0;touch-action:none;border-radius:8px;background:rgba(0,0,0,.35)}
.dj-fader.vert{cursor:ns-resize}
.dj-fader.vert::before{content:'';position:absolute;left:50%;top:8px;bottom:8px;width:4px;margin-left:-2px;border-radius:3px;background:rgba(255,255,255,.16)}
.dj-fader.vert>i{position:absolute;left:1px;right:1px;height:20px;top:calc((1 - var(--v))*(100% - 20px));border-radius:5px;background:linear-gradient(180deg,#f4f4f5,#a1a1aa 46%,#18181b 47% 53%,#a1a1aa 54%,#71717a);box-shadow:0 2px 6px rgba(0,0,0,.6)}
.dj-canal .dj-fader em{position:absolute;left:50%;bottom:8px;width:10px;height:calc(100% - 16px);margin-left:-5px;border-radius:3px;background:linear-gradient(0deg,#22c55e 0 60%,#facc15 78%,#ef4444);clip-path:inset(calc((1 - var(--n,0))*100%) 0 0 0);opacity:.85}
.dj-cos .dj-fader em{position:absolute;left:20%;right:20%;top:50%;height:2px;margin-top:-1px;background:rgba(255,255,255,.6)}
.dj-fader.horitz{height:34px;cursor:ew-resize}
.dj-fader.horitz::before{content:'';position:absolute;left:12px;right:12px;top:50%;height:4px;margin-top:-2px;border-radius:3px;background:linear-gradient(90deg,rgb(var(--a)),rgba(255,255,255,.25) 50%,rgb(var(--b)))}
.dj-fader.horitz>i{position:absolute;top:3px;bottom:3px;width:26px;left:calc(var(--v)*(100% - 26px));border-radius:6px;background:linear-gradient(90deg,#e4e4e7,#a1a1aa 44%,#18181b 46% 54%,#a1a1aa 56%,#71717a);box-shadow:0 2px 7px rgba(0,0,0,.6)}
.dj-llista{grid-area:l;min-height:0;min-width:0;display:flex;flex-direction:column;gap:6px;border-radius:12px;padding:6px;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.12)}
.dj-cerca{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
#dj .dj-cerca .prisma{flex:1 1 230px;min-width:0;margin:5px 7px 5px 0;padding:2px;border-radius:15px}
#dj .dj-cerca .prisma-cos{border-radius:13px;padding-left:12px;cursor:text}.dj-cerca .prisma-cos svg{width:16px;height:16px;flex:none}
#dj .dj-cerca .prisma-aura{inset:-4px;border-radius:19px;filter:blur(7px)}
.dj-cerca .prisma input{flex:1;min-width:0;height:38px;padding:0 10px;font-size:15px;font-weight:600;color:#fff;background:none;border:0;outline:none}
.dj-cerca .prisma input::placeholder{color:rgba(255,255,255,.6)}.dj-cerca .prisma input::-webkit-search-cancel-button{display:block}
#dj .prisma:not(:focus-within),#dj .prisma:not(:focus-within) *,#dj .prisma:not(:focus-within) ::before,#dj .prisma:not(:focus-within) ::after{animation:none}
#dj .prisma:not(:focus-within) .prisma-aura{opacity:.5}#dj .prisma:not(:focus-within) .prisma-aura.dos{opacity:.25}
.dj-tria{display:flex;align-items:center;gap:6px;flex:3 1 330px;min-width:0}
/* Si tot hi cap en una ratlla, el cercador va el primer; si no, ja és a l'esquerra de la seva */
@container (min-width:720px){#dj .dj-cerca .prisma{order:-1}}
.dj-diu{position:relative;flex:1;min-width:0;line-height:1.15;padding:2px 0 4px}
.dj-diu b,.dj-diu small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dj-diu b{font-size:13px;font-weight:700}.dj-diu small{font-size:10.5px;color:rgba(255,255,255,.6)}
.dj-diu i{position:absolute;left:0;right:0;bottom:0;height:2px;border-radius:2px;background:linear-gradient(90deg,#4ade80,#22d3ee);transform:scaleX(var(--fet,0));transform-origin:0 50%;transition:transform .4s;opacity:0}
.dj-diu.escolta i{opacity:1}
#dj .dj-marca{flex:none;width:30px;min-width:30px;padding:0}
#dj .dj-marca svg{opacity:.18}#dj .dj-marca.encen svg{opacity:1}
#dj .dj-marca.mig:not(.encen){box-shadow:inset 0 0 0 1.5px rgba(74,222,128,.75)}#dj .dj-marca.mig:not(.encen) svg{opacity:.7;color:#4ade80}
#dj .dj-gran{display:none}#dj .dj-tria .led-text{flex:none}#dj .dj-comenca.res:not(.ences){display:none}
${ESTIL_AUTO}.dj-cap{display:flex;align-items:center;gap:8px;min-width:0;min-height:42px;padding:3px 8px 3px 5px;border-radius:10px;background:linear-gradient(90deg,rgba(var(--a),.2),rgba(255,255,255,.05));border:1px solid rgba(var(--a),.28)}
.dj-sec{min-width:0;border-radius:11px}.dj-sec.obert{grid-column:1/-1}
.dj-dins{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,330px),1fr));gap:4px 8px;margin-top:4px}
.dj-dins:has(>.forat)>.llista-buida{display:none}.dj-dins:empty{min-height:42px}
.dj-sec.cau>.dj-cap{border-color:rgba(255,214,0,.85);box-shadow:0 0 18px rgba(255,214,0,.25)}
.movent .dj-sec.soltes.buida{display:block}
.dj-fila.copia .dj-marca:not(.encen) svg{opacity:.18}
.dj-nova{display:flex;gap:6px}.dj-nova[hidden]{display:none}.dj-nova .btn-led{flex:none}
.dj-cap.obert{position:sticky;top:0;z-index:3;background:linear-gradient(90deg,rgb(24,46,64),rgb(26,27,38))}
.dj-cap.ara{border-color:#ffd600;box-shadow:inset 0 0 0 1px #ffd600}
.dj-cap>button.dj-plega{flex:1;min-width:0;display:flex;align-items:center;gap:8px;text-align:left;min-height:36px}
.dj-plega img,.dj-plega s{width:34px;height:34px;flex:none;border-radius:7px;object-fit:cover;background:rgba(255,255,255,.08);display:grid;place-items:center;text-decoration:none;font-size:17px}
.dj-plega span{flex:1;min-width:0;line-height:1.2}
.dj-plega b,.dj-plega small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dj-plega b{font-size:13.5px;font-weight:700}.dj-plega small{font-size:10.5px;color:rgba(255,255,255,.6)}
.dj-plega svg{width:16px;height:16px;flex:none;opacity:.7;transition:transform .15s}.obert>.dj-plega svg{transform:rotate(180deg)}
.dj-fila.triada{background:rgba(74,222,128,.13)}
.dj-fila>em{flex:none;min-width:22px;text-align:center;font-style:normal;font-size:13px;font-weight:800;color:#4ade80;font-variant-numeric:tabular-nums}
.dj-nova input{min-width:0;flex:1 1 150px;height:32px;border-radius:9px;padding:0 10px;font-size:13px;color:#fff;background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.14);outline:none}
.dj-files{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,330px),1fr));gap:4px 8px;align-content:start;user-select:none}
.dj-fila{display:flex;align-items:center;gap:8px;min-width:0;padding:3px 5px;border-radius:9px;background:rgba(255,255,255,.05);content-visibility:auto;contain-intrinsic-size:auto 42px}
.dj-fila.posada{opacity:.6}
.dj-fila>div{flex:1;min-width:0;line-height:1.2;cursor:pointer}
.dj-fila b,.dj-fila small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dj-fila b{font-size:13px;font-weight:600}.dj-fila small{font-size:10.5px;color:rgba(255,255,255,.5)}
.dj-fila img,.dj-fila>s{width:34px;height:34px;flex:none;border-radius:7px;object-fit:cover;background:rgba(255,255,255,.08)}
.dj-fila .btn-led{flex:none}
#dj .dj-llapis{width:26px;min-width:26px;padding:0;opacity:.45}#dj .dj-llapis svg{width:13px;height:13px}#dj .dj-fila:hover .dj-llapis,#dj .dj-llapis:focus-visible{opacity:1}
.dj-titol{width:100%;height:32px;border-radius:9px;padding:0 10px;font-size:16px;font-weight:600;color:#fff;background:rgba(0,0,0,.4);border:1px solid #ffd600;outline:none}
.dj-fila .btn-led:disabled{opacity:.25}
.dj-avis{grid-column:1/-1;padding:18px 12px;text-align:center;font-size:13px;color:rgba(255,255,255,.6)}

.dj-fila.ara{background:rgba(255,214,0,.2);box-shadow:inset 0 0 0 2px #ffd600}
#dj .dj-mesa{display:none}#dj.amb-mesa .dj-mesa{display:inline-flex}
.dj-fitxa{position:absolute;z-index:30;top:44px;left:50%;transform:translateX(-50%);width:min(440px,calc(100% - 16px));max-height:calc(100% - 52px);overflow-y:auto;display:grid;gap:9px;padding:14px;border-radius:14px;background:rgba(14,14,24,.98);border:1px solid rgba(var(--a),.45);box-shadow:0 14px 44px rgba(0,0,0,.7);font-size:13px;line-height:1.35}
.dj-fitxa[hidden]{display:none}
.dj-fitxa header{display:flex;align-items:center;gap:8px}.dj-fitxa header b{flex:1;font-size:15px}
.dj-fitxa code{display:block;min-height:26px;padding:4px 9px;border-radius:8px;background:rgba(0,0,0,.45);font-size:12px;color:#ffd600}
.dj-fitxa .botons{display:flex;gap:8px;flex-wrap:wrap}

/* La llista, a sobre de tot, quan no hi cap a sota */
#dj{grid-template:"barra barra barra" 32px "ones ones ones" minmax(48px,18%) "a m b" minmax(0,1fr) / minmax(0,1fr) minmax(170px,24%) minmax(0,1fr)}
.dj-llista{position:absolute;inset:6px 8px;z-index:20;display:none;background:rgba(14,14,24,.97)}
#dj.tria .dj-llista{display:flex}
@media (min-height:700px) and (min-width:700px){
  #dj{gap:8px;padding:8px 12px;grid-template:"barra barra barra" 38px "ones ones ones" minmax(90px,14%) "a m b" minmax(0,1fr) "l l l" minmax(128px,21%) / minmax(0,1fr) minmax(230px,25%) minmax(0,1fr)}
  .dj-llista{position:static;display:flex;background:rgba(255,255,255,.045)}
  .dj-obre,.dj-tanca{display:none!important}
  #dj .dj-gran{display:inline-flex}
  #dj.gran .dj-llista{position:absolute;grid-area:1/1/-1/-1;inset:46px 12px 8px;z-index:20;background:rgba(14,14,24,.97)}
  #dj.tria .dj-llista{border-color:rgb(var(--tria,var(--a)));animation:djtria 1.1s ease-in-out 3}
  .dj-mig{display:block}
  .dj-nom b{font-size:16px}.dj-nom small{font-size:12px}.dj-bpm b{font-size:24px}
  .dj-tot{height:32px}.dj-pads{grid-auto-rows:38px;gap:6px}
  .dj-tr{width:86px;gap:8px}#dj .dj-tr .btn-led,#dj .dj-pads .btn-led{font-size:13px}
  .dj-cos,.dj-b .dj-cos{gap:12px}.dj-plat{padding:10px;gap:8px}
  .dj-roda span{font-size:10px}.dj-fader.horitz{height:42px}
}
/* Dret: els dos plats de costat i la taula a sota */
@media (orientation:portrait){
  #dj{grid-template:"barra barra" 32px "ones ones" minmax(56px,11%) "a b" minmax(0,1.6fr) "m m" minmax(0,1fr) / minmax(0,1fr) minmax(0,1fr)}
  .dj-cos,.dj-b .dj-cos{grid-template-columns:minmax(0,1fr) 24px;grid-template-rows:minmax(0,1fr) auto}
  .dj-b .dj-cos{grid-template-columns:24px minmax(0,1fr)}
  .dj-tr,.dj-b .dj-tr{order:4;grid-column:1/-1;width:auto;grid-template-columns:1fr 1fr;grid-auto-rows:36px}
  .dj-pads{grid-template-columns:repeat(4,minmax(0,1fr))}
  .dj-rodes{grid-template-columns:repeat(6,minmax(0,1fr))}
  .dj-roda{grid-column:span 2}.dj-roda:nth-child(4){grid-column:2/span 2}
}
@media (orientation:portrait) and (min-height:900px) and (min-width:700px){
  #dj{grid-template:"barra barra" 38px "ones ones" minmax(80px,11%) "a b" minmax(0,1.7fr) "m m" minmax(0,.8fr) "l l" minmax(0,.9fr) / minmax(0,1fr) minmax(0,1fr)}
  .dj-tr,.dj-b .dj-tr{grid-template-columns:repeat(4,1fr);grid-auto-rows:44px}
  .dj-pads{grid-template-columns:repeat(8,minmax(0,1fr))}
  .dj-rodes{grid-template-columns:repeat(5,minmax(0,1fr))}
  .dj-roda,.dj-roda:nth-child(4){grid-column:auto}
}
/* De costat, al telèfon i a la tauleta, sense capçalera: cada píxel d'alçada compta */
@media (orientation:landscape) and (max-height:560px),(orientation:landscape) and (pointer:coarse){
  .dj-barra .dj-surt,.dj-barra .dj-skin{display:inline-flex}
  .dj-barra::after{content:'';margin-left:auto;width:30px}
}
@media (max-width:500px){.dj-bpm b{font-size:15px}.dj-bpm{min-width:42px}.dj-nom b{font-size:12px}.dj-plat{padding:5px}}
@media (prefers-reduced-motion:reduce){.dj-disc.carrega::before{animation-duration:2.4s}}
`;

    /**
     * Els bytes d'una cançó. Si no hi ha qui la doni (el motor del Mac és tancat), `desperta`
     * mira de tornar-lo a engegar, i es demana un altre cop.
     */
    async function llegeixCanco(demana, desperta) {
        let r;
        try { r = await demana(); } catch (e) {
            if (!desperta) throw e;
            if (!(await desperta())) throw Object.assign(new Error('motor'), { codi: 'djMotorNo' });
            r = await demana();
        }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.arrayBuffer();
    }

    // A Android el compositor pot continuar girant mentre es dibuixen les ones.
    // El so mana: un salt, un bucle o la mà al plat han de tenir resposta immediata.
    function giraDisc(node, segons, estat, android) {
        if (!node) return;
        let a = node._gir;
        const v = estat.v;
        if (android && node.animate && estat.toca && !estat.ma && !estat.grata && !estat.bucle && v > .5 && v < 2) {
            if (!a || a.playState === 'idle') {
                a = node._gir = node.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
                    { duration: VOLTA * 1000, iterations: Infinity, easing: 'linear' });
                a.currentTime = segons * 1000;
            }
            if (Math.abs(a.playbackRate - v) > .003) a.playbackRate = v;
            if (Math.abs(a.currentTime - segons * 1000) > 40) a.currentTime = segons * 1000;
            return;
        }
        if (a) { a.cancel(); node._gir = null; }
        node.style.transform = `rotate(${(segons / VOLTA * 360 % 360).toFixed(2)}deg)`;
    }

    /**
     * El que fa moure la mesa, fotograma a fotograma. Torna `desperta`: es pot cridar tantes vegades com
     * es vulgui. S'atura quan no es veu, i res més no l'atura: el fotograma següent es demana abans de
     * pintar, i si n'hi ha un que no arriba (en entrar i sortir de la pantalla completa en pot passar), se'n demana un altre.
     */
    function creaBucle(pinta, esVeu, { demana = f => root.requestAnimationFrame(f), cancela = i => root.cancelAnimationFrame(i), ara = () => performance.now() } = {}) {
        const PERDUT = 1000;
        let fotograma = 0, quan = 0;
        function desperta() {
            if (fotograma && ara() - quan < PERDUT) return;
            if (fotograma) cancela(fotograma);
            quan = ara(); fotograma = demana(volta);
        }
        function volta() {
            fotograma = 0;
            if (!esVeu()) return;
            desperta();
            pinta();
        }
        return desperta;
    }

    /**
     * `ctx()`: l'AudioContext. `grups()`: [{ id, nom, items: [{ id, titol, sub }] }].
     * `url(id)`, `portada(id)`: d'on surten la cançó i la imatge. `onSona(bool)`: comença o para. `onTema(canco)`: la que mana ara, quan canvia.
     */
    function createUI({ ctx, grups: biblioteca, llistes = null, nom = c => c.titol, posaTitol = null, desperta = null, tancat = () => false, carpeta = null, recarrega = async () => {}, url, portada = async () => '', imatge = () => '', mira = () => {}, surt = () => {}, onTema = () => {}, onSona = () => {}, lang = () => 'ca', toast = () => {}, memoria, taula = null, dorm = () => {}, mostra = () => {}, onTriades = () => {}, sensePantalla = false }) {
        const t = () => TEXTOS[lang()] || TEXTOS.en;
        const mem = memoria || creaMemoria(root.localStorage);
        const posades = new Set();
        let el = null, motor = null, darrera = '', cerca = '', vista = [], brut = true, sonava = false, llistaBruta = true, bloqueig = null, desti = -1, temaDit = null;
        const estatPlats = [{}, {}];                      // el que ja hi ha pintat
        let skin = Skins.ORIGINAL, llums = [], agulles = [0, 0, 0], passada = 0, aparellVist = '', cable = null, numark = null, aprenent = null, nomMidi = '', rellotgeMidi = null, novaDita = 0;
        try { if (Skins.taulaDe(root.localStorage.getItem('radioDJtaula'))) skin = root.localStorage.getItem('radioDJtaula'); } catch {}
        const hw = () => skin !== Skins.ORIGINAL;
        const mans = Skins.creaMans({
            fes: (ordre, v) => fesMans(ordre, v),
            motor: () => motor, canvi: () => { brut = true; },
            sense: () => toast(t().senseFeina), energia: () => canviaDosi(), lletra: () => canviaLletra(), ambLletra: () => (ambLletra ? 1 : 0), senseFx: () => senseBotoFx,
            llista(que, v) {
                const oberta = el.querySelector('.dj-llista').offsetWidth > 0;
                if (que === 'carrega') { if (oberta && vista[marcada]) entra(marcada, v); else obreLlista(true, v); }
                else if (que === 'tria') { if (oberta && vista[marcada]) entra(marcada, v ?? lliure()); else obreLlista(true, v ?? -1); }
                else mouLlista(que, v);
            },
        });
        const pintaOnesHW = Aspecte.creaOnes(), pintaEspectre = Aspecte.creaEspectre();

        // ------------------------------------------------ el que hi ha, i el que s'ha triat
        const guardat = clau => { try { const x = JSON.parse(root.localStorage.getItem(clau)); return new Set(Array.isArray(x) ? x : []); } catch { return new Set(); } };
        const desaConjunt = (clau, x) => { try { root.localStorage.setItem(clau, JSON.stringify([...x])); } catch {} };
        const cab = Cabina.creaEstat(root.localStorage);
        const triades = guardat('radioDJtria'), obertes = guardat('radioDJobertes'), oides = creaMemoria(root.localStorage, 'radioDJoida', 4000), mapes = Assaig.creaMapes(root.indexedDB);
        const bytes = (c, ambApp) => (carpeta && carpeta.te(c.id) ? carpeta.llegeix(c.id) : llegeixCanco(() => fetch(url(c.id)), ambApp && desperta && (() => { toast(t().djMotor, 6000); return desperta(); })));
        let catalegFet = null, veuOrdre = false, plaFet = null, posadaSola = '', obligada = '', rellotgeOida = null, rellotgePinta = null;
        /** De les lentes, amb el tempo ja n'hi ha prou; de les ràpides cal saber també si porten bombo seguit. */
        const sap = o => Boolean(o) && (o.p !== undefined || !((o.b < 100 ? o.b * 2 : o.b) >= 118));
        const sapTot = (o, id) => sap(o) && (!Pastis.hiVa(o) || mapes.te(id));      // de les que s'han d'assajar, també el mapa
        const orella = Sessio.creaOida({
            llegeix: c => bytes(c, false), memoria: oides, sap: sapTot,
            repassa: id => mapes.vell(id), ocupat: () => Boolean(motor && motor.mesclant()),
            etiqueta: Generes.etiqueta,
            onSentida: (id, { a, veu, durada, etiqueta }) => { const { lletra: v, paraules, llengua, segures } = mapes.llegeix(id) || {}; mapes.desa(id, { ...Assaig.resumeix(a, veu, durada, etiqueta), ...(v && { lletra: v, paraules, llengua, segures }) }); },
            alhora: (root.navigator && navigator.hardwareConcurrency >= 8 && !/Android|iPhone|iPad/i.test(navigator.userAgent)) ? 2 : 1,
            onCanvi: () => { revisio++; brut = true; if (!rellotgePinta) rellotgePinta = setTimeout(() => { rellotgePinta = null; llistaBruta = true; assaja(); if (!orella.falten()) escoltaLletra(); if (!triades.size && !orella.falten() && motor && motor.taula.auto && motor.sona()) escolta(); }, orella.falten() ? (motor && motor.sona() ? 3000 : 900) : 0); },
        });

        // La lletra escrita, que és la que es veu; el que se'n sent només diu on va
        const escrites = Lletres.creaLletres();
        // Què canten: quan ja se'n sap el ritme, d'una en una, i mai mentre es mescla
        const lletres = Lletra.creaLletra({
            llegeix: c => bytes(c, false), mapes, on: Lletra.onEs(root),
            obrer: () => new root.Worker('dj-lletra-obrer.js'),
            ocupat: () => Boolean((motor && motor.mesclant()) || orella.falten()),
            escrita: async (c, d) => { const r = await escrites.porta(nom(c), d.durada, d.paraules); return r === null ? null : (paraules, s) => Boolean(r) && r.com === 'sentida' && Lletres.hiEs(r.frases, paraules, s); },
            onBaixa: n => baixada.pinta(n),
            onCanvi: () => { plaFet = null; clearTimeout(rellotgeLletra); rellotgeLletra = setTimeout(assaja, 3000); },
        });
        let rellotgeLletra = null;
        const baixada = Karaoke.creaBaixada(document, () => el && el.querySelector('#dj'), () => textosVeu().boto);
        // Amb reconeixement de veu o sense: és qui la fa servir qui ho tria. Mentre no digui que sí, no es baixa res
        let veuTriada = null;
        if (sensePantalla) veuTriada = false;             // al cotxe, el mòbil ja té prou feina
        else try { veuTriada = { 1: true, 0: false }[root.localStorage.getItem('radioDJveu')] ?? null; } catch {}
        const potSentir = Boolean(Lletra.onEs(root)), textosVeu = () => Karaoke.TRIA[lang()] || Karaoke.TRIA.en;
        function triaVeu(si) {
            veuTriada = si;
            try { root.localStorage.setItem('radioDJveu', si ? '1' : '0'); } catch {}
            if (si) { escoltaLletra(); return; }
            lletres.atura();
            // El que s'havia baixat, fora: que l'aparell recuperi el lloc
            if (root.caches) root.caches.delete('transformers-cache').catch(() => {});
        }
        const preguntaVeu = () => Karaoke.pregunta(document, textosVeu(), veuTriada, triaVeu);
        /** De les que s'han marcat, totes; si AUTO tria de tota la Biblioteca, les que venen ara. Amb les dades del mòbil, no: qui escolta s'ha de baixar un cop. */
        function escoltaLletra() {
            if (!veuTriada) return;
            const xarxa = root.navigator && navigator.connection;
            if (xarxa && (xarxa.saveData || xarxa.type === 'cellular')) return;
            lletres.prepara();
            const posades = ambLletra && motor ? [0, 1].map(d => motor.plats[d].canco).filter(Boolean) : [], unica = xs => [...new Map(xs.map(c => [c.id, c])).values()];
            lletres.demana(unica([...posades, ...(triades.size ? perTriar().filter(c => triades.has(c.id)) : motor && motor.taula.auto ? ordreSessio(true).slice(0, 20) : [])]));
        }

        // La lletra a sobre de tot: s'encén i s'apaga amb la cara que canta, i se'n recorda
        let ambLletra = false, escoltades = '';
        try { ambLletra = root.localStorage.getItem('radioDJlletra') === '1'; } catch {}
        const pantalla = Karaoke.creaPantalla(document, ['86,196,255', '255,122,92'], () => { const b = grossos.find(x => x.isConnected && x.dataset.hw === 'auto'); return b ? b.getBoundingClientRect() : null; }), portades = new Set();
        /** Les frases de la cançó d'un plat: [] si no n'hi ha, o mentre no se sap (null). */
        function versosDe(p) {
            const id = p.canco.id;
            if (!portades.has(id)) { portades.add(id); mapes.porta([id]).catch(() => {}); }
            const r = escrites.versos(nom(p.canco), p.durada, (mapes.llegeix(id) || {}).paraules);
            return r === null ? null : r ? r.frases : [];
        }
        function pintaLletra() {
            if (!ambLletra || !motor) { pantalla.pinta(null); return; }
            const dj = el.querySelector('#dj');
            if (pantalla.el.parentNode !== dj) dj.append(pantalla.el);
            // Una d'acabada de posar que ja es coneixia no avisa ningú: que també s'escolti
            const ara = motor.plats.map(p => (p.canco && p.ondes ? p.canco.id : '')).join('|');
            if (ara !== escoltades) { escoltades = ara; if (!orella.falten()) escoltaLletra(); }
            const g = Motor.guanyCreuat(motor.taula.creuat), plats = [0, 1].map(d => {
                const p = motor.plats[d], e = motor.estat(d), s = p.canco && p.ondes ? motor.pos(d) : 0, fs = (p.canco && p.ondes && versosDe(p)) || [];
                return { sona: e.toca ? g[d] * p.vol : 0, i: Karaoke.araDiu(fs, s), fs, s, id: (p.canco || {}).id };
            });
            const d = Karaoke.quinPlat(plats), x = plats[d];
            pantalla.pinta(x ? { clau: x.id + '|' + x.i, d, frase: x.fs[x.i], s: x.s } : null);
        }
        function canviaLletra() {
            ambLletra = !ambLletra; brut = true;
            try { root.localStorage.setItem('radioDJlletra', ambLletra ? '1' : ''); } catch {}
            pintaLletra();
            if (!ambLletra) return true;
            escoltaLletra();
            // Si la que sona no en té, que no sembli espatllat
            const sonen = motor ? [0, 1].filter(d => motor.estat(d).toca).map(d => motor.plats[d]) : [];
            if (sonen.length) Promise.all(sonen.map(p => escrites.porta(nom(p.canco), p.durada))).then(() => { if (ambLletra && !sonen.some(p => p.canco && (versosDe(p) || []).length)) toast(t().senseLletra); }, () => {});
            return true;
        }

        /**
         * Les seccions de la llista: preferides, cada llista, les soltes i cada carpeta amb les de dins.
         * Cada secció: { id, nom, items (totes, també les de dins), seves (les que hi surten), dins }.
         */
        function cataleg() {
            if (catalegFet) return catalegFet;
            const g = biblioteca(), tot = g.find(x => x.id === 'totes') || { items: [] }, pref = g.find(x => x.id === 'preferides'), meves = g.filter(x => x !== tot && x !== pref);
            const enLlista = new Set(meves.flatMap(x => x.items.map(c => c.id))), soltes = tot.items.filter(c => !enLlista.has(c.id));
            const secs = [], sec = (id, nom, ico, items, mes = {}) => secs.push({ id, nom, ico, items, seves: items, dins: [], ...mes });
            if (pref) sec('preferides', t().preferides, '♥', pref.items);
            for (const x of meves) sec(x.id, x.nom, '♫', x.items, { portada: x.portada, cau: x.id });
            if (soltes.length || meves.length) sec('soltes', meves.length ? t().soltes : t().totes, '♪', soltes, { cau: '' });
            const deCarpeta = [];
            for (const c of carpeta ? carpeta.grups() : []) {
                const items = c.items.map(x => { const u = imatge(x.id); return { ...x, titol: nom(x), portada: u }; });
                secs.push({ ...Sessio.arbre(items, c.nom || t().carpetaNom, c.arrel), k: c.k, tancada: c.tancada });
                deCarpeta.push(...items);
            }
            const perId = new Map();
            for (const x of [...tot.items, ...deCarpeta]) perId.set(x.id, x);
            return (catalegFet = { secs, perId, tot: tot.items, carpeta: deCarpeta });
        }
        const canviaCataleg = () => { catalegFet = null; llistaBruta = true; };

        // ------------------------------------------------ l'estil: surt de les cançons
        let estilFet = null, revisio = 0, llavor = Math.floor(Math.random() * 1e6);
        /**
         * Si el que s'ha triat és sobretot de pista i ràpid, es punxa com a dj-pastis.js: { xs, van, clau }. L'ordre el diu
         * dj-assaig.js: actes que pugen, assajats abans; les lentes i les versions repetides, al final. Si no, null.
         */
        function rapides() {
            const triar = perTriar(), clau = [llavor, revisio, triar.length].join();
            if (estilFet && estilFet.c === catalegFet && estilFet.clau === clau) return estilFet.r;
            const xs = [];
            for (const x of triar) { const o = oides.llegeix(x.id); if (sap(o)) xs.push({ ...o, id: x.id, titol: x.titol, sub: x.sub }); }
            let r = null;
            if (Pastis.esSeva(xs)) r = { xs, van: new Set(xs.filter(Pastis.hiVa).map(x => x.id)), clau: llavor + '·' + triar.map(x => x.id).sort().join() };
            estilFet = { c: catalegFet, clau, r };
            return r;
        }
        // Les que han sonat fa poc, encara que fos ahir: que la pròxima sessió no torni a començar igual
        const fa = (() => { try { const x = JSON.parse(root.localStorage.getItem('radioDJfa')); return Array.isArray(x) ? x : []; } catch { return []; } })();
        // I quina ha vingut després de quina: cap sessió no s'ha de repetir
        const fets = guardat('radioDJfets');
        function apuntaSentida(id, de = '') {
            if (de) { fets.add(de + '→' + id); for (const x of fets) { if (fets.size <= 1500) break; fets.delete(x); } desaConjunt('radioDJfets', fets); }
            fa.unshift(id); fa.length = Math.min(fa.length, 60); try { root.localStorage.setItem('radioDJfa', JSON.stringify(fa)); } catch {}
        }
        const guio = Assaig.creaGuio({
            mapa: id => mapes.llegeix(id), r: id => oides.llegeix(id), desat: id => mem.llegeix(id), sentida: id => (fa.slice(0, 24).includes(id) ? 1 : 0), feta: (de, a) => (fets.has(de + '→' + a) ? 1 : 0), fetes: () => fets,
            obrer: () => { try { return new root.Worker('dj-obrer.js'); } catch { return null; } },
            onCanvi: () => { plaFet = null; llistaBruta = brut = true; },
        });
        const totesLlestes = () => { const r = rapides(); return r && { r, o: { clau: r.clau, dosi: cab.dosi, llavor, sonades: [...posades].map(id => (cataleg().perId.get(id) || {}).titol).filter(Boolean) } }; };
        /** Assaja el que ve, en segon pla: quan AUTO ho necessiti ja estarà a punt. */
        function assaja() {
            const q = totesLlestes();
            if (!q) return;
            mapes.porta([...q.r.van]).then(() => {
                const x = totesLlestes(), { de, lliures } = onSom();
                if (x) guio.assaja(x.r.xs.filter(c => lliures.has(c.id)), de, x.o);
            }).catch(() => {});
        }
        /** Ja han sonat totes: una altra volta, i un altre ordre. */
        function altraVolta() { posades.clear(); llavor++; plaFet = null; llistaBruta = true; }
        /** La que AUTO havia deixat a punt i encara no sona, si no és de `pot`, que deixi el lloc. */
        function treuPosadaSola(pot) {
            if (!motor || motor.mesclant()) return;
            [0, 1].forEach(d => { const c = motor.plats[d].canco; if (c && c.id === posadaSola && !motor.estat(d).toca && !motor.plats[d].gastat && !motor.plats[d].carregant && !pot.has(c.id)) { posades.delete(c.id); motor.fes(LLETRA[d] + '.treu'); } });
        }
        /** Com ha de punxar el motor de `de` a `a`. Cap no espera a acabar-se; una de lenta, però, no s'estira. */
        function estil(de, a) {
            const r = rapides();
            const seu = { dosi: cab.dosi, estada: ESTADA[cab.dosi] };
            if (!r || !de || !r.van.has(de.id) || (a && !r.van.has(a.id))) return seu;
            return { ...seu, firma: true, tempo: guio.tempo(de.id), millor: true, atzar: a && guio.daus(de.id, a.id) };
        }

        /** D'on tria AUTO: el que s'ha marcat; si no s'ha marcat res, tota la Biblioteca (o les carpetes). */
        function perTriar() {
            const c = cataleg();
            const r = triades.size ? [...c.perId.values()].filter(x => triades.has(x.id)) : [];
            return r.length ? r : c.tot.length ? c.tot : c.carpeta;
        }
        /** Quantes triades queden per escoltar. No és la cua: just després de marcar, la cua encara no ho sap. */
        const perEscoltar = () => { const c = cataleg(); let n = 0; for (const id of triades) if (c.perId.has(id) && !oides.llegeix(id) && !orella.falla(id)) n++; return n; };
        const quantes = () => { const c = cataleg(); let n = 0; for (const id of triades) if (c.perId.has(id)) n++; return n; };

        /** { de, xs, lliures }: se segueix de l'últim disc posat (el que sona, o el que ja espera per entrar; mai del que s'ha acabat), i amb el que queda. */
        function onSom() {
            const m = motor, alsPlats = m ? m.plats.map(p => p.canco && p.canco.id).filter(Boolean) : [];
            const ambCanco = m ? m.plats.filter(p => p.canco) : [], sona = m ? m.plats.find((p, d) => m.estat(d).toca) : null, plat = ambCanco.find(p => p.canco.id === darrera) || sona || null;
            const xs = perTriar().filter(c => !alsPlats.includes(c.id) && !posades.has(c.id));
            return { plat, xs, lliures: new Set(xs.map(c => c.id)), de: plat ? { b: plat.bpm || 0, ...oides.llegeix(plat.canco.id), id: plat.canco.id, titol: plat.canco.titol } : null };
        }
        /** El que queda per posar, en ordre: primer les escoltades, com ho faria un DJ; després la resta. `mira`: només per ensenyar-ho. */
        function ordreSessio(mira = false) {
            const { plat: de, xs, lliures, de: sona } = onSom();
            const clau = [cab.dosi, de && de.canco && de.canco.id, xs.length, xs.reduce((n, c) => n + (oides.llegeix(c.id) ? 1 : 0), 0), xs.map(c => c.id).join('|')].join();
            const rap = totesLlestes();
            if (rap) {
                const lloc = new Map(guio.ordre(rap.r.xs.filter(c => lliures.has(c.id)), sona, { ...rap.o, mira }).map((id, i) => [id, i])), pes = c => (lloc.has(c.id) ? lloc.get(c.id) : 1e6 + (orella.falla(c.id) ? 1 : 0));
                return [...xs].sort((a, b) => pes(a) - pes(b));
            }
            if (plaFet && plaFet.clau === clau) return plaFet.ordre;
            const des = de && de.canco ? { t: 0, m: 1, a: 0, k: 0, e: .6, b: de.bpm, c: de.confianca, ...oides.llegeix(de.canco.id), titol: de.canco.titol } : null;
            // Sense res marcat, AUTO posa el que es balla; el que encara no ha sentit, a sorts; i la resta, si no queda res més
            const cru = triades.size ? Sessio.sessio(xs, id => oides.llegeix(id), des, id => orella.falla(id), cab.dosi === 2) : aCegues(xs, id => oides.llegeix(id), llavor, cab.dosi), per = new Map(cru.map(c => [c.id, c]));
            const ordre = cab.dosi && triades.size ? guio.acosta(cru.map(c => c.id), de && de.canco ? de.canco.id : null).map(id => per.get(id)) : cru;
            plaFet = { clau, ordre };
            return ordre;
        }

        /** La que ve, per a l'automix. Si encara s'escolten cançons i no hi ha pressa, val la pena esperar-se. */
        function seguent(bpm, queda = 0) {
            const alsPlats = motor.plats.map(p => p.canco && p.canco.id).filter(Boolean), llista = perTriar(), lliures = llista.filter(c => !alsPlats.includes(c.id));
            const demanada = obligada && lliures.find(c => c.id === obligada);
            obligada = '';
            if (!lliures.length) return null;
            if (demanada) { apuntaSentida(demanada.id, darrera); darrera = posadaSola = demanada.id; posades.add(demanada.id); llistaBruta = true; setTimeout(assaja, 1500); return demanada; }
            if (queda > 90 && (triades.size ? perEscoltar() : orella.falten())) return null;
            if (lliures.every(c => posades.has(c.id))) altraVolta();
            const ordre = ordreSessio(), c = ordre.length && (!triades.size || oides.llegeix(ordre[0].id)) ? ordre[0] : triaSeguent(llista, darrera, alsPlats, posades, bpm, id => (mem.llegeix(id) || {}).vist);
            if (c) { apuntaSentida(c.id, darrera); darrera = posadaSola = c.id; posades.add(c.id); llistaBruta = true; setTimeout(assaja, 1500); if (!triades.size && !orella.falten()) escolta(); }
            return c;
        }

        /** Escolta les triades que falten: de seguida, però no a cada clic. Sense res marcat, unes quantes de la Biblioteca, a sorts; mentre punxa AUTO, totes. */
        function escolta(espera = 700) {
            clearTimeout(rellotgeOida);
            rellotgeOida = setTimeout(() => {
                const c = cataleg();
                if (!c.perId.size) return;                       // la Biblioteca encara no ha arribat
                mapes.obre().then(() => {
                    orella.demana(triades.size ? perTriar().filter(x => triades.has(x.id)) : aCegues(perTriar().filter(x => !sapTot(oides.llegeix(x.id), x.id) && !orella.falla(x.id)), id => oides.llegeix(id), llavor).slice(0, GRAPAT));
                    assaja(); llistaBruta = true;
                    if (!orella.falten()) escoltaLletra();
                });
            }, espera);
        }

        /** Marca o desmarca unes cançons: si ja hi eren totes, fora; si no, a dins. */
        function marca(items, si = !items.every(c => triades.has(c.id))) {
            for (const c of items) if (si) triades.add(c.id); else triades.delete(c.id);
            estilFet = null;
            desaConjunt('radioDJtria', triades);
            onTriades();
            // La que AUTO havia deixat a punt, si ja no hi és, que deixi lloc a una de les triades
            treuPosadaSola(new Set(perTriar().map(c => c.id)));
            orella.perdona();
            escolta();
            pintaLlista();
        }

        /** Les soltes són a la vista mentre no es pleguen; les llistes, plegades mentre no s'obren. */
        const clauOberta = (id, sola) => (id === 'soltes' || sola ? '-' + id : id);
        const esOberta = (id, sola) => obertes.has(clauOberta(id, sola)) !== (id === 'soltes' || Boolean(sola));
        function plega(id) {
            const clau = clauOberta(id, cataleg().secs.length === 1);
            if (!obertes.delete(clau)) obertes.add(clau);
            desaConjunt('radioDJobertes', obertes);
            pintaLlista();
        }

        /** El quadre per posar nom a una llista nova. */
        function obreNova(si) {
            const f = el.querySelector('.dj-nova'), camp = f.querySelector('input');
            f.hidden = !si; camp.value = '';
            posaClasse(el.querySelector('.dj-mes'), 'encen', si);
            if (si) camp.focus();
        }
        function creaNova() {
            const camp = el.querySelector('.dj-nova input'), nom = camp.value.trim();
            if (!nom) { camp.focus(); return; }
            obertes.add(llistes.crea(nom)); desaConjunt('radioDJobertes', obertes);   // oberta: es veu on s'han de deixar
            cerca = ''; camp.value = '';
            veuOrdre = false;
            obreNova(false); pintaLlista();
            el.querySelector('.dj-files').scrollTop = 0;
        }

        /** Posa una carpeta a la Biblioteca, o torna a obrir una de les que es recordaven (`k`), i n'ensenya les cançons. */
        async function obreCarpeta(k) {
            const r = await (k === 'tria' ? carpeta.tria() : carpeta.obre(k.slice(5))).catch(() => ({ estat: 'error' }));
            const avis = { buida: 'carpetaBuida', error: 'carpetaError', vella: 'carpetaVella' }[r.estat];
            if (avis) toast(t()[avis]);
            if (r.estat !== 'be') return;
            if (r.nova) await carpeta.posa(r.k);
            const id = 'dir' + r.k + ':';
            cerca = ''; camp.value = '';
            obertes.add(id); desaConjunt('radioDJobertes', obertes);
            veuOrdre = false;
            canviaCataleg();
            pintaLlista();
            escolta();
            const cap = el.querySelector(`[data-dj-plega="${id}"]`);
            if (cap) cap.scrollIntoView({ block: 'nearest' });
        }

        // ------------------------------------------------ canviar el títol d'una cançó, sense tocar-ne el fitxer
        let titolObert = null;                              // { id, i: la fila }
        function obreTitol(i) {
            const c = vista[i];
            if (!c || c.cap) return;
            titolObert = { id: c.id, i, nom: c.titol };
            pintaLlista(true);
            const camp = el.querySelector('.dj-titol');
            if (camp) { camp.focus(); camp.select(); } else titolObert = null;      // la llista ha canviat enmig del toc
        }
        function acabaTitol(val) {
            const x = titolObert, camp = x && el && el.querySelector('.dj-titol');
            if (!x) return;
            titolObert = null;
            if (val && camp) posaTitol(x.id, camp.value);
            canviaCataleg();
            pintaLlista();
        }

        let despertant = false;
        async function obreMotor() {
            if (despertant) return;
            despertant = true; pintaLlista();
            const be = await desperta().catch(() => false);
            if (be) { await recarrega().catch(() => {}); orella.perdona(); escolta(); } else toast(t().djMotorNo);
            despertant = false; canviaCataleg(); pintaLlista();
        }

        function faMotor() {
            if (motor) return motor;
            motor = Motor.creaMotor({
                ctx: ctx(), memoria: mem,
                llegeix: c => bytes(c, true), auto: true, seguent, estil,
                lletra: id => { const d = mapes.llegeix(id); return d && d.paraules ? { paraules: d.paraules, llengua: d.llengua, segures: d.segures, titol: (cataleg().perId.get(id) || {}).titol } : null; },
                xoc: (de, a, vel) => { const x = de && oides.llegeix(de.id), y = a && oides.llegeix(a.id); return x && y ? Sessio.xocDeTons(x, y, vel) : 0; },
                grinyolen: (de, a, vel) => { const x = de && oides.llegeix(de.id), y = a && oides.llegeix(a.id); return Boolean(x && y && Sessio.grinyolen(x, y, vel)); },
                onCanvi: () => { brut = true; sona(); engegaBucle(); },
            });
            return motor;
        }

        /** Quina cançó mana ara, per dir-ho fora d'aquí (la notificació del mòbil). En pausa, la que manava. */
        function tema() {
            const c = motor && motor.sona() ? motor.plats[motor.mana()].canco : null;
            if (c && c !== temaDit) { temaDit = c; onTema(c); }
        }

        function sona() {
            tema();
            if (!motor || motor.sona() === sonava) return;
            sonava = motor.sona();
            if (!sonava) temaDit = null;
            onSona(sonava);
            revisaSo();
            // Mentre es punxa la pantalla no s'apaga, si el navegador en sap
            if (taula) return;
            if (sonava && root.navigator && navigator.wakeLock) navigator.wakeLock.request('screen').then(b => { if (sonava) bloqueig = b; else b.release(); }).catch(() => {});
            else if (bloqueig) { bloqueig.release().catch(() => {}); bloqueig = null; }
        }

        async function posa(d, canco) {
            const m = faMotor();
            if (m.estat(d).toca) { toast(t().sona); return; }
            apuntaSentida(canco.id, darrera); darrera = canco.id; posadaSola = ''; posades.add(canco.id);
            llistaBruta = true; setTimeout(assaja, 1500);
            // La llista s'hi queda, per posar-ne una altra; amb AUTO punxant, la taula neta
            if (autoPunxa()) obreLlista(false);
            // Amb una de sonant, queda calculada i a punt pel PLAY. Amb una taula de debò, el tempo el posa el seu fader
            if (await m.carrega(d, canco) && !connectada() && !nomMidi) m.fes(LLETRA[d] + '.aPunt');
        }

        // ------------------------------------------------------------- mesa
        let mesa = null, marcada = -1, feina = Promise.resolve(), quatre = false, nomes2 = false;
        const inversa = si => { try { if (si === undefined) return root.localStorage.getItem('radioDJinvers') === '1'; root.localStorage.setItem('radioDJinvers', si ? '1' : '0'); } catch {} return Boolean(si); };
        /** El TEMPO de les taules de debò va així: amunt, més lent. A la pantalla de sempre, amunt és més ràpid. */
        const sentit = () => ((hw() || connectada()) && !inversa() ? -1 : 1);
        const connectada = () => Boolean(mesa && mesa.info.estat === 'connectada');

        /**
         * Els cascos de la mesa volen quatre canals, i mentre són oberts la ràdio no hi podria
         * sonar: només es tenen mentre es punxa. Un canvi darrere l'altre, mai dos alhora.
         */
        function revisaSo() {
            if (!taula) return;
            feina = feina.then(async () => {
                const actiu = sonava || Boolean(el && visible()), vull = actiu && (connectada() ? mesa.info.canals >= 4 : Boolean(nomMidi) && !nomes2);
                taula.desperta({ on: sonava || ((connectada() || Boolean(nomMidi)) && actiu) }).catch(() => {});
                if (vull && !quatre) {
                    const m = faMotor();
                    await m.quatreCanals(mesa.bloc);
                    quatre = await mesa.so(m.hz);
                    if (!quatre) { await m.quatreCanals(null); if (connectada()) mesa.info.canals = 2; else nomes2 = true; }
                } else if (!vull && quatre) {
                    quatre = false;
                    mesa.soFora();
                    await motor.quatreCanals(null);
                }
                if (motor && !actiu) dorm();
                pintaMesa();
            }).catch(e => { if (mesa) mesa.info.detall = String(e && e.message || e); });
        }

        /** El que hi ha a la llista: una cançó va al plat; el nom d'una secció, la plega o la desplega. */
        const entra = (i, d) => { const x = vista[i]; if (x.cap) plega(x.cap); else posa(d, x).catch(() => {}); };

        /** El giratori de la mesa tria a la llista; en prémer-lo, la cançó va al plat. */
        function mouLlista(que, v) {
            if (!el) return;
            const oberta = el.querySelector('.dj-llista').offsetWidth > 0;
            if (que === 'obre') {
                if (el.querySelector('#dj').classList.contains('tria')) vullComandaments(); else obreLlista(true);
                return;
            }
            if (que === 'posa' && oberta && vista[marcada]) { entra(marcada, v); return; }
            if (!oberta) obreLlista(true);
            if (!vista.length) return;
            marcada = que === 'posa' ? Math.max(0, marcada) : lim(marcada + v, 0, vista.length - 1);
            el.querySelectorAll('.dj-files [data-i]').forEach((f, i) => f.classList.toggle('ara', i === marcada));
            const fila = el.querySelector('.dj-files .ara');
            if (fila) fila.scrollIntoView({ block: 'nearest' });
        }

        const FORAN = /\.(play|cueMesa)$|^auto/;           // el que ha de despertar el so des d'una altra pestanya
        function obreMesa() {
            mesa = Mesa.connecta({
                plugin: taula, llista: mouLlista,
                fes(ordre, v) {
                    const m = faMotor();
                    if (FORAN.test(ordre)) m.engega().catch(() => {});
                    if (ordre.endsWith('.cascos') && !m.taula.quatre) { toast(t().cascosNo); return false; }
                    return m.fes(ordre, v);
                },
                valor(ordre) {
                    if (!motor) return null;
                    const [q, k] = ordre.split('.');
                    if (!k) return motor.taula[q];
                    const d = LLETRA.indexOf(q);
                    return k === 'pitch' ? (motor.estat(d).vel - 1) / Motor.MAX_PITCH : motor.plats[d][k];
                },
                sona: d => Boolean(motor && motor.estat(d).toca),
                estat: () => ({
                    plats: [0, 1].map(d => {
                        if (!motor) return { punts: [], nivell: 0 };
                        const p = motor.plats[d], e = motor.estat(d);
                        return { toca: e.toca, alCue: p.previ || (!e.toca && p.cue !== null && Math.abs(motor.pos(d) - p.cue) < .03), quadrat: motor.quadrat(d), slip: p.slip, reves: p.reves, punts: motor.punts(d), bucle: e.bucle ? e.bucle.temps : 0, cascos: p.cascos, nivell: motor.nivell(d), carregada: Boolean(p.ondes) };
                    }),
                    auto: !motor || motor.taula.auto, mescla: Boolean(motor && motor.mesclant()), quantitza: !motor || motor.taula.quantitza,
                }),
                onEstat: () => { brut = true; pintaMesa(); revisaSo(); },
                onEntra: si => { if (si) { mostra(); posaSkin('s2mk3'); tancaTaules(); toast(t().mesaOk + ': Traktor S2 MK3'); } },
            });
            mesa.inverteix(inversa());
            // Les altres taules USB: de moment només se sap quina és
            taula.addListener('aparell', e => { if (aparell(e)) mostra(); });
        }

        /** Enmig d'una mescla, el botó serveix per deixar-la. */
        function pintaAra(si) {
            const titol = si ? t().deixa : t().ara, cap = si && motor ? motor.vaCap() : -1;
            for (const x of el.querySelectorAll('.hw-cos .hw-mix')) {       // a la taula: la que deixa la mescla diu STOP
                const para = si && Number(x.dataset.d) !== cap, diu = para ? t().deixa : t().ara, b = x.querySelector('b');
                posaClasse(x, 'para', para); posaClasse(x, 'corre', si && !para);
                if (x.title !== diu) { x.title = diu; x.setAttribute('aria-label', diu); b.textContent = para ? 'STOP' : 'MIX'; }
            }
            const b = el.querySelector('.dj-ara');
            if (!b) return;
            posaClasse(b, 'viu', si);
            if (b.title !== titol) { b.title = titol; b.setAttribute('aria-label', titol); b.textContent = si ? '✕ STOP MIX' : 'AUTOMIX NOW!'; }
        }
        function pintaMesa() {
            if (!el || !mesa) return;
            const { estat, canals, control } = mesa.info, hiEs = ['connectada', 'permis', 'senseperm', 'error'].includes(estat), f = el.querySelector('.dj-fitxa');
            const dj = el.querySelector('#dj');
            if (dj.classList.contains('amb-mesa') !== hiEs) { dj.classList.toggle('amb-mesa', hiEs); encaixaTaula(); }
            posaClasse(el.querySelector('.dj-mesa'), 'viu', estat === 'connectada');
            if (!hiEs) f.hidden = true;
            if (f.hidden) return;
            const diu = estat === 'connectada' ? t()[quatre || canals >= 4 ? 'cascosSi' : 'cascosNo'] : t()[estat === 'error' ? 'mesaError' : 'mesaPermis'];
            const clau = [lang(), estat, diu, inversa()].join();
            if (f.dataset.clau !== clau) {
                f.dataset.clau = clau;
                f.innerHTML = `<header><b>Traktor Kontrol S2 MK3</b>${boto({ ico: 'creu', titol: t().surt, dades: { 'dj-mesa': '1' }, classe: 'led-m' })}</header><div>${esc(diu)}</div><code></code><div class="botons">${boto({ text: t().invers, led: 'blau', dades: { 'dj-invers': '1' }, classe: 'led-m' + (inversa() ? ' encen' : '') })}${boto({ text: t().copia, led: 'or', dades: { 'dj-copia': '1' }, classe: 'led-m' })}</div>`;
            }
            const c = f.querySelector('code');
            if (c.textContent !== control) c.textContent = control;
        }

        /** Tot el que cal per ajustar la mesa sense tenir-la al davant. Res de l'usuari. */
        const diagnostic = () => ['Traktor S2 MK3', new Date().toISOString(), root.navigator ? navigator.userAgent : '', JSON.stringify({ ...mesa.info, informes: undefined, quatre, hz: motor && motor.hz }), ...mesa.info.informes].join('\n');
        async function copia() {
            const text = diagnostic();
            try { await navigator.clipboard.writeText(text); } catch {
                const a = document.createElement('textarea');
                a.value = text; el.appendChild(a); a.select(); document.execCommand('copy'); a.remove();
            }
            toast(t().copiat);
        }

        /** Una peça d'un plat. Amb les taules, el plat i la seva pantalla són en llocs diferents. */
        const android = /Android/i.test(root.navigator?.userAgent || '');
        const peces = [new Map(), new Map()];
        function peca(d, s) {
            const anterior = peces[d].get(s);
            if (anterior && anterior.isConnected) return anterior;
            const node = el.querySelector(`[data-plat="${d}"] ${s}`);
            if (node) peces[d].set(s, node);
            return node;
        }
        const totes = (d, s) => el.querySelectorAll(`[data-plat="${d}"] ${s}`);
        /** El plat que està lliure: buit i aturat, o si més no aturat. */
        const lliure = () => { const buit = d => !motor || !motor.plats[d].canco, para = d => !motor || !motor.estat(d).toca; return [0, 1].find(d => buit(d) && para(d)) ?? [0, 1].find(para) ?? 0; };
        /** La llista, sobre la mescla, amb el cercador a dalt de tot. En tancar-la, el que s'hi havia escrit se'n va. */
        function obreLlista(si, d = -1) {
            acabaTitol(true); desti = d; perObrir = false;
            if (si) vulLlista = true;
            const x = el && el.querySelector('#dj');
            if (!x) return;
            x.style.setProperty('--tria', `var(--${LLETRA[Math.max(0, d)]})`);
            if (si) llocLlista();
            else { x.classList.remove('gran'); posaClasse(el.querySelector('.dj-gran'), 'encen', false); if (cerca) { cerca = camp.value = ''; llistaBruta = true; } }
            x.classList.toggle('tria', si);
            midaLletra();
            if (motor) motor.plats.forEach((p, i) => { p.tria = si && i === d; });
            if (si) pintaLlista();
        }

        // Sense AUTO, la llista hi és d'entrada (vulLlista), fins que algú vol els comandaments; perObrir: encara s'ha d'ensenyar
        let camp = null, porta = null, punxava = false, vulLlista = true, perObrir = true;
        const vullComandaments = () => { vulLlista = false; obreLlista(false); };
        const mescla = () => el.querySelector('.hw-tros.mescla,.dj-mescla');
        /** AUTO punxa sol: ni cercador ni llista, si no es demanen. */
        const autoPunxa = () => Boolean(motor && motor.taula.auto && motor.sona());
        function llocLlista() {
            const dj = el.querySelector('#dj'), a = dj.getBoundingClientRect(), b = mescla().getBoundingClientRect(), v = root.visualViewport;
            const q = Porta.lloc({ x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height }, a.width, a.height, v ? v.offsetTop + v.height - a.top : a.height);
            for (const [k, n] of [['--lx', q.x], ['--ly', q.y], ['--lw', q.w], ['--lh', q.h]]) dj.style.setProperty(k, n + 'px');
            posaClasse(dj, 'estreta', q.w < Porta.ESTRETA); posaClasse(dj, 'prima', q.w < Porta.PRIMA);
            midaLletra();
        }
        /** La lletra de la llista, a la mida de la columna que li ha tocat. Amagada, no se sap: es mira quan surt. */
        function midaLletra() {
            const files = el.querySelector('.dj-files'), ample = files.offsetWidth && (parseFloat(root.getComputedStyle(files).gridTemplateColumns) || files.clientWidth);
            if (ample) el.querySelector('#dj').style.setProperty('--fl', Porta.lletra(ample) + 'px');
        }
        function cercaAra() {
            cerca = camp.value;
            pintaLlista();
            el.querySelector('.dj-files').scrollTop = 0;
        }

        // ---------------------------------------------------------- pintar
        const FLETXA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>';
        const MAX_SECCIO = 400;                             // pintar-ne milers encallaria la taula

        const htmlMarca = (dades, hiSon, totes) => boto({ ico: 'fet', titol: t().marca, led: 'verd', dades, premut: hiSon > 0 && hiSon === totes, classe: 'led-m dj-marca' + (hiSon && hiSon === totes ? ' encen' : hiSon ? ' mig' : ''), inactiu: !totes });

        /** El que se sap d'una cançó: 140 BPM · 8A, i d'on ve. */
        function dades(c) {
            const o = oides.llegeix(c.id), bpm = (mem.llegeix(c.id) || {}).vist || (o && o.b);
            return [bpm ? Math.round(bpm) + ' BPM' : '', o ? Sessio.camelot(o) : '', !o && orella.falla(c.id) ? t().mal : '', c.sub].filter(Boolean).map(esc).join(' · ');
        }

        const htmlImatge = c => (c.portada ? `<img src="${esc(c.portada)}" alt="" loading="lazy">` : `<s style="background:${Caratula.mini(c.titol, c.sub)}"></s>`);

        /** Ha arribat una portada: només canvia la seva casella. Tornar a pintar centenars de files a cada una encallaria els plats. */
        function posaImatge(id, u) {
            const files = el.querySelector('.dj-files');
            vista.forEach((c, i) => {
                if (c.cap || c.id !== id || c.portada === u) return;
                const abans = htmlImatge(c), x = files.querySelector(`.dj-fila[data-i="${i}"] > :is(img,s)`), on = files._html ? files._html.indexOf(abans, files._html.indexOf(`data-i="${i}"`)) : -1;
                c.portada = u;
                if (!x) return;
                x.outerHTML = htmlImatge(c);
                if (on >= 0) files._html = files._html.slice(0, on) + htmlImatge(c) + files._html.slice(on + abans.length);
            });
        }

        /** Diu quines es veuen: les seves portades es baixen primer. */
        let rellotgeMira = null, mirades = '';
        function miraVista() {
            if (rellotgeMira) return;
            rellotgeMira = setTimeout(() => {
                rellotgeMira = null;
                const files = el && el.querySelector('.dj-files'), r = files && files.getBoundingClientRect();
                if (!r || !r.height) return;
                const ids = [];
                for (const f of files.querySelectorAll('.dj-fila')) {
                    const q = f.getBoundingClientRect();
                    if (q.bottom > r.top && q.top < r.bottom && q.height && vista[f.dataset.i]) ids.push(vista[f.dataset.i].id);
                }
                if (ids.length && ids.join('|') !== mirades) { mirades = ids.join('|'); mira(ids); }
            }, 150);
        }

        function htmlFila(c, num, mou = false) {
            const i = vista.push(c) - 1, si = triades.has(c.id), x = posaTitol && llistes && llistes.textos(), edita = titolObert && titolObert.i === i && titolObert.id === c.id;
            return `<div class="dj-fila${posades.has(c.id) ? ' posada' : ''}${si && !num ? ' triada' : ''}${i === marcada ? ' ara' : ''}" data-i="${i}"${mou ? ` data-trk-mou="${esc(c.id)}"` : ''}>${num ? `<em>${num}</em>` : htmlMarca({ 'dj-marca': i }, si ? 1 : 0, 1)}${htmlImatge(c)}${edita
                ? `<div><input class="dj-titol" type="text" maxlength="200" autocomplete="off" enterkeyhint="done" value="${esc(titolObert.nom)}" aria-label="${esc(x.titolNou)}"></div>`
                : `<div data-dj-tria="${i}"><b>${esc(c.titol)}</b><small>${dades(c)}</small></div>${x ? boto({ ico: 'llapis', titol: x.titol, dades: { 'dj-nom': i }, classe: 'led-m dj-llapis' }) : ''}`}`
                + [0, 1].map(d => boto({ text: 'AB'[d], titol: t().plat + 'AB'[d], led: d ? 'taronja' : 'blau', dades: { 'dj-posa': d, i }, classe: 'led-m', inactiu: Boolean(motor && motor.estat(d).toca) })).join('') + '<i class="dj-nansa"></i></div>';
        }

        const mes = n => (n > 0 ? `<div class="dj-avis">${esc(t().mes.replace('{n}', n))}</div>` : '');

        /** Una secció i, si és oberta, el que té a dins. Cercant, només el que coincideix, i sempre oberta. */
        function htmlSeccio(s, fons, sola) {
            const buscant = Boolean(cerca.trim()), items = trobades(s);
            if (buscant && !items.length) return '';
            const obert = buscant || esOberta(s.id, sola), hiSon = items.reduce((n, c) => n + (triades.has(c.id) ? 1 : 0), 0), i = vista.push({ cap: s.id }) - 1;
            const cap = `<div class="dj-cap${!hiSon ? '' : hiSon === items.length ? ' triada' : ' mig'}${obert ? ' obert' : ''}${i === marcada ? ' ara' : ''}" data-i="${i}"${fons ? ` style="margin-left:${Math.min(fons, 6) * 14}px"` : ''}>${htmlMarca({ 'dj-seccio': s.id }, hiSon, items.length)}<button type="button" class="dj-plega" data-dj-plega="${esc(s.id)}" aria-expanded="${obert}">${s.portada ? `<img src="${esc(s.portada)}" alt="" loading="lazy">` : `<s>${esc(s.ico)}</s>`}<span><b>${esc(s.nom)}</b><small>${s.tancada ? esc(t().carpetaObre) : hiSon ? hiSon + ' / ' + items.length : items.length}</small></span>${FLETXA}</button></div>`;
            const mou = Boolean(llistes) && s.cau !== undefined, x = mou && llistes.textos();
            const sec = dins => `<div class="dj-sec${obert ? ' obert' : ''}${s.id === 'soltes' ? ' soltes' + (items.length ? '' : ' buida') : ''}"${mou ? ` data-trk-cau="${esc(s.cau)}"` : ''}>${cap}${dins}</div>`;
            if (!obert || s.tancada) return sec(s.tancada && obert ? `<div class="dj-avis">${boto({ text: t().carpetaObre, led: 'or', dades: { 'dj-carpeta': 'obre|' + (s.k || '') } })}</div>` : '');
            const aqui = new Set(s.seves.map(c => c.id)), seves = s.dins.length ? items.filter(c => aqui.has(c.id)) : items;
            return sec(`<div class="dj-dins"${mou ? ` data-trk-mou-pl="${esc(s.cau)}"` : ''}>` + s.dins.map(y => htmlSeccio(y, fons + 1, false)).join('') + seves.slice(0, MAX_SECCIO).map(c => htmlFila(c, '', mou)).join('')
                + (mou && !items.length ? `<p class="llista-buida">${esc(s.cau ? x.buida : x.treu)}</p>` : '') + mes(seves.length - MAX_SECCIO) + '</div>');
        }
        /** Les cançons d'una secció que surten amb la cerca d'ara. Si el que es busca és el seu nom, totes. */
        const trobades = s => (!cerca.trim() || filtra([{ titol: s.nom, sub: '' }], cerca).length ? s.items : filtra(s.items, cerca));

        function pintaLlista(obreCamp = false) {
            if ((llistes && llistes.movent()) || (porta && porta.movent()) || (titolObert && !obreCamp)) { llistaBruta = true; return; }      // s'està arrossegant una cançó, o canviant-ne el títol
            llistaBruta = false; catalegFet = null;
            const files = el.querySelector('.dj-files'), c = cataleg();
            camp.placeholder = t().cerca;
            el.querySelector('.dj-carpeta').hidden = !carpeta;
            el.querySelector('.dj-mes').hidden = !llistes;
            vista = [];
            let html;
            if (veuOrdre) {
                const m = motor, ara = m ? [0, 1].filter(d => m.plats[d].canco && !m.plats[d].gastat).sort((x, y) => m.estat(y).toca - m.estat(x).toca).map(d => m.plats[d].canco) : [];
                const ordre = filtra(ordreSessio(true), cerca);
                html = (cerca.trim() ? [] : ara).map(x => htmlFila(x, '▶')).join('') + ordre.slice(0, MAX_SECCIO).map((x, i) => htmlFila(x, i + 1)).join('') + mes(ordre.length - MAX_SECCIO) || avisBuida(c);
            } else {
                html = c.secs.map(s => htmlSeccio(s, 0, c.secs.length === 1)).join('');
                // Amb llistes però sense cap cançó, també s'ha de dir d'on en poden venir
                if (!html || senseRes(c)) html = avisBuida(c) + html;
            }
            if (files._html !== html) files.innerHTML = files._html = html;      // refer-la costa, i sovint no ha canviat res
            marcada = Math.min(marcada, vista.length - 1);
            pintaTria(c);
            miraVista();
        }

        /** La ratlla de dalt: quantes n'hi ha de triades, com va l'escolta i què se'n pot fer. */
        function pintaTria(c) {
            const n = quantes(), tot = c.perId.size, falten = perEscoltar(), diu = el.querySelector('.dj-diu'), tots = el.querySelector('.dj-tots'), ordre = el.querySelector('.dj-ordre'), comenca = el.querySelector('.dj-comenca');
            const visibles = totVisible(c), hiSon = visibles.reduce((k, x) => k + (triades.has(x.id) ? 1 : 0), 0);
            posaClasse(tots, 'encen', hiSon > 0 && hiSon === visibles.length); posaClasse(tots, 'mig', hiSon > 0 && hiSon < visibles.length);
            tots.disabled = !visibles.length;
            const llest = n - falten;
            diu.title = diu.firstChild.textContent = n ? t().triades.replace('{n}', n) : t().tria; diu.firstChild.dataset.n = n || '';
            diu.children[1].textContent = falten ? t().escolta.replace('{n}', Math.max(1, Math.min(n, llest + 1))).replace('{m}', n) : n ? t().apunt : tot ? t().senseTriar : '';
            diu.style.setProperty('--fet', n ? Math.max(0, llest / n) : 0); posaClasse(diu, 'escolta', Boolean(falten));
            ordre.title = t().ordreTitol; ordre.setAttribute('aria-label', t().ordreTitol); posaClasse(ordre, 'encen', veuOrdre); ordre.disabled = !tot;
            comenca.title = t().comenca; comenca.setAttribute('aria-label', t().comenca); comenca.disabled = !tot; posaClasse(comenca, 'res', !n);
            tots.title = t().tot; tots.setAttribute('aria-label', t().tot);
        }
        /** Tot el que es veu ara (cercant, el que s'ha trobat), sense repetir. */
        const totVisible = c => { if (!cerca.trim()) return [...c.perId.values()]; const m = new Map(); for (const s of c.secs) for (const x of trobades(s)) m.set(x.id, x); return [...m.values()]; };
        const seccio = (id, xs = cataleg().secs) => { for (const s of xs) { const r = s.id === id ? s : seccio(id, s.dins); if (r) return r; } return null; };

        /** Per què no hi ha res, i el botó que ho arregla. */
        function avisBuida(c) {
            const avis = text => `<div class="dj-avis">${esc(text)}</div>`;
            if (c.perId.size && cerca.trim()) return avis(t().cap);
            if (c.perId.size) return avis(t().djSenseMes);
            return htmlBuida(t(), { ambCarpeta: Boolean(carpeta), tancada: Boolean(desperta && tancat()), despertant });
        }

        async function pintaPortada(d, canco) {
            const img = peca(d, '.dj-vinil img'), lletra = peca(d, '.dj-vinil b');
            if (img.dataset.blob) URL.revokeObjectURL(img.dataset.blob);
            img.dataset.blob = ''; img.hidden = true;
            lletra.textContent = canco ? (canco.titol.trim()[0] || '♪').toUpperCase() : '';
            if (!canco) return;
            // Mentre no arriba la de debò, o si no n'hi ha, una de dibuixada amb el seu nom
            const nostra = Caratula.url(canco.titol, canco.sub); img.onload = () => { img.hidden = false; }; img.onerror = () => { img.hidden = true; }; img.src = nostra;
            const u = await portada(canco.id).catch(() => '');
            if (!u || !motor.plats[d].canco || motor.plats[d].canco.id !== canco.id) return;
            img.onerror = () => { img.onerror = null; img.src = nostra; };
            if (u.startsWith('blob:')) img.dataset.blob = u;
            img.src = u;
        }

        const posaClasse = (e, c, si) => { if (e.classList.contains(c) !== si) e.classList.toggle(c, si); };
        const valorDe = ordre => {
            const [q, k] = ordre.split('.');
            if (q === 'fxFons') return motor ? Math.max(motor.vist(0, 'fxFons'), motor.vist(1, 'fxFons')) : REPOS.fxFons;
            if (!k) return !motor ? REPOS[q] : q === 'volum' ? motor.volumVist() : motor.taula[q];
            const d = LLETRA.indexOf(q);
            // Una taula sense roda de filtre en té una que fa de greus i de filtre: s'hi veu el que estigui més girat
            if (k === 'baix' && motor && senseFiltre) { const b = motor.vist(d, 'baix'), f = motor.vist(d, 'filtre'); return Math.abs(f - .5) > Math.abs(b - .5) ? f : b; }
            if (k === 'pitch') return motor ? lim(.5 + sentit() * (motor.estat(d).vel - 1) / Motor.MAX_PITCH / 2, 0, 1) : .5;
            if (!motor) return REPOS[k];
            return motor.vist(d, k);              // el que se sent: també el que mou AUTO amb un altre nom
        };

        // ---------------------------------------------------------- la cabina
        let segonCabina = 0;
        const tc = () => Cabina.TEXTOS[lang()] || Cabina.TEXTOS.en;
        const posaText = (e, v) => { if (e.textContent !== v) e.textContent = v; };
        function canviaDosi() { cab.canviaDosi(); assaja(); brut = true; pintaCabina(); return true; }
        /** Les tres paraules del mando d'energia, en la llengua de l'app. Torna cert si han canviat: llavors s'han de tornar a mesurar. */
        function paraulesDosi() {
            let nou = false;
            for (const b of el.querySelectorAll('.hw-energia')) {
                b.dataset.n = cab.dosi;
                b.querySelectorAll('b').forEach((e, i) => { const v = tc()[Cabina.DOSIS[i]]; if (e.textContent !== v) { e.textContent = v; nou = true; } });
            }
            return nou;
        }
        let ve = null;                                   // el que ve, si hi ha una taula de debò: { d, text, titol, ara }
        function pintaCabina() {
            const x = el.querySelector('.dj-cabina'), t = tc(), auto = Boolean(motor && motor.taula.auto);
            segonCabina = performance.now();
            if (!x) {
                const b = el.querySelector('.hw-cos .hw-energia'), titol = t.intensitat + ': ' + t[Cabina.DOSIS[cab.dosi]], c = auto && motor.sona() ? Cabina.curt(t, motor.proxima(), root.innerWidth < 700) : null;
                if (b.dataset.n !== String(cab.dosi)) b.dataset.n = cab.dosi;
                if (b.title !== titol) { b.title = titol; b.setAttribute('aria-label', titol); }
                ve = c && { ...c, d: motor.vaCap() };
                return;
            }
            const d = x.querySelector('.cab-dosi'), v = x.querySelector('.cab-ve');
            posaText(d, t[Cabina.DOSIS[cab.dosi]]); posaClasse(d, 'encen', cab.dosi === 2); d.title = t.intensitat; d.setAttribute('aria-label', t.intensitat + ': ' + d.textContent);
            const r = Cabina.diu(t, auto ? motor.proxima() : null, auto && motor.sona());
            posaText(v.children[0], r.b); posaText(v.children[1], r.small); posaText(v.children[2], r.i); posaClasse(v, 'ara', r.ara); posaClasse(v, 'buida', !r.b);
            v.setAttribute('aria-label', [t.ve + ': ' + r.b, r.small, r.i && `${t.en} ${r.i} ${t[r.i === '1' ? 'compas' : 'compassos']}`].filter(Boolean).join('. '));
        }

        let controls = [], midesBucle = [];
        function pintaControls() {
            brut = false;
            for (const c of controls) {
                const v = valorDe(c.dataset.ctl).toFixed(3);
                if (c.dataset.v !== v) { c.dataset.v = v; c.style.setProperty('--v', v); c.setAttribute('aria-valuenow', Math.round(v * 100)); }
            }
            const auto = el.querySelector('.dj-auto');
            if (auto) posaClasse(auto, 'encen', !motor || motor.taula.auto);
            if (autoPunxa() !== punxava) {                // AUTO: la taula neta. En treure'l, tornen el cercador i la llista
                punxava = !punxava;
                posaClasse(el.querySelector('#dj'), 'punxa', punxava);
                if (punxava && !(porta && porta.movent())) { camp.blur(); obreLlista(false); }
                perObrir = !punxava;
                encaixaTaula();
            }
            const canta = el.querySelector('.dj-canta');
            if (canta) posaClasse(canta, 'encen', ambLletra);
            const comenca = el.querySelector('.dj-comenca'), sona = Boolean(motor && motor.sona());
            posaClasse(comenca, 'ences', autoPunxa()); comenca.setAttribute('aria-pressed', String(autoPunxa()));
            posaClasse(comenca, 'carrega', Boolean(motor && !sona && motor.taula.auto && motor.plats.some(p => p.carregant)));
            pintaAra(Boolean(motor && motor.mesclant()));
            if (!motor) return;
            for (const d of [0, 1]) {
                const p = motor.plats[d], e = motor.estat(d), abans = estatPlats[d], punts = motor.punts(d);
                const disc = peca(d, '.dj-disc');
                posaClasse(disc, 'buit', !p.canco); posaClasse(disc, 'carrega', p.carregant); posaClasse(disc, 'sona', e.toca); posaClasse(disc, 'ma', e.ma || Boolean(e.grata));
                if (abans.canco !== p.canco) {
                    abans.canco = p.canco; abans.ondes = undefined; llistaBruta = true;
                    peca(d, '.dj-nom b').textContent = p.canco ? p.canco.titol : '';
                    pintaPortada(d, p.canco);
                    disc.classList.remove('fora');
                    if (!p.canco) { peca(d, '.dj-nom small').textContent = ''; peca(d, '.dj-tot i').style.opacity = 0; peca(d, '.dj-vinil').style.transform = ''; }
                }
                if (p.error) { toast(t()[p.error] || t().djNoLlegeix); p.error = ''; }
                if (abans.toca !== e.toca) {
                    abans.toca = e.toca; llistaBruta = true;
                    if (!hw()) peca(d, '[data-dj-fes$=".play"]').outerHTML = boto({ cristall: true, ico: e.toca ? 'pausa' : 'play', titol: e.toca ? 'Pause' : 'Play', dades: { 'dj-fes': LLETRA[d] + '.play' }, classe: e.toca ? 'viu' : '' });
                }
                if (!hw()) {
                    posaClasse(peca(d, '[data-dj-fes$=".cue"]'), 'encen', p.cue !== null);
                    const altre = motor.estat(1 - d);
                    posaClasse(peca(d, '.dj-magic'), 'viu', e.toca && altre.toca && Math.abs(motor.bpmAra(d) - motor.bpmAra(1 - d)) < .05);
                    for (const b of totes(d, '.dj-bucle')) posaClasse(b, 'viu', Boolean(e.bucle && e.bucle.temps === Number(b.dataset.val)));
                    totes(d, '.dj-punt').forEach((b, i) => posaClasse(b, 'encen', punts[i] !== null));
                }
                posaText(peca(d, '.dj-bpm b'), p.bpm ? motor.bpmAra(d).toFixed(1) : '–');
                const pct = (e.vel - 1) * 100;
                posaText(peca(d, '.dj-bpm small'), p.bpm ? (pct >= 0 ? '+' : '−') + Math.abs(pct).toFixed(1) + '%' + (Math.round(p.to) ? ' ♪' + (p.to > 0 ? '+' : '−') + Math.abs(Math.round(p.to)) : '') : 'BPM');
                const clau = [p.cue, ...punts].join();
                if (abans.ondes !== p.ondes || abans.punts !== clau) { abans.ondes = p.ondes; abans.punts = clau; pintaSencera(d); }
            }
        }

        function llenc(c) {
            const dpr = Math.min(root.devicePixelRatio || 1, 2), r = c.parentElement.getBoundingClientRect(), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
            if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
            return { g: c.getContext('2d'), w, h, dpr };
        }

        /** La cançó sencera, amb els seus punts. */
        function pintaSencera(d) {
            const p = motor.plats[d], { g, w, h, dpr } = llenc(peca(d, '.dj-tot canvas')), n = p.ondes ? p.ondes.length / 3 : 0;
            g.clearRect(0, 0, w, h);
            if (!n) return;
            const pas = 2 * dpr, [r, v, b] = COLORS[d];
            for (let x = 0; x < w; x += pas) {
                const i0 = Math.floor(x / w * n), i1 = Math.max(i0 + 1, Math.floor((x + pas) / w * n));
                let s = 0, a = 0;
                for (let i = i0; i < i1; i++) { s += p.ondes[i * 3]; a += p.ondes[i * 3 + 1]; }
                const H = Math.min(1, s / (i1 - i0) / 255 * 1.7) * h, A = Math.min(1, a / (i1 - i0) / 255 * 1.7) * h * .7;
                g.fillStyle = `rgba(${r},${v},${b},.75)`; g.fillRect(x, h - H, pas - dpr * .5, H);
                g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x, h - A, pas - dpr * .5, A);
            }
            const marca = (s, color) => { if (s !== null) { g.fillStyle = color; g.fillRect(s / p.durada * w - dpr, 0, 2 * dpr, h); } };
            marca(p.cue, '#fbbf24');
            motor.punts(d).forEach((s, i) => marca(s, PUNTS[i]));
        }

        let midaOnes = null;                              // mesurar-la a cada fotograma obligava a recol·locar-ho tot
        const midaDe = root.ResizeObserver ? new ResizeObserver(() => { midaOnes = null; signe = ''; engegaBucle(); }) : null;
        const SEGONS = 7;                                 // el que es veu de cada cançó
        /** Les dues ondes l'una contra l'altra: si els cops es toquen, van a temps. */
        function pintaOnes() {
            const { g, w, h, dpr } = (midaOnes = (midaDe && midaOnes) || llenc(el.querySelector('.dj-ones canvas'))), mig = h / 2;
            if (hw()) {
                pintaOnesHW(g, w, h, dpr, [0, 1].map(d => {
                    const p = motor.plats[d], e = motor.estat(d);
                    return p.ondes && { ondes: p.ondes, ara: motor.pos(d), vel: e.vel || 1, bpm: p.bpm, mapa: p.mapa, frase: p.frase, cue: p.cue, punts: motor.punts(d), bucle: e.bucle && { a: e.bucle.a / p.sr, b: e.bucle.b / p.sr } };
                }), SEGONS, PUNTS);
                return;
            }
            g.clearRect(0, 0, w, h);
            for (const d of [0, 1]) {
                const p = motor.plats[d], e = motor.estat(d), dalt = d === 0, [r, v, b] = COLORS[d];
                if (!p.ondes) continue;
                const n = p.ondes.length / 3, vel = e.vel || 1, pps = w / SEGONS / vel, ara = motor.pos(d), x0 = w / 2 - ara * pps, pas = 2 * dpr;
                if (e.bucle) {
                    const sr = p.sr, a = x0 + e.bucle.a / sr * pps, z = x0 + e.bucle.b / sr * pps;
                    g.fillStyle = `rgba(${r},${v},${b},.22)`; g.fillRect(a, dalt ? 0 : mig, z - a, mig);
                }
                for (const [s, q] of Ritme.copsEntre(p, -x0 / pps, (w - x0) / pps)) {
                    g.fillStyle = q ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.22)';
                    g.fillRect(x0 + s * pps, dalt ? 0 : mig, dpr, mig);
                }
                // Enganxades a la cançó, no a la pantalla: si no, les barres tremolen
                const cols = Math.max(1, Math.round(pas / pps * 100)), ample = cols / 100 * pps;
                const i0 = Math.max(0, Math.floor(-x0 / pps * 100 / cols)), i1 = Math.min(Math.ceil(n / cols), Math.ceil((w - x0) / pps * 100 / cols));
                for (const [k, alt, color] of [[0, .96, `rgb(${r},${v},${b})`], [1, .62, `rgb(${(r + 255) >> 1},${(v + 255) >> 1},${(b + 255) >> 1})`], [2, .34, '#fff']]) {
                    g.fillStyle = color; g.beginPath();
                    for (let i = i0; i < i1; i++) {
                        let m = 0;
                        for (let j = i * cols; j < (i + 1) * cols && j < n; j++) if (p.ondes[j * 3 + k] > m) m = p.ondes[j * 3 + k];
                        const H = m / 255 * mig * alt;
                        g.rect(x0 + i * cols / 100 * pps, dalt ? mig - H : mig, ample * .8, H);
                    }
                    g.fill();
                }
                const marca = (s, color) => { if (s === null) return; const x = x0 + s * pps; g.fillStyle = color; g.fillRect(x - dpr, dalt ? 0 : mig, 2 * dpr, mig); g.fillRect(x - dpr, dalt ? 0 : h - 7 * dpr, 9 * dpr, 7 * dpr); };
                marca(p.cue, '#fbbf24');
                motor.punts(d).forEach((s, i) => marca(s, PUNTS[i]));
            }
            g.fillStyle = '#ffd600'; g.fillRect(w / 2 - dpr, 0, 2 * dpr, h);
            g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, mig, w, 1);
        }

        /** Mentre es mescla, com es fa ocupa el lloc del títol: gran, verd i bategant amb el bombo. */
        function pintaMescla(d, text) {
            const m = peca(d, '.hw-mescla'), b = m.firstChild;
            if ((m._text || '') !== text) {
                m._text = text;
                posaClasse(m.closest('.hw-info'), 'mescla', Boolean(text));
                if (text) { b.textContent = text; Cabina.mides(text).forEach((v, i) => m.style.setProperty('--l' + (i + 1), v.toFixed(2))); }
            }
            if (!text) return;
            const q = [d, 1 - d].find(x => motor.estat(x).toca && motor.plats[x].bpm), v = q === undefined ? '1' : Math.pow(1 - (motor.cop(q) % 1 + 1) % 1, 2).toFixed(2);
            if (m._cop !== v) { m._cop = v; b.style.setProperty('--cop', v); }
        }

        let signe = '';
        function pintaTot() {
            if (brut || performance.now() - segonCabina > 250) pintaCabina();
            if (brut) pintaControls();
            if (llistaBruta) pintaLlista();
            if (mesa && !el.querySelector('.dj-fitxa').hidden) pintaMesa();
            if (motor) {
                let s = root.innerWidth + 'x' + root.innerHeight;
                for (const d of [0, 1]) {
                    const p = motor.plats[d], ara = p.ondes ? motor.pos(d) : 0, e = motor.estat(d);
                    s += '|' + ara.toFixed(4) + (e.bucle ? e.bucle.temps : '') + e.vel + (p.canco || {}).id + p.cue + motor.punts(d) + p.bpm;
                    const n = e.toca ? motor.nivell(d) : 0, canal = !hw() && el.querySelector(`[data-ctl="${LLETRA[d]}.vol"]`);
                    if (hw()) agulles[d] = Math.max(n, agulles[d] - .03); else canal.style.setProperty('--n', n.toFixed(2));
                    if (!p.ondes) {
                        if (hw()) pintaMescla(d, '');
                        if (android) for (const node of [peca(d, '.dj-vinil'), hw() && peca(d, '.hw-anell')]) {
                            if (node && node._gir) { node._gir.cancel(); node._gir = null; }
                        }
                        continue;
                    }
                    giraDisc(peca(d, '.dj-vinil'), ara, e, android);
                    if (hw()) giraDisc(peca(d, '.hw-anell'), ara, e, android);
                    const agulla = peca(d, '.dj-tot i');
                    agulla.style.opacity = 1; agulla.style.transform = `translateX(${(ara / p.durada * 100).toFixed(2)}%)`;
                    const seu = ve && ve.d === d ? ve : null, text = seu ? seu.text : temps(ara) + '  −' + temps((p.durada - ara) / (e.vel || 1)) + (p.canco.sub && !(hw() && root.innerWidth < 1000) ? ' · ' + p.canco.sub : ''), small = peca(d, '.dj-nom small');
                    if (small.textContent !== text) { small.textContent = text; small.title = seu ? seu.titol : ''; }
                    if (hw()) { posaClasse(small, 've', Boolean(seu)); posaClasse(small, 'ara', Boolean(seu && seu.ara)); pintaMescla(d, seu && seu.gran || ''); }
                }
                if (s !== signe) {
                    if (signe.split('|')[0] !== s.split('|')[0]) { midaOnes = null; [0, 1].forEach(pintaSencera); }
                    signe = s; pintaOnes();
                }
            }
            pintaLletra();
            if (hw()) pintaLlums();
        }

        // ---------------------------------------------------------- les taules
        /** Dins d'AUTO, el compte enrere: la corona es buida fins a l'últim compàs i, allà, s'apaga cop a cop. */
        let comptant = { clau: '', total: 1 };
        const FASES = ['lluny', 'prop', 'ja', 'ultim', 'mix'], quiet = root.matchMedia ? root.matchMedia('(prefers-reduced-motion:reduce)') : { matches: false };
        const anima = (e, com, ms) => { if (!quiet.matches && e.animate) e.animate(com, { duration: ms, easing: 'cubic-bezier(.2,1.4,.4,1)' }); };
        function pintaCompte(b) {
            const p = motor && motor.taula.auto && motor.sona() ? motor.proxima() : null, c = Cabina.compte(p), n = b.querySelector('.j-compte em'), fase = c ? c.fase : '';
            posaClasse(b, 'compta', Boolean(c));
            if (b._fase !== fase) {
                for (const f of FASES) posaClasse(b, 'c-' + f, f === fase);
                // Ha caigut: una ona de llum
                if (fase === 'mix' && b._fase === 'ultim') anima(b.querySelector('.j-halo'), [{ transform: 'scale(.9)', opacity: 1 }, { transform: 'scale(2.1)', opacity: 0 }], 700);
                b._fase = fase;
            }
            if (!c) { posaText(n, ''); return; }
            const clau = motor.vaCap() + '|' + p.a;
            if (comptant.clau !== clau) comptant = { clau, total: 1 };
            comptant.total = Math.max(comptant.total, p.cops);
            const tros = (fase === 'mix' ? 1 : fase === 'ultim' ? c.cops / 4 : p.cops / comptant.total).toFixed(3);
            if (b._tros !== tros) { b._tros = tros; b.style.setProperty('--tros', tros); }
            if (n.textContent !== c.text) {
                n.textContent = c.text; n.dataset.n = c.text.length;
                segonCabina = 0;      // la ratlla de la pantalla, alhora
                anima(n, [{ transform: 'translateY(-45%) scale(1.5)', opacity: .4 }, { transform: 'none', opacity: 1 }], 280);
            }
        }
        /** AUTO batega amb el bombo del que sona i, mentre mescla, la corona corre amb els colors dels dos plats. */
        function pintaAuto() {
            const b = grossos.find(x => x.dataset.hw === 'auto'), en = grossos.find(x => x.dataset.hw === 'energia');
            if (!b) return;
            const g = Motor.guanyCreuat(motor ? motor.taula.creuat : .5), sonen = motor ? [0, 1].filter(d => motor.estat(d).toca && motor.plats[d].bpm) : [];
            const d = sonen.sort((x, y) => agulles[y] * g[y] - agulles[x] * g[x])[0], viu = d !== undefined && b.classList.contains('on');
            posaClasse(b, 'viu', viu);
            pintaCompte(b);
            posaClasse(b, 'mescla', Boolean(motor && motor.mesclant()) && (!b._fase || b._fase === 'mix'));
            const cop = viu ? (motor.cop(d) % 1 + 1) % 1 : 1, v = Math.pow(1 - cop, 2).toFixed(2);
            if (b._cop !== v) { b._cop = v; b.style.setProperty('--cop', v); en.style.setProperty('--cop', v); }
            posaClasse(en, 'viu', viu);
        }
        /** Els llums, un fotograma sí i un no: amb trenta per segon n'hi ha de sobres. */
        function pintaLlums() {
            if (++passada % 2) return;
            const ences = performance.now() % 1000 < 500;      // els que fan pampallugues, tots alhora
            for (const l of llums) {
                if (l.que === 'pad' && l.i < 8) {
                    const g = mans.gest(l.d), so = mans.modeAra(l.d) === 'mostra' ? (g && g.noms[l.i]) || Motor.MOSTRES[l.i] : '';
                    if (l.so !== so) {
                        l.so = so;
                        if (so) l.e.dataset.so = so; else delete l.e.dataset.so;
                        l.e.setAttribute('aria-label', so || 'PAD ' + (Number(l.i) + 1));
                    }
                }
                const q = mans.llum(l.que, l.d, l.i, l.alt), v = q === 2 ? (ences ? 1 : 4) : q;
                const toca = l.d !== null && mans.toca(l.que, l.d, l.i);
                if (toca !== Boolean(l.toca)) { l.toca = toca; l.e.classList.toggle('toc', toca); }
                if (v !== l.v) { l.v = v; l.e.classList.toggle('on', v === 1); l.e.classList.toggle('mig', v === 3); }
            }
            pintaAuto();
            const g = Motor.guanyCreuat(motor ? motor.taula.creuat : .5), sala = motor ? Math.max(agulles[0] * g[0], agulles[1] * g[1]) * motor.taula.volum : 0;
            for (const v of vus) {
                const n = v.q === 'm' ? sala : agulles[v.q], k = n < .015 ? 0 : Math.round(lim(1 + 20 * Math.log10(n) / 34, 0, 1) * v.leds.length);
                if (k === v.k) continue;
                v.k = k;
                v.leds.forEach((u, i) => u.classList.toggle('on', i >= v.leds.length - k));
            }
            if (motor) for (const d of [0, 1]) pintaEspectre(peca(d, '.hw-esp'), d, b => motor.estat(d).toca ? motor.espectre(d, b) : b.fill(0));
            for (const p of midesBucle) {
                const g = motor && motor.gest(Number(p.dataset.mida)), v = g && g.mida ? g.mida : motor ? motor.plats[Number(p.dataset.mida)].midaBucle : 4, text = v < 1 ? '1' + ({ .5: '2', .25: '4', .125: '8' })[v] : String(v).padStart(2, ' ');
                if (p.dataset.text === text) continue;
                p.dataset.text = text;
                [...text].forEach((c, x) => { for (const r of p.querySelectorAll(`g[data-x="${x}"] rect`)) r.classList.toggle('on', (SEGMENTS[c] || '').includes(r.dataset.s)); });
            }
        }
        const SEGMENTS = { 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 6: 'afgedc', 8: 'abcdefg' };
        let vus = [], grossos = [], senseBotoFx = false, senseFiltre = false;

        /** La taula, a tota l'amplada. Si a sota hi cap la llista, hi és sempre; si no, s'obre a sobre. */
        function encaixaTaula() {
            const dj = el && el.querySelector('#dj'), fixa = () => dj.matches('.amb-llista,.costat'), era = dj && fixa();
            encaixaPeces();
            if (!dj || !camp) return;
            midaLletra();
            posaClasse(dj, 'amb-lupa', !fixa() && root.innerWidth > root.innerHeight && root.innerHeight <= 560);
            if (era && !fixa()) perObrir = true;
            if (perObrir && vulLlista && !fixa() && !autoPunxa()) return obreLlista(true);
            if (!dj.matches('.tria')) return;
            if (!era && fixa()) obreLlista(false); else llocLlista();         // s'ha girat la pantalla i ara ja hi cap al costat
        }
        function encaixaPeces() {
            const dj = el && el.querySelector('#dj.hw');
            if (!dj || !dj.offsetWidth) return;
            const sol = autoPunxa();
            const W = dj.clientWidth - 16, H = dj.clientHeight, dret = W < H, mobil = !dret && root.innerHeight <= 560, t = Skins.taulaDe(skin);
            let ambLlista = false;
            if (!mobil && !(dret && W < 684)) {
                const hp = Math.round(lim(H * .16, 92, 158)), barra = dj.querySelector('.dj-barra'), lliure = H - hp - 40 - (barra.offsetHeight && barra.offsetWidth > 200 ? 38 : 0), vol = W / Skins.proporcio(t);
                ambLlista = !sol && !dret && lliure - vol > 120;
                dj.style.setProperty('--hp', hp + 'px'); dj.style.setProperty('--ht', Math.round(vol) + 'px');
            } else dj.style.removeProperty('--hp');
            dj.classList.toggle('amb-llista', ambLlista);
            const lloc = dj.querySelector('.hw-lloc');
            Skins.recolloca(lloc.firstElementChild, t, lloc.clientWidth, lloc.clientHeight);
            // Dret i amb prou amplada, els comandaments a la dreta i la llista a tot el que queda, sempre: no tapa res
            const { raco } = Skins.encaixa(lloc.firstElementChild, lloc.clientWidth, lloc.clientHeight, dret, 290);
            dj.classList.toggle('costat', Boolean(raco)); dj.classList.toggle('ampla', Boolean(raco) && raco.w >= 620);
            if (raco) { dj.style.setProperty('--rw', raco.w + 'px'); dj.style.setProperty('--rh', raco.h + 'px'); }
            Skins.rotula(lloc.firstElementChild);
            signe = ''; midaOnes = null;
            if (motor) [0, 1].forEach(pintaSencera);
        }
        const mida = root.ResizeObserver ? new ResizeObserver(() => { encaixaTaula(); engegaBucle(); }) : null;

        /** Canvia el que es veu; el que sona no se n'assabenta. */
        function posaSkin(id, { desa = true } = {}) {
            const nou = Skins.taulaDe(id) ? id : Skins.ORIGINAL;
            if (desa) try { root.localStorage.setItem('radioDJtaula', nou); } catch {}
            if (nou === skin) return;
            deixaPads(); mans.deixa();
            if (motor) { for (const [k, x] of dits) { if (x.d !== undefined && x.tipus !== 'hw') motor.fes(LLETRA[x.d] + '.ma', false); dits.delete(k); } motor.fes('senseFx'); }
            skin = nou;
            if (el) munta();
        }

        function munta() {
            for (const grup of peces) {
                for (const node of grup.values()) node._gir?.cancel();
                grup.clear();
            }
            titolObert = null;
            const oberta = el.querySelector('.dj-fitxa') && !el.querySelector('.dj-fitxa').hidden;
            if (hw()) { const x = Skins.taulaDe(skin); Aspecte.materials(); el.innerHTML = htmlHW(x); caresDe(el); } else el.innerHTML = html();
            ve = null;
            if (!hw()) el.insertAdjacentHTML('beforeend', Cabina.html()); else paraulesDosi();
            el.insertAdjacentHTML('beforeend', Gira.html(t(), Gira.potGirar(root.Capacitor && root.Capacitor.isNativePlatform && root.Capacitor.isNativePlatform())));
            controls = el.querySelectorAll('[data-ctl]');
            midesBucle = el.querySelectorAll('[data-mida]');
            camp = el.querySelector('.dj-cerca input');
            camp.value = cerca;
            camp.addEventListener('input', cercaAra);
            camp.addEventListener('keydown', e => { if (e.key === 'Enter') camp.blur(); else if (e.key === 'Escape') { vullComandaments(); camp.blur(); } });
            punxava = autoPunxa(); perObrir = true;
            baixada.torna();
            posaClasse(el.querySelector('#dj'), 'punxa', punxava);
            el.querySelector('.dj-nova').addEventListener('submit', e => { e.preventDefault(); creaNova(); });
            for (const d of [0, 1]) { peca(d, '.dj-disc').classList.add('buit'); estatPlats[d] = {}; }
            const n = x => (x === undefined ? null : Number(x));
            grossos = [...el.querySelectorAll('.hw-cos :is(.hw-joia,.hw-energia)')];
            senseFiltre = hw() && !el.querySelector('.hw-cos :is([data-ctl="a.filtre"],[data-llum^="aire"])');
            senseBotoFx = hw() && !el.querySelector('.hw-cos :is([data-hw="fxOn"],[data-hw="fxPosa"],[data-hw="fxTaula"],[data-llum="fxOn"])');
            llums = hw() ? [...el.querySelectorAll('.hw-cos [data-hw],.hw-cos [data-llum]')].map(e => ({ e, que: e.dataset.llum || e.dataset.hw, d: n(e.dataset.d), i: e.dataset.i, alt: e.dataset.alt || '', v: 0 })) : [];
            vus = hw() ? [...el.querySelectorAll('.hw-vu')].map(e => ({ q: e.dataset.vu === 'm' ? 'm' : Number(e.dataset.vu), leds: [...e.children], k: 0 })) : [];
            signe = '';
            if (mida) { mida.disconnect(); mida.observe(el.querySelector('#dj')); }
            midaOnes = null;
            if (midaDe) { midaDe.disconnect(); midaDe.observe(el.querySelector('.dj-ones')); }
            encaixaTaula();
            textos();
            if (oberta) el.querySelector('.dj-fitxa').hidden = false;
            brut = llistaBruta = true;
            pintaMesa();
            if (pasApren) pintaApren(pasApren);
            engegaBucle();
        }
        const caresDe = on => on.querySelectorAll('.hw-jog').forEach(j => Aspecte.cara([...j.classList].find(c => c.startsWith('t-')).slice(2)));

        /** Les onze, amb la seva cara de debò en petit. */
        function obreTaules() {
            tancaTaules();
            Aspecte.materials();
            const x = document.createElement('div');
            x.className = 'dj-taules'; x.dir = 'ltr';
            const targeta = (id, nom, sota, dins) => `<div role="button" tabindex="0" class="dj-taula${id === skin ? ' ara' : ''}" data-tria="${id}"><div class="mostra">${dins}</div><b>${esc(nom)}</b><small>${esc(sota)}</small></div>`;
            const pot = !nomMidi && cableMidi().hiHa;
            x.innerHTML = `<header><b>${esc(t().taules)}</b>${pot ? boto({ text: t().detecta, led: 'blau', dades: { detecta: '1' }, classe: 'led-m' }) : ''}${potSentir ? boto({ text: textosVeu().boto, led: 'blau', dades: { veu: '1' }, classe: 'led-m' }) : ''}${nomMidi ? boto({ text: tm().ajusta, led: 'blau', dades: { apren: '1' }, classe: 'led-m' }) : ''}${boto({ ico: 'creu', titol: t().surt, dades: { tanca: '1' }, classe: 'led-m' })}</header><div class="graella">${Skins.TAULES.map((s, i) => targeta(s.id, s.nom, (i + 1) + ' · ' + s.marca, Skins.htmlTaula(s))).join('')}${targeta(Skins.ORIGINAL, t().original, '11 · DJ', '<span class="primera"><s style="--c:86,196,255"></s><u></u><s style="--c:255,122,92"></s></span>')}</div>`;
            // De mostra: ni es toquen ni es llegeixen (i porten botons, que no poden anar dins d'un altre)
            x.querySelectorAll('.hw-cos').forEach(c => { c.setAttribute('aria-hidden', 'true'); c.inert = true; });
            document.body.appendChild(x);
            caresDe(x);
            x.querySelectorAll('.hw-cos').forEach(c => { const m = c.parentElement; Skins.encaixa(c, m.clientWidth - 14, m.clientHeight - 14, false); });
            x.addEventListener('click', e => {
                const b = e.target.closest('.dj-taula,header button');
                if (!b) return;
                if (b.dataset.tria) { posaSkin(b.dataset.tria); tancaTaules(); } else if (b.dataset.detecta) buscaMidi(true); else if (b.dataset.veu) { tancaTaules(); preguntaVeu(); } else if (b.dataset.apren) { tancaTaules(); apren(); } else tancaTaules();
            });
            x.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.dj-taula')) { e.preventDefault(); e.target.click(); } });
            const ara = x.querySelector('.ara');
            if (ara) ara.scrollIntoView({ block: 'nearest' });
        }
        const tancaTaules = () => { const x = document.querySelector('.dj-taules'); if (x) x.remove(); return Boolean(x); };

        /** S'ha endollat un aparell: si és una taula de les dibuixades, la pantalla es torna ella. */
        function aparell({ nom = '', fabricant = 0, hi = true }) {
            if (!hi) { if (nom === nomMidi) deixaMidi(); aparellVist = ''; return false; }
            if (!Skins.esTaula({ nom, fabricant }) || aparellVist === nom) return false;
            aparellVist = nom;
            const id = Skins.idDe(nom), x = Skins.taulaDe(id);
            toast(t().mesaOk + ': ' + (x ? x.nom : nom));
            if (x) { posaSkin(id); tancaTaules(); }
            if (x && x.midi) posaMidi(nom);
            return Boolean(x);
        }

        /** A l'ordinador, els noms els diu el navegador; el primer cop demana permís, i només si es busca. */
        async function buscaMidi(demanat = false) {
            const c = cableMidi();
            if (!c.hiHa) return;
            try { await c.obre(demanat); } catch { /* sense permís, com si no n'hi hagués cap */ }
            if (demanat) setTimeout(() => { if (!aparellVist) toast(t().capTaula); }, 400);
        }

        // ---- La Party Mix III, per MIDI: el que es toca a la taula prem el que hi ha a la pantalla
        const tm = () => Midi.TEXTOS[lang()] || Midi.TEXTOS.en;
        const cableMidi = () => cable || (cable = Midi.creaCable({
            onAparell: e => { if (aparell(e) && e.hi) mostra(); },
            onEntra(octets, nom) {
                if (nom && nom !== nomMidi) return;
                for (const m of Midi.separa(octets)) {
                    if (aprenent) { aprenent.entra(m); continue; }
                    if (!numark) continue;
                    if ((m[0] & 0xF0) === 0x90 && m[2]) faMotor().engega().catch(() => {});
                    if (!numark.entra(m) && performance.now() - novaDita > 8000) { novaDita = performance.now(); toast(tm().nova); }
                }
            },
        }));
        /** Els mandos dels cascos giren sempre, però sense una sortida a part no se'n sent res: que ho digui, i no a cada mil·límetre. */
        let avisCascos = -Infinity;
        function avisaCascos(ordre) {
            if (!/^cascos(Vol|Mescla)$/.test(ordre) || motor.taula.quatre || performance.now() - avisCascos < 15000) return;
            avisCascos = performance.now(); toast(t().cascosNo);
        }
        const fesMans = (ordre, v) => { const m = faMotor(), d = LLETRA.indexOf(ordre[0]); if (ordre.endsWith('.cascos') && !m.taula.quatre && !m.plats[d].cascos) toast(t().cascosNo); avisaCascos(ordre); return m.fes(ordre, v); };
        const munta1 = mapa => Midi.creaTaula({
            mapa, mans, fes: fesMans, sentit: () => (inversa() ? 1 : -1), sona: d => Boolean(motor && motor.estat(d).toca),
            valor(ordre) {
                if (!motor) return null;
                const [q, k] = ordre.split('.'), d = LLETRA.indexOf(q);
                return !k ? motor.taula[q] ?? null : k === 'pitch' ? (motor.estat(d).vel - 1) / Motor.MAX_PITCH : motor.plats[d][k] ?? null;
            },
        });
        function posaMidi(nom) {
            nomMidi = nom;
            const mapa = Midi.llegeixMapa(root.localStorage, nom);
            clearInterval(rellotgeMidi);
            rellotgeMidi = setInterval(() => {
                if (aprenent) aprenent.tic();
                else if (numark) for (const m of numark.llums(Math.floor(performance.now() / 260) % 2 === 0)) cable.envia(m, nomMidi);
            }, 40);
            if (mapa) numark = munta1(mapa); else apren();
            cascosMidi();
        }
        function deixaMidi() {
            clearInterval(rellotgeMidi); rellotgeMidi = null;
            if (numark) numark.deixa();
            numark = null; aprenent = null; nomMidi = '';
            pintaApren(null);
            cascosMidi();
        }
        /** La taula és també la targeta de so: si el so hi va i té quatre canals, els cascos hi preescolten. */
        async function cascosMidi() {
            if (taula) {                                  // a l'app d'Android, pel mateix camí que la Traktor; la targeta surt una mica després
                nomes2 = false;
                setTimeout(revisaSo, nomMidi ? 1500 : 0);
                return;
            }
            if (!motor) return;
            const vull = Boolean(nomMidi) && motor.canals() >= 4;
            if (vull !== motor.taula.quatre) await motor.quatreCanals(vull ? true : null).catch(() => {});
        }
        function apren() {
            if (!nomMidi) return;
            if (numark) { numark.deixa(); numark = null; }
            const id = Skins.idDe(nomMidi), nom = nomMidi;
            if (id) posaSkin(id);
            aprenent = Midi.creaAprenent({
                ara: () => performance.now(), previ: Midi.llegeixMapa(root.localStorage, nom), onPas: pintaApren,
                onFi(m) { aprenent = null; if (Object.keys(m.de).length) { Midi.desaMapa(root.localStorage, nom, m); toast(tm().apunt); } numark = munta1(m); },
            });
            aprenent.comenca();
        }
        /** Què s'ha de tocar ara: una franja a dalt, i la peça encesa a la taula. */
        let pasApren = null;
        function pintaApren(x) {
            pasApren = x;
            if (!el) return;
            el.querySelectorAll('.hw-apren').forEach(e => e.classList.remove('hw-apren'));
            let b = el.querySelector('.dj-apren');
            if (!x) { if (b) b.remove(); return; }
            if (!b) {
                b = document.createElement('div'); b.className = 'dj-apren'; b.dir = 'auto';
                b.innerHTML = `<div role="status"><b></b><span></span></div><em></em>${boto({ text: tm().enrere, dades: { q: 'enrere' }, classe: 'led-m' })}${boto({ text: tm().salta, dades: { q: 'salta' }, classe: 'led-m' })}${boto({ text: tm().fet, led: 'verd', dades: { q: 'acaba' }, classe: 'led-m' })}`;
                b.addEventListener('click', e => { const q = e.target.closest('[data-q]'); if (q && aprenent) aprenent[q.dataset.q](); });
                el.querySelector('#dj').appendChild(b);
            }
            const d = Midi.diu(x, lang());
            b.querySelector('b').textContent = d.nom; b.querySelector('span').textContent = d.que; b.querySelector('em').textContent = d.n;
            const p = el.querySelector('.hw-cos ' + Midi.lloc(x.nom));
            if (p) p.classList.add('hw-apren');
        }
        const visible = () => Boolean(el) && el.isConnected && el.offsetWidth > 0;
        const engegaBucle = creaBucle(pintaTot, visible);
        if (root.document) document.addEventListener('visibilitychange', () => engegaBucle());

        // ------------------------------------------------------------- dits
        const dits = new Map();                           // cada dit, el seu control: se'n poden moure uns quants alhora
        const mana = (ordre, v) => {
            const k = ordre.split('.').pop(), m = faMotor();
            avisaCascos(ordre);
            return m.fes(ordre, k === 'pitch' && ordre.includes('.') ? sentit() * (v * 2 - 1) : v);
        };
        const repos = ordre => { const k = ordre.split('.').pop(); return k === 'pitch' ? .5 : REPOS[k]; };
        let ultimToc = { ordre: '', quan: 0 };

        /** Al telèfon, el giratori de la llista i AUTO són més petits que un dit: si el toc cau just al costat, també val. */
        function pecaAprop(e) {
            const cos = hw() && e.target.closest('.hw-cos');
            if (!cos) return null;
            const xs = [...cos.querySelectorAll('[data-hw-gira="llista"],.hw-joia,.hw-mix,.hw-energia')];
            return xs[Skins.aprop(xs.map(x => x.getBoundingClientRect()), e.clientX, e.clientY)] || null;
        }

        function baixa(e) {
            if (aprenent && e.target.closest('.hw-cos')) {        // ensenyant-li la taula, tocar una peça de la pantalla és triar-la
                const x = e.target.closest('[data-hw],[data-ctl],[data-hw-gira],[data-dj-disc]');
                e.preventDefault();
                if (x) aprenent.ves(Midi.peca(x.dataset));
                return;
            }
            const ctl = e.target.closest('[data-ctl]'), disc = e.target.closest('[data-dj-disc]'), tot = e.target.closest('[data-dj-tot]'), ones = e.target.closest('.dj-ones'), punt = e.target.closest('.dj-punt');
            const lliure = !ctl && !disc && !e.target.closest('[data-hw],[data-hw-gira],[data-hw-mut]'), veina = lliure ? pecaAprop(e) : null, on = veina || e.target;
            const b = on.closest('[data-hw]'), gira = on.closest('[data-hw-gira]'), mut = on.closest('[data-hw-mut]');
            if (b || gira || mut) {
                e.preventDefault();
                if (e.button) return;
                const x = b || gira || mut, d = x.dataset.d === undefined ? null : Number(x.dataset.d);
                x.setPointerCapture(e.pointerId);
                if (mut) { dits.set(e.pointerId, { tipus: 'mut', e: mut, v: Number(mut.dataset.v ?? .5), y: e.clientY, mogut: false }); return; }
                faMotor().engega().catch(() => toast(t().djNoLlegeix));
                if (gira) { dits.set(e.pointerId, { tipus: 'gira', e: gira, d, x: e.clientX, y: e.clientY, passos: 0 }); return; }
                x.classList.add('prem');
                dits.set(e.pointerId, { tipus: 'hw', e: b, d });
                premHW(b, d, true);
                return;
            }
            if (ctl) {
                const ordre = ctl.dataset.ctl, tipus = ctl.dataset.tipus, r = ctl.getBoundingClientRect(), ara = valorDe(ordre);
                e.preventDefault();
                ctl.setPointerCapture(e.pointerId);
                if (e.button === 2) {                     // tallar de cop, mentre s'aguanta
                    dits.set(e.pointerId, { tipus: 'talla', ordre, torna: ara });
                    mana(ordre, ordre === 'creuat' ? (ara >= .5 ? 0 : 1) : 0);
                    return;
                }
                if (ultimToc.ordre === ordre && e.timeStamp - ultimToc.quan < 320) { ultimToc = { ordre: '', quan: 0 }; mana(ordre, repos(ordre)); return; }
                ultimToc = { ordre, quan: e.timeStamp };
                const cap = tipus === 'roda' ? 0 : ctl.querySelector('i')[tipus === 'horitz' ? 'offsetWidth' : 'offsetHeight'], llarg = tipus === 'roda' ? 150 : (tipus === 'horitz' ? r.width : r.height) - cap;
                let v0 = ara;
                if (tipus !== 'roda') {                   // tocar lluny del mànec hi va; a sobre, no salta
                    const aqui = lim(tipus === 'horitz' ? (e.clientX - r.left - cap / 2) / llarg : 1 - (e.clientY - r.top - cap / 2) / llarg, 0, 1);
                    if (Math.abs(aqui - ara) * llarg > 22) { v0 = aqui; mana(ordre, aqui); }
                }
                dits.set(e.pointerId, { tipus, ordre, v0, llarg, x: e.clientX, y: e.clientY });
            } else if (disc) {
                const d = Number(disc.dataset.djDisc);
                if (!motor || !motor.plats[d].canco) return;
                e.preventDefault();
                // Amb VINYL apagat, la mà a la roda no atura la cançó: només li dona un copet
                const copet = hw() && !mans.estat.vinil && motor.estat(d).toca;
                if (!copet && !motor.fes(LLETRA[d] + '.ma', true)) return;
                disc.setPointerCapture(e.pointerId);
                const r = disc.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
                dits.set(e.pointerId, { tipus: 'disc', copet, d, disc, cx, cy, R: r.width / 2, a: Math.atan2(e.clientY - cy, e.clientX - cx), rastre: [] });
            } else if (tot) {
                e.preventDefault();
                tot.setPointerCapture(e.pointerId);
                dits.set(e.pointerId, { tipus: 'tot', d: Number(tot.dataset.djTot), r: tot.getBoundingClientRect() });
                mou(e);
            } else if (ones && motor) {
                const r = ones.getBoundingClientRect(), d = e.clientY < r.top + r.height / 2 ? 0 : 1;
                if (!motor.fes(LLETRA[d] + '.ma', true)) return;
                e.preventDefault();
                ones.setPointerCapture(e.pointerId);
                dits.set(e.pointerId, { tipus: 'ones', d, x: e.clientX, pps: r.width / SEGONS / (motor.estat(d).vel || 1) });
            } else if (punt && motor) {
                const [q] = punt.dataset.djFes.split('.');
                dits.set(e.pointerId, { tipus: 'punt', temps: setTimeout(() => { motor.fes(q + '.treuPunt', Number(punt.dataset.val)); punt.dataset.llarg = '1'; }, 600) });
            }
        }

        // ---- Treure el disc del plat: s'arrossega a fora i, en deixar-lo anar, surt volant
        /** Fent scratch el dit surt una mica de la vora: cal allunyar-se'n de debò perquè el disc s'aixequi. */
        function alaMa(x, e) {
            const lluny = Math.hypot(e.clientX - x.cx, e.clientY - x.cy);
            x.rastre.push([e.timeStamp, e.clientX, e.clientY]);
            while (x.rastre.length > 2 && e.timeStamp - x.rastre[0][0] > 90) x.rastre.shift();
            if (!x.vol) {
                if (lluny < x.R + 26) return false;
                const v = (x.vol = x.disc.cloneNode(true)), lletra = v.querySelector('.dj-vinil b');
                v.className = 'dj-disc dj-vol';
                v.querySelectorAll('[class^="hw-"]').forEach(n => n.remove());
                v.removeAttribute('data-dj-disc');
                lletra.style.fontSize = x.R * .6 + 'px';
                v.style.cssText = `--c:${COLORS[x.d].join()};left:${x.cx - x.R}px;top:${x.cy - x.R}px;width:${x.R * 2}px;height:${x.R * 2}px`;
                document.body.appendChild(v);
                x.disc.classList.add('fora');
                x.gx = e.clientX; x.gy = e.clientY;
            } else if (lluny < x.R) {                     // se n'ha desdit: el torna a deixar al plat
                torna(x);
                x.a = Math.atan2(e.clientY - x.cy, e.clientX - x.cx);
                return false;
            }
            x.dx = e.clientX - x.gx; x.dy = e.clientY - x.gy;
            x.vol.style.transform = `translate(${x.dx}px,${x.dy}px) rotate(${(x.dx * .06).toFixed(1)}deg) scale(1.05)`;
            return true;
        }

        function torna(x) { x.vol.remove(); x.vol = null; x.disc.classList.remove('fora'); }

        function llanca(x, e) {
            const v = x.vol, [t0, x0, y0] = x.rastre[0], dt = Math.max(1, e.timeStamp - t0);
            // Cap on anava la mà; si l'ha deixat quiet, cap enfora del plat
            let ux = e.clientX - x.cx, uy = e.clientY - x.cy;
            const n = Math.hypot(ux, uy) || 1, vx = (e.clientX - x0) / dt, vy = (e.clientY - y0) / dt, rapid = Math.hypot(vx, vy);
            ux /= n; uy /= n;
            if (rapid > .25 && vx * ux + vy * uy > 0) { ux = vx / rapid; uy = vy / rapid; }
            const lluny = Math.hypot(root.innerWidth, root.innerHeight) + x.R * 2, gir = (ux < 0 ? -1 : 1) * 900;
            const quiet = root.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
            const an = v.animate([{ transform: v.style.transform }, quiet ? { opacity: 0, transform: v.style.transform } : { transform: `translate(${x.dx + ux * lluny}px,${x.dy + uy * lluny}px) rotate(${gir}deg) scale(1.15)` }],
                { duration: quiet ? 200 : lim(lluny / Math.max(rapid, 1.2), 560, 850), easing: 'cubic-bezier(.25,.32,.75,.75)', fill: 'forwards' });
            an.onfinish = an.oncancel = () => v.remove();
            motor.fes(LLETRA[x.d] + '.ma', false);
            motor.fes(LLETRA[x.d] + '.treu');
            setTimeout(() => { if (!motor.plats[x.d].canco) obreLlista(true, x.d); }, quiet ? 0 : 380);
        }

        function mou(e) {
            const x = dits.get(e.pointerId);
            if (!x) return;
            if (x.tipus === 'gira') {                     // amunt o a la dreta, endavant: una passa cada tretze píxels
                const lluny = (e.clientX - x.x) + (x.y - e.clientY), n = Math.trunc(lluny / 13);
                if (n !== x.passos) { mans.gira(x.e.dataset.hwGira, x.d, n - x.passos); giraE(x.e, n - x.passos); x.passos = n; x.mogut = true; }
            } else if (x.tipus === 'mut') { x.mogut = x.mogut || Math.abs(x.y - e.clientY) > 5; const v = lim(x.v + (x.y - e.clientY) / 150, 0, 1); x.e.dataset.v = v; x.e.style.setProperty('--v', v.toFixed(3)); }
            else if (x.tipus === 'roda' || x.tipus === 'vert') mana(x.ordre, lim(x.v0 + (x.y - e.clientY) / x.llarg, 0, 1));
            else if (x.tipus === 'horitz') mana(x.ordre, lim(x.v0 + (e.clientX - x.x) / x.llarg, 0, 1));
            else if (x.tipus === 'disc') {
                if (alaMa(x, e)) return;
                const a = Math.atan2(e.clientY - x.cy, e.clientX - x.cx);
                let g = a - x.a;
                if (g > Math.PI) g -= 2 * Math.PI; else if (g < -Math.PI) g += 2 * Math.PI;
                x.a = a;
                if (x.copet) motor.fes(LLETRA[x.d] + '.empeny', g / (2 * Math.PI) * VOLTA * .12); else motor.fes(LLETRA[x.d] + '.gir', g / (2 * Math.PI) * VOLTA);
            } else if (x.tipus === 'ones') { motor.fes(LLETRA[x.d] + '.gir', (x.x - e.clientX) / x.pps); x.x = e.clientX; }
            else if (x.tipus === 'tot' && motor) motor.fes(LLETRA[x.d] + '.ves', lim((e.clientX - x.r.left) / x.r.width, 0, .999) * motor.plats[x.d].durada);
        }

        function deixaPads() {
            for (const [pointerId, x] of dits) if (x.tipus === 'hw' && ['sample', 'pad'].includes(x.e.dataset.hw)) puja({ pointerId });
        }
        function puja(e) {
            const x = dits.get(e.pointerId);
            if (!x) return;
            dits.delete(e.pointerId);
            if (x.tipus === 'hw') { x.e.classList.remove('prem'); premHW(x.e, x.d, false); return; }
            if (x.tipus === 'gira') { if (!x.mogut && e.type === 'pointerup') mans.prem(x.e.dataset.hwPrem, x.d, undefined, true), mans.prem(x.e.dataset.hwPrem, x.d, undefined, false); return; }
            if (x.tipus === 'mut') { if (!x.mogut) toast(t().senseFeina); return; }
            if (x.vol && e.type === 'pointerup') { llanca(x, e); return; }
            if (x.vol) torna(x);
            if (x.tipus === 'disc' || x.tipus === 'ones') motor.fes(LLETRA[x.d] + '.ma', false);
            else if (x.tipus === 'talla') mana(x.ordre, x.torna);
            else if (x.tipus === 'punt') clearTimeout(x.temps);
        }

        /** Un botó de la taula. PLAY, CUE i SYNC en un plat buit obren la llista per posar-hi un disc. */
        function premHW(b, d, on) {
            if (b.dataset.hw === 'sample') { faMotor().fes('mostra', [Number(b.dataset.i), on, 'bank-' + b.dataset.i]); return; }
            const que = b.dataset.hw, res = mans.prem(que, d, b.dataset.i, on, b.dataset.alt || '');
            if (on && res === false && ['play', 'cue', 'sync'].includes(que) && !motor.plats[d].canco) obreLlista(true, d);
        }
        const giraE = (e, passos) => { const g = Number(e.dataset.g || 0) + passos * 18; e.dataset.g = g; e.style.setProperty('--g', g); };

        /** La rodeta del ratolí mou el que hi ha a sota. */
        function rodeta(e) {
            if (!hw()) return;
            const ctl = e.target.closest('[data-ctl]'), g = e.target.closest('[data-hw-gira]'), v = -Math.sign(e.deltaY || 0);
            if (!v || (!ctl && !g)) return;
            e.preventDefault();
            if (g) { mans.gira(g.dataset.hwGira, g.dataset.d === undefined ? null : Number(g.dataset.d), v); giraE(g, v); } else mana(ctl.dataset.ctl, lim(valorDe(ctl.dataset.ctl) + v * .02, 0, 1));
        }

        /** Tota la fila és el botó: la tria o la destria. La fletxa d'una llista, l'obre. Torna si ho ha fet. */
        function tocaFila(e) {
            if (!e.detail || e.target.closest('.dj-fila button,input')) return false;
            const f = e.target.closest('.dj-cap,.dj-fila'), c = f && vista[f.dataset.i];
            if (!c) return false;
            if (c.cap === undefined) {
                // Demanada des d'un plat, hi va, i la següent ja torna a triar
                if (desti >= 0) { posa(desti, c); desti = -1; if (motor) motor.plats.forEach(p => { p.tria = false; }); brut = true; }
                else if (f.querySelector('.dj-marca')) marca([c]); else return false;
                return true;
            }
            const xs = trobades(seccio(c.cap));
            if (!xs.length || e.clientX > f.getBoundingClientRect().right - 40) plega(c.cap); else marca(xs);
            return true;
        }

        function clica(e) {
            const tecla = e.detail === 0 && e.target.closest('[data-hw]');       // amb el teclat no hi ha dits
            if (tecla) { const d = tecla.dataset.d === undefined ? null : Number(tecla.dataset.d); premHW(tecla, d, true); premHW(tecla, d, false); return; }
            const c = e.target.closest('[data-cab]');
            if (c) { canviaDosi(); return; }
            if (tocaFila(e)) return;
            if (e.target.closest('.dj-gira')) { if (e.target.closest('[data-pot]')) Gira.gira(); return; }
            const b = e.target.closest('[data-dj-fes],[data-dj-lletra],[data-dj-posa],[data-dj-tria],[data-dj-obre],[data-dj-llista],[data-dj-lupa],[data-dj-tanca],[data-dj-surt],[data-dj-mesa],[data-dj-invers],[data-dj-copia],[data-dj-taules],[data-dj-carpeta],[data-dj-nom],[data-dj-nova],[data-dj-crea],[data-dj-desperta],[data-dj-marca],[data-dj-seccio],[data-dj-plega],[data-dj-ordre],[data-dj-comenca],[data-dj-gran],.dj-tots,.dj-disc.buit');
            if (!b || b.disabled) return;
            const x = b.dataset;
            if (x.llarg) { delete x.llarg; return; }      // ha estat un toc llarg: ja s'ha esborrat
            if (x.djSurt) { Gira.deixa(); surt(); }
            else if (x.djLletra) canviaLletra();
            else if (x.djLlista) { if (el.querySelector('#dj').classList.contains('tria')) vullComandaments(); else obreLlista(true); }
            else if (x.djLupa) { if (el.querySelector('#dj.tria')) vullComandaments(); else { obreLlista(true); camp.focus(); } }
            else if (x.djTanca) vullComandaments();
            else if (x.djTaules) obreTaules();
            else if (x.djCarpeta) obreCarpeta(x.djCarpeta);
            else if (x.djNom !== undefined) obreTitol(Number(x.djNom));
            else if (x.djNova) obreNova(el.querySelector('.dj-nova').hidden);
            else if (x.djCrea) creaNova();
            else if (x.djDesperta) obreMotor();
            else if (x.djMarca !== undefined) marca([vista[x.djMarca]]);
            else if (x.djSeccio !== undefined) marca(trobades(seccio(x.djSeccio)));
            else if (x.djPlega !== undefined) plega(x.djPlega);
            else if (b.classList.contains('dj-tots')) marca(totVisible(cataleg()));
            else if (x.djOrdre) { veuOrdre = !veuOrdre; el.querySelector('.dj-files').scrollTop = 0; pintaLlista(); }
            else if (x.djGran) { posaClasse(b, 'encen', el.querySelector('#dj').classList.toggle('gran')); midaLletra(); }
            else if (x.djComenca && autoPunxa()) motor.fes('auto', false);
            else if (x.djComenca) { obreLlista(false); el.querySelector('#dj').classList.remove('gran'); el.querySelector('.dj-gran').classList.remove('encen'); const m = faMotor(); m.engega().catch(() => toast(t().djNoLlegeix)); m.fes('auto', undefined); }
            else if (x.djMesa) { const f = el.querySelector('.dj-fitxa'); f.hidden = !f.hidden; pintaMesa(); }
            else if (x.djInvers) { mesa.inverteix(inversa(!inversa())); brut = true; pintaMesa(); }
            else if (x.djCopia) copia();
            else if (x.djPosa !== undefined) posa(Number(x.djPosa), vista[x.i]);
            else if (x.djTria !== undefined) {
                // Al plat des d'on s'ha obert la llista; si no, al que està lliure
                posa(desti >= 0 ? desti : lliure(), vista[x.djTria]);
            } else if (x.djObre !== undefined || x.djDisc !== undefined) obreLlista(true, Number(x.djObre ?? x.djDisc));
            else { const m = faMotor(); m.engega().catch(() => toast(t().djNoLlegeix)); m.fes(x.djFes, x.val === undefined ? undefined : Number(x.val)); }
        }

        /** Tecles, per a l'ordinador. */
        const TECLES = { a: 'a.play', s: 'a.cue', d: 'a.stop', f: 'a.magic', l: 'b.play', k: 'b.cue', j: 'b.stop', h: 'b.magic', ' ': 'automix' };
        function tecla(e) {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            const ordre = TECLES[e.key.toLowerCase()];
            const passa = { ArrowLeft: -.05, ArrowRight: .05 }[e.key];
            if (e.key === 'Escape') { if (!tancaTaules()) vullComandaments(); }
            else if (passa) mana('creuat', lim(valorDe('creuat') + passa, 0, 1));
            else if (ordre && !e.repeat) faMotor().fes(ordre);
            else return;
            e.preventDefault();
        }

        function mount(on) {
            if (el !== on) {
                el = on;
                if (!document.getElementById('dj-estil')) { const s = document.createElement('style'); s.id = 'dj-estil'; s.textContent = ESTIL + Aspecte.ESTIL + Cabina.ESTIL + Karaoke.ESTIL + Porta.ESTIL + Gira.ESTIL; document.head.appendChild(s); }
                el.addEventListener('pointerdown', baixa);
                el.addEventListener('pointermove', mou);
                for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(k, puja);
                root.addEventListener('blur', deixaPads);
                el.addEventListener('click', clica);
                el.addEventListener('focusout', e => { if (e.target.matches('.dj-titol')) acabaTitol(true); });
                el.addEventListener('keydown', e => { if (e.target.matches('.dj-titol') && !e.isComposing && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); acabaTitol(e.key === 'Enter'); } });
                el.addEventListener('wheel', rodeta, { passive: false });
                el.addEventListener('contextmenu', e => { if (!e.target.closest('input')) e.preventDefault(); });
                const caixa = () => el.querySelector('.dj-files').getBoundingClientRect();
                porta = Porta.creaPorta(el, {
                    canco: f => { const c = vista[f.dataset.i]; return c && !c.cap ? c : null; }, colors: COLORS, ocupat: () => Boolean(llistes && llistes.movent()),
                    plats: () => [0, 1].map(d => ({ r: el.querySelector(`:is(.hw-tros.plat,.dj-plat)[data-plat="${d}"]`).getBoundingClientRect(), disc: peca(d, '.dj-disc').getBoundingClientRect(), no: Boolean(motor && motor.estat(d).toca) })),
                    agafa: () => { if (document.activeElement === camp) camp.blur(); el.querySelector('#dj').classList.add('porta'); },
                    deixa: (d, c) => { el.querySelector('#dj').classList.remove('porta'); llistaBruta = true; if (d >= 0) posa(d, c).catch(() => {}); },
                });
                if (root.visualViewport) root.visualViewport.addEventListener('resize', () => { if (camp && el.querySelector('#dj.tria')) llocLlista(); });
                if (llistes) llistes.arrossega(el, {
                    // Canviant-la de lloc, si surt de la llista és que va cap a un plat
                    surt: (fila, x, y) => { const r = caixa(); return (x < r.left || x > r.right || y < r.top || y > r.bottom) && porta.comenca(fila, x, y); },
                    corre: () => el.querySelector('.dj-files'), ample: 660,
                    obre: id => { const k = clauOberta(id || 'soltes'); if (id) obertes.add(k); else obertes.delete(k); pintaLlista(); },
                    pinta: () => { canviaCataleg(); pintaLlista(); },
                });
                el.addEventListener('scroll', e => { if (e.target.matches && e.target.matches('.dj-files')) miraVista(); }, { passive: true, capture: true });
                munta();
                buscaMidi();
                if (carpeta) {
                    carpeta.escolta(canviaCataleg);
                    carpeta.recorda().then(hiEs => { if (hiEs) escolta(); }).catch(() => {});
                }
            }
            encaixaTaula();
            textos();
            brut = llistaBruta = true;
            engegaBucle();
            if (veuTriada === null && potSentir) preguntaVeu();
            if (taula) { if (motor) motor.engega().catch(() => {}); pintaMesa(); revisaSo(); }
            recarrega().then(() => { canviaCataleg(); orella.perdona(); escolta(); }).catch(() => {});
        }

        function textos() {
            if (!el) return;
            const x = t(), titol = (s, v) => el.querySelectorAll(s).forEach(b => { b.title = v; b.setAttribute('aria-label', v); });
            Gira.textos(el, x);
            pintaAra(Boolean(motor && motor.mesclant()));
            el.querySelectorAll('.dj-posa').forEach(p => { p.textContent = x.posa; });
            titol('.dj-surt', x.surt); titol('.dj-tanca', x.comandaments); titol('.dj-obre', x.cancons); titol('.dj-lupa', x.cerca); camp.setAttribute('aria-label', x.cerca); titol('.dj-gran', x.cancons); titol('.dj-skin', x.taules); titol('.dj-carpeta', x.carpeta); titol('.dj-auto', x.auto);
            titol('.dj-magic', x.magic); titol('.dj-bpm', x.tap); titol('.dj-punt', x.treu);
            if (llistes) { const y = llistes.textos(), camp = el.querySelector('.dj-nova input'); titol('.dj-mes', y.nova); camp.placeholder = y.nom; camp.setAttribute('aria-label', y.nom); const b = el.querySelector('[data-dj-crea]'); b.textContent = y.crea; b.setAttribute('aria-label', y.crea); }
            if (paraulesDosi()) { el.querySelector('.hw-cos')._mesurat = false; encaixaTaula(); }
            const obre = el.querySelector('.dj-obre');
            if (obre) obre.innerHTML = '♫<span>&nbsp;' + esc(x.cancons) + '</span>';
            llistaBruta = true;
        }

        if (taula && Mesa) obreMesa();

        return {
            mount, textos, tecla,
            /** Triar taula: el botó és a la capçalera de l'app. */
            taules: () => { if (el) obreTaules(); }, nomTaules: () => t().taules,
            /** S'ha canviat de pestanya. */
            fora() { if (porta) porta.atura(); deixaPads(); tancaTaules(); revisaSo(); },
            /** Ha arribat la portada d'una cançó que ja era al plat. */
            /** S'ha canviat el títol d'una cançó, aquí o a la Biblioteca: també a la que hi ha en un plat. */
            canviaNom(id, nou) { if (motor) for (const p of motor.plats) if (p.canco && p.canco.id === id) p.canco.titol = nou; canviaCataleg(); brut = true; if (el && motor) [0, 1].forEach(d => { const c = motor.plats[d].canco; if (c && c.id === id) peca(d, '.dj-nom b').textContent = nou; }); },
            portada(id, url = '') {
                if (!el) return;
                if (motor) [0, 1].forEach(d => { const c = motor.plats[d].canco; if (c && c.id === id) pintaPortada(d, c); });
                posaImatge(id, url && !/^blob:/.test(imatge(id)) ? url : imatge(id));
            },
            sona: () => sonava,
            calla() { if (motor && sonava) motor.fes('calla'); },
            /**
             * Sense pantalla (cotxe.js): AUTO, amb aquestes cançons i prou; cap, amb tota la Biblioteca. El que hi ha
             * marcat al mòbil no es toca. Si ja punxava, hi va amb una mescla. `primera`: per quina es comença (Biblioteca).
             */
            async punxa(ids, dosi, primera = '') {
                triades.clear();
                for (const id of ids) triades.add(id);
                posades.clear(); estilFet = plaFet = null;
                canviaCataleg();
                if ([0, 1, 2].includes(dosi)) cab.canviaDosi(dosi);
                const m = faMotor(), bones = new Set(primera ? [primera] : perTriar().map(c => c.id));
                // Als plats no hi ha d'esperar res que no sigui d'aquí
                if (!m.mesclant()) [0, 1].forEach(d => { const c = m.plats[d].canco; if (c && !m.estat(d).toca && !bones.has(c.id)) m.fes(LLETRA[d] + '.treu'); });
                obligada = primera;
                orella.perdona(); escolta(0);
                await m.engega();
                m.fes('auto', true);
                const ara = m.sona() ? m.plats[m.mana()].canco : null;
                if (ara && ara.id === primera) obligada = ''; else if (ara) m.fes('seguent');
            },
            dosi: () => cab.dosi, posaDosi(a) { if (![0, 1, 2].includes(a)) return; cab.canviaDosi(a); plaFet = null; assaja(); brut = true; },
            /** La porta de la mesa: les mateixes ordres que la pantalla. */
            fes: (ordre, v) => faMotor().fes(ordre, v),
            motor: () => motor,
            /** El so del DJ cap a un altre lloc (antena.js); `aLaSala`: si també sona aquí. */
            antena: async f => (f || motor ? { va: await faMotor().antena(f), hz: faMotor().hz } : { va: false }), aLaSala: si => { if (motor) motor.aLaSala(si); },
            /** Quina taula es veu, i canviar-la. */
            skin: () => skin, posaSkin, aparell,
        };
    }

    const api = { createUI, htmlComenca, ESTIL_AUTO, htmlBuida, senseRes, htmlHW, creaBucle, giraDisc, llegeixCanco, creaMemoria, triaSeguent, aCegues, filtra, TEXTOS };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJ = api;
})(typeof window !== 'undefined' ? window : globalThis);
