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
    const Motor = root.DJMotor || (typeof require !== 'undefined' ? require('./dj-motor.js') : null);

    const TEXTOS = {
        ca: { posa: 'Tria una cançó', cancons: 'Cançons', cerca: 'Cerca a la Biblioteca…', totes: 'Tota la Biblioteca', preferides: 'Preferides', buida: 'Encara no hi ha cap cançó baixada. Baixa\'n a Spotyseek i les tindràs aquí.', cap: 'Cap cançó amb aquest nom.', surt: 'Surt', auto: 'Encadena les cançons sola', ara: 'Mescla ara mateix amb la següent', sona: 'Aquest plat està sonant: atura\'l abans de canviar-li la cançó.', djNoLlegeix: 'No s\'ha pogut obrir aquesta cançó.', djLlarga: 'Massa llarga per a un plat (màxim, 20 minuts).', djSenseMes: 'No queden cançons per posar.', magic: 'Quadra la velocitat i el ritme amb l\'altre plat', tap: 'Pica el ritme amb el dit per corregir el BPM', treu: 'Mantén premut per esborrar', plat: 'Al plat ', mesaOk: 'Mesa connectada', mesaPermis: 'Digues que sí al permís que demana el telèfon.', mesaError: 'La mesa hi és, però no s\'ha pogut obrir. Desendolla-la i torna-la a endollar.', cascosSi: 'Als cascos sents el plat que triïs amb el botó dels cascos.', cascosNo: 'Aquest aparell només treu el so per la sala: els cascos de la mesa no podran preescoltar.', invers: 'Velocitat al revés', copia: 'Copia el diagnòstic', copiat: 'Copiat. Enganxa\'l on vulguis.' },
        es: { posa: 'Elige una canción', cancons: 'Canciones', cerca: 'Buscar en la Biblioteca…', totes: 'Toda la Biblioteca', preferides: 'Favoritas', buida: 'Aún no hay canciones descargadas. Descárgalas en Spotyseek y las tendrás aquí.', cap: 'Ninguna canción con ese nombre.', surt: 'Salir', auto: 'Encadena las canciones sola', ara: 'Mezcla ahora mismo con la siguiente', sona: 'Este plato está sonando: páralo antes de cambiarle la canción.', djNoLlegeix: 'No se ha podido abrir esta canción.', djLlarga: 'Demasiado larga para un plato (máximo, 20 minutos).', djSenseMes: 'No quedan canciones por poner.', magic: 'Cuadra la velocidad y el ritmo con el otro plato', tap: 'Marca el ritmo con el dedo para corregir el BPM', treu: 'Mantén pulsado para borrar', plat: 'Al plato ', mesaOk: 'Mesa conectada', mesaPermis: 'Di que sí al permiso que pide el teléfono.', mesaError: 'La mesa está, pero no se ha podido abrir. Desenchúfala y vuelve a enchufarla.', cascosSi: 'En los cascos oyes el plato que elijas con el botón de los cascos.', cascosNo: 'Este aparato solo saca el sonido por la sala: los cascos de la mesa no podrán preescuchar.', invers: 'Velocidad al revés', copia: 'Copiar el diagnóstico', copiat: 'Copiado. Pégalo donde quieras.' },
        en: { posa: 'Pick a song', cancons: 'Songs', cerca: 'Search the Library…', totes: 'Whole Library', preferides: 'Favourites', buida: 'No downloaded songs yet. Get some in Spotyseek and they will show up here.', cap: 'No song by that name.', surt: 'Exit', auto: 'Chain songs automatically', ara: 'Mix into the next song now', sona: 'This deck is playing: stop it before changing its song.', djNoLlegeix: 'This song could not be opened.', djLlarga: 'Too long for a deck (20 minutes at most).', djSenseMes: 'No songs left to play.', magic: 'Match speed and beat with the other deck', tap: 'Tap the beat to correct the BPM', treu: 'Hold to delete', plat: 'To deck ', mesaOk: 'Mixer connected', mesaPermis: 'Say yes to the permission your phone asks for.', mesaError: 'The mixer is there but could not be opened. Unplug it and plug it back in.', cascosSi: 'Your headphones play the deck you pick with the headphone button.', cascosNo: 'This device only sends sound to the main output: the mixer headphones cannot preview.', invers: 'Reverse tempo fader', copia: 'Copy diagnostics', copiat: 'Copied. Paste it anywhere.' },
        fr: { posa: 'Choisis un titre', cancons: 'Titres', cerca: 'Chercher dans la Bibliothèque…', totes: 'Toute la Bibliothèque', preferides: 'Favoris', buida: 'Aucun titre téléchargé. Télécharge-les dans Spotyseek et ils seront ici.', cap: 'Aucun titre à ce nom.', surt: 'Sortir', auto: 'Enchaîne les titres toute seule', ara: 'Mixer tout de suite avec le suivant', sona: 'Cette platine joue : arrête-la avant de changer de titre.', djNoLlegeix: 'Impossible d\'ouvrir ce titre.', djLlarga: 'Trop long pour une platine (20 minutes maximum).', djSenseMes: 'Plus aucun titre à jouer.', magic: 'Cale la vitesse et le rythme sur l\'autre platine', tap: 'Tape le rythme pour corriger le BPM', treu: 'Maintiens pour effacer', plat: 'Platine ', mesaOk: 'Table connectée', mesaPermis: 'Accepte l\'autorisation demandée par le téléphone.', mesaError: 'La table est là, mais impossible de l\'ouvrir. Débranche-la puis rebranche-la.', cascosSi: 'Au casque, tu entends la platine choisie avec le bouton casque.', cascosNo: 'Cet appareil n\'envoie le son que vers la salle : pas de préécoute au casque.', invers: 'Tempo inversé', copia: 'Copier le diagnostic', copiat: 'Copié. Colle-le où tu veux.' },
        it: { posa: 'Scegli un brano', cancons: 'Brani', cerca: 'Cerca nella Libreria…', totes: 'Tutta la Libreria', preferides: 'Preferiti', buida: 'Nessun brano scaricato. Scaricali in Spotyseek e li troverai qui.', cap: 'Nessun brano con questo nome.', surt: 'Esci', auto: 'Concatena i brani da sola', ara: 'Mixa subito con il prossimo', sona: 'Questo piatto sta suonando: fermalo prima di cambiare brano.', djNoLlegeix: 'Impossibile aprire questo brano.', djLlarga: 'Troppo lungo per un piatto (massimo 20 minuti).', djSenseMes: 'Non ci sono altri brani.', magic: 'Allinea velocità e ritmo con l\'altro piatto', tap: 'Batti il ritmo per correggere il BPM', treu: 'Tieni premuto per cancellare', plat: 'Sul piatto ', mesaOk: 'Console collegata', mesaPermis: 'Accetta il permesso richiesto dal telefono.', mesaError: 'La console c\'è, ma non si apre. Scollegala e ricollegala.', cascosSi: 'In cuffia senti il piatto che scegli con il tasto cuffia.', cascosNo: 'Questo dispositivo manda il suono solo alla sala: niente preascolto in cuffia.', invers: 'Tempo invertito', copia: 'Copia la diagnostica', copiat: 'Copiato. Incollalo dove vuoi.' },
        de: { posa: 'Titel wählen', cancons: 'Titel', cerca: 'In der Bibliothek suchen…', totes: 'Ganze Bibliothek', preferides: 'Favoriten', buida: 'Noch keine Titel geladen. Lade sie in Spotyseek, dann sind sie hier.', cap: 'Kein Titel mit diesem Namen.', surt: 'Beenden', auto: 'Titel automatisch aneinanderreihen', ara: 'Jetzt in den nächsten Titel mixen', sona: 'Dieses Deck spielt: erst stoppen, dann Titel wechseln.', djNoLlegeix: 'Dieser Titel lässt sich nicht öffnen.', djLlarga: 'Zu lang für ein Deck (höchstens 20 Minuten).', djSenseMes: 'Keine weiteren Titel.', magic: 'Tempo und Takt an das andere Deck anpassen', tap: 'Takt tippen, um den BPM zu korrigieren', treu: 'Zum Löschen gedrückt halten', plat: 'Auf Deck ', mesaOk: 'Mixer verbunden', mesaPermis: 'Erlaube den Zugriff, nach dem das Telefon fragt.', mesaError: 'Der Mixer ist da, lässt sich aber nicht öffnen. Zieh ihn ab und steck ihn wieder an.', cascosSi: 'Im Kopfhörer hörst du das Deck, das du mit der Kopfhörertaste wählst.', cascosNo: 'Dieses Gerät gibt nur den Hauptausgang aus: Vorhören im Kopfhörer geht nicht.', invers: 'Tempo umkehren', copia: 'Diagnose kopieren', copiat: 'Kopiert. Füge sie ein, wo du willst.' },
        zh: { posa: '选择歌曲', cancons: '歌曲', cerca: '搜索音乐库…', totes: '全部音乐库', preferides: '收藏', buida: '还没有已下载的歌曲。请在 Spotyseek 下载，之后会显示在这里。', cap: '没有这个名字的歌曲。', surt: '退出', auto: '自动连续混音', ara: '立即混入下一首', sona: '此唱盘正在播放：请先停止再换歌。', djNoLlegeix: '无法打开这首歌曲。', djLlarga: '歌曲太长（最长 20 分钟）。', djSenseMes: '没有更多歌曲了。', magic: '与另一唱盘同步速度和节拍', tap: '敲击节拍以修正 BPM', treu: '长按删除', plat: '唱盘 ', mesaOk: '控制器已连接', mesaPermis: '请允许手机请求的权限。', mesaError: '检测到控制器，但无法打开。请拔下后重新插入。', cascosSi: '耳机播放你用耳机按钮选择的唱盘。', cascosNo: '此设备只能输出主声道：控制器耳机无法预听。', invers: '速度推子反向', copia: '复制诊断信息', copiat: '已复制，可粘贴到任意位置。' },
        ja: { posa: '曲を選ぶ', cancons: '曲', cerca: 'ライブラリを検索…', totes: 'ライブラリ全体', preferides: 'お気に入り', buida: 'ダウンロード済みの曲がありません。Spotyseek でダウンロードするとここに表示されます。', cap: 'その名前の曲はありません。', surt: '終了', auto: '自動で曲をつなぐ', ara: '今すぐ次の曲へミックス', sona: 'このデッキは再生中です。停止してから曲を変えてください。', djNoLlegeix: 'この曲を開けませんでした。', djLlarga: '長すぎます（最大 20 分）。', djSenseMes: '次の曲がありません。', magic: 'もう一方のデッキにテンポと拍を合わせる', tap: '拍をタップして BPM を直す', treu: '長押しで削除', plat: 'デッキ ', mesaOk: 'ミキサー接続済み', mesaPermis: 'スマホが求める許可を承認してください。', mesaError: 'ミキサーを開けませんでした。抜いてからもう一度つないでください。', cascosSi: 'ヘッドホンボタンで選んだデッキがヘッドホンから聞こえます。', cascosNo: 'この端末はメイン出力のみです。ヘッドホンでの試聴はできません。', invers: 'テンポを逆にする', copia: '診断情報をコピー', copiat: 'コピーしました。好きな場所に貼り付けてください。' },
        ar: { posa: 'اختر أغنية', cancons: 'الأغاني', cerca: 'ابحث في المكتبة…', totes: 'كل المكتبة', preferides: 'المفضلة', buida: 'لا توجد أغانٍ محمّلة بعد. حمّلها من Spotyseek لتظهر هنا.', cap: 'لا توجد أغنية بهذا الاسم.', surt: 'خروج', auto: 'تشغيل الأغاني تباعًا تلقائيًا', ara: 'امزج الآن مع الأغنية التالية', sona: 'هذا القرص يعمل: أوقفه قبل تغيير الأغنية.', djNoLlegeix: 'تعذّر فتح هذه الأغنية.', djLlarga: 'طويلة جدًا (20 دقيقة كحد أقصى).', djSenseMes: 'لا توجد أغانٍ أخرى.', magic: 'طابق السرعة والإيقاع مع القرص الآخر', tap: 'انقر الإيقاع لتصحيح BPM', treu: 'اضغط مطولاً للحذف', plat: 'إلى القرص ', mesaOk: 'الطاولة متصلة', mesaPermis: 'وافق على الإذن الذي يطلبه الهاتف.', mesaError: 'الطاولة موجودة لكن تعذّر فتحها. افصلها ثم أعد توصيلها.', cascosSi: 'تسمع في السماعات القرص الذي تختاره بزر السماعات.', cascosNo: 'هذا الجهاز يخرج الصوت الرئيسي فقط: لا يمكن الاستماع المسبق بالسماعات.', invers: 'عكس السرعة', copia: 'نسخ التشخيص', copiat: 'تم النسخ. الصقه حيث تشاء.' },
    };

    const VOLTA = 1.8;                      // segons que dura una volta: 33⅓ rpm
    const COLORS = [[86, 196, 255], [255, 122, 92]];
    const PUNTS = ['#4ade80', '#fbbf24', '#c084fc', '#f472b6', '#60a5fa', '#f87171', '#22d3ee', '#fb923c'];
    const LLETRA = ['a', 'b'];
    const lim = (x, a, b) => Math.max(a, Math.min(b, x));
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const temps = s => { const x = Math.max(0, Math.floor(s)); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); };

    /** Què val cada control en repòs, i cap on va quan es talla de cop (botó dret). */
    const REPOS = { vol: 1, baix: .5, mig: .5, alt: .5, filtre: .5, eco: 0, pitch: 0, creuat: .5 };

    /**
     * La cançó que ve: la següent de la llista on som, saltant les que ja han sonat i
     * les que hi ha als plats. Quan han sonat totes, torna a començar.
     */
    function triaSeguent(llista, darrera, alsPlats, posades) {
        const lliures = llista.filter(c => !alsPlats.includes(c.id));
        if (!lliures.length) return null;
        if (lliures.every(c => posades.has(c.id))) posades.clear();
        const des = llista.findIndex(c => c.id === darrera) + 1;
        for (let i = 0; i < llista.length; i++) {
            const c = llista[(des + i) % llista.length];
            if (!alsPlats.includes(c.id) && !posades.has(c.id)) return c;
        }
        return null;
    }

    const net = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const filtra = (llista, q) => { const p = net(q).split(/\s+/).filter(Boolean); return p.length ? llista.filter(c => { const x = net(c.titol + ' ' + c.sub); return p.every(w => x.includes(w)); }) : llista; };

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
            <div class="dj-pads">${[1, 2, 4, 8].map(n => boto({ text: '↻' + n, titol: 'Loop ' + n, led, dades: o('bucle', n), classe: 'dj-bucle' })).join('')}${[0, 1, 2, 3].map(i => boto({ text: 'C' + (i + 1), titol: 'Hot cue ' + (i + 1), dades: o('punt', i), classe: 'dj-punt', estil: '--p:' + PUNTS[i] })).join('')}</div>
        </section>`;
    }

    const htmlCanal = d => { const p = LLETRA[d]; return `<div class="dj-canal dj-${p}"><div class="dj-rodes">${roda(p + '.alt', 'HIGH')}${roda(p + '.mig', 'MID')}${roda(p + '.baix', 'LOW')}${roda(p + '.filtre', 'FILTER')}${roda(p + '.eco', 'ECHO')}</div>${fader(p + '.vol', 'vert', 'VOLUME', '<em></em>')}</div>`; };

    const html = () => `<div id="dj" dir="ltr">
        <div class="dj-barra">
            ${boto({ ico: 'creu', titol: '', dades: { 'dj-surt': '1' }, classe: 'led-m dj-surt' })}
            ${boto({ text: '♫', led: 'or', dades: { 'dj-llista': '1' }, classe: 'led-m dj-obre' })}
            ${boto({ text: 'AUTOMIX NOW!', led: 'verd', dades: { 'dj-fes': 'automix' }, classe: 'led-m dj-ara' })}
            ${boto({ text: 'AUTO', led: 'verd', dades: { 'dj-fes': 'auto' }, classe: 'led-m dj-auto' })}
            ${boto({ text: 'S2', titol: 'Traktor Kontrol S2 MK3', led: 'blau', dades: { 'dj-mesa': '1' }, classe: 'led-m dj-mesa' })}
        </div>
        <div class="dj-ones"><canvas></canvas></div>
        ${htmlPlat(0)}
        <section class="dj-mescla"><div class="dj-canals">${htmlCanal(0)}${htmlCanal(1)}</div>${fader('creuat', 'horitz', 'CROSSFADER')}</section>
        ${htmlPlat(1)}
        <div class="dj-llista"><div class="dj-cerca"><select></select><input type="search" autocomplete="off" spellcheck="false">${boto({ ico: 'creu', titol: '', dades: { 'dj-tanca': '1' }, classe: 'led-m dj-tanca' })}</div><div class="dj-files"></div></div>
        <div class="dj-fitxa" hidden></div>
    </div>`;

    const ESTIL = `
#dj-panel{overflow:hidden}
#dj{--a:86,196,255;--b:255,122,92;position:relative;flex:1;min-width:0;min-height:0;display:grid;gap:6px;padding:6px max(8px,env(safe-area-inset-right)) calc(6px + env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));container-type:size;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#dj-panel:not(.hidden){display:flex}
#dj .dj-a{--c:var(--a)}#dj .dj-b{--c:var(--b)}
#dj .led-taronja{--led:255,122,92}
#dj button{touch-action:manipulation}
.dj-barra{grid-area:barra;display:flex;align-items:center;justify-content:center;gap:10px}
.dj-barra .dj-surt{margin-right:auto;display:none}
.dj-barra .dj-ara{min-width:150px;letter-spacing:.06em}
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
.dj-tot{position:relative;height:22px;border-radius:6px;overflow:hidden;background:rgba(0,0,0,.45);touch-action:none;cursor:pointer}
.dj-tot>i{position:absolute;top:0;bottom:0;left:0;width:2px;background:#fff;box-shadow:0 0 6px #fff;opacity:0}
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
.dj-cerca{display:flex;gap:6px}
.dj-cerca select,.dj-cerca input{min-width:0;flex:1;height:32px;border-radius:9px;padding:0 10px;font-size:13px;color:#fff;background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.14);outline:none}
.dj-cerca option{background:#18181b}
.dj-files{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,330px),1fr));gap:4px 8px;align-content:start;user-select:none}
.dj-fila{display:flex;align-items:center;gap:8px;min-width:0;padding:3px 5px;border-radius:9px;background:rgba(255,255,255,.05);content-visibility:auto;contain-intrinsic-size:auto 42px}
.dj-fila.posada{opacity:.6}
.dj-fila>div{flex:1;min-width:0;line-height:1.2;cursor:pointer}
.dj-fila b,.dj-fila small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dj-fila b{font-size:13px;font-weight:600}.dj-fila small{font-size:10.5px;color:rgba(255,255,255,.5)}
.dj-fila img,.dj-fila>s{width:34px;height:34px;flex:none;border-radius:7px;object-fit:cover;background:rgba(255,255,255,.08)}
.dj-fila .btn-led{flex:none}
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
  .dj-barra .dj-surt{display:inline-flex}
  .dj-barra::after{content:'';margin-left:auto;width:30px}
}
@media (max-width:500px){.dj-bpm b{font-size:15px}.dj-bpm{min-width:42px}.dj-nom b{font-size:12px}.dj-plat{padding:5px}}
@media (prefers-reduced-motion:reduce){.dj-disc.carrega::before{animation-duration:2.4s}}
`;

    /**
     * `ctx()`: l'AudioContext. `grups()`: [{ id, nom, items: [{ id, titol, sub }] }].
     * `url(id)`, `portada(id)`: d'on surten la cançó i la imatge. `onSona(bool)`: comença o para.
     */
    function createUI({ ctx, grups, recarrega = async () => {}, url, portada = async () => '', surt = () => {}, onSona = () => {}, lang = () => 'ca', toast = () => {}, memoria, taula = null, dorm = () => {}, mostra = () => {} }) {
        const t = () => TEXTOS[lang()] || TEXTOS.en;
        const mem = memoria || creaMemoria(root.localStorage);
        const posades = new Set();
        let el = null, motor = null, darrera = '', grup = 'totes', cerca = '', vista = [], brut = true, sonava = false, llistaBruta = true, bloqueig = null, desti = -1;
        const estatPlats = [{}, {}];                      // el que ja hi ha pintat

        const llistaGrup = () => { const g = grups(); return (g.find(x => x.id === grup) || g[0] || { items: [] }).items; };

        function faMotor() {
            if (motor) return motor;
            motor = Motor.creaMotor({
                ctx: ctx(), memoria: mem,
                llegeix: async c => { const r = await fetch(url(c.id)); if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); },
                seguent: () => {
                    const alsPlats = motor.plats.map(p => p.canco && p.canco.id).filter(Boolean);
                    const c = triaSeguent(llistaGrup(), darrera, alsPlats, posades);
                    if (c) { darrera = c.id; posades.add(c.id); }
                    return c;
                },
                onCanvi: () => { brut = true; sona(); },
            });
            return motor;
        }

        function sona() {
            if (!motor || motor.sona() === sonava) return;
            sonava = motor.sona();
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
            darrera = canco.id; posades.add(canco.id);
            llistaBruta = true;
            obreLlista(false);
            await m.carrega(d, canco);
        }

        // ------------------------------------------------------------- mesa
        let mesa = null, marcada = -1, feina = Promise.resolve(), quatre = false;
        const inversa = si => { try { if (si === undefined) return root.localStorage.getItem('radioDJinvers') === '1'; root.localStorage.setItem('radioDJinvers', si ? '1' : '0'); } catch {} return Boolean(si); };
        /** Amb la mesa endollada, el PITCH de la pantalla puja i baixa com el seu: amunt, més lent. */
        const sentit = () => (connectada() && !inversa() ? -1 : 1);
        const connectada = () => Boolean(mesa && mesa.info.estat === 'connectada');

        /**
         * Els cascos de la mesa volen quatre canals, i mentre són oberts la ràdio no hi podria
         * sonar: només es tenen mentre es punxa. Un canvi darrere l'altre, mai dos alhora.
         */
        function revisaSo() {
            if (!taula) return;
            feina = feina.then(async () => {
                const actiu = sonava || Boolean(el && visible()), vull = connectada() && mesa.info.canals >= 4 && actiu;
                taula.desperta({ on: sonava || (connectada() && actiu) }).catch(() => {});
                if (vull && !quatre) {
                    const m = faMotor();
                    await m.quatreCanals(mesa.bloc);
                    quatre = await mesa.so(m.hz);
                    if (!quatre) { await m.quatreCanals(null); mesa.info.canals = 2; }
                } else if (!vull && quatre) {
                    quatre = false;
                    mesa.soFora();
                    await motor.quatreCanals(null);
                }
                if (motor && !actiu) dorm();
                pintaMesa();
            }).catch(e => { if (mesa) mesa.info.detall = String(e && e.message || e); });
        }

        /** El giratori de la mesa tria a la llista; en prémer-lo, la cançó va al plat. */
        function mouLlista(que, v) {
            if (!el) return;
            const oberta = el.querySelector('.dj-llista').offsetWidth > 0;
            if (que === 'obre') { obreLlista(!el.querySelector('#dj').classList.contains('tria')); return; }
            if (que === 'posa' && oberta && vista[marcada]) { posa(v, vista[marcada]).catch(() => {}); return; }
            if (!oberta) obreLlista(true);
            if (!vista.length) return;
            marcada = que === 'posa' ? Math.max(0, marcada) : lim(marcada + v, 0, vista.length - 1);
            el.querySelectorAll('.dj-fila').forEach((f, i) => f.classList.toggle('ara', i === marcada));
            const fila = el.querySelector('.dj-fila.ara');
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
                        return { toca: e.toca, alCue: p.previ || (!e.toca && p.cue !== null && Math.abs(motor.pos(d) - p.cue) < .03), quadrat: motor.quadrat(d), slip: p.slip, reves: p.reves, punts: p.punts, bucle: e.bucle ? e.bucle.temps : 0, cascos: p.cascos, nivell: motor.nivell(d), carregada: Boolean(p.ondes) };
                    }),
                    auto: Boolean(motor && motor.taula.auto), mescla: Boolean(motor && motor.mesclant()), quantitza: !motor || motor.taula.quantitza,
                }),
                onEstat: () => { brut = true; pintaMesa(); revisaSo(); },
                onEntra: si => { if (si) { mostra(); toast(t().mesaOk + ': Traktor S2 MK3'); } },
            });
            mesa.inverteix(inversa());
        }

        function pintaMesa() {
            if (!el || !mesa) return;
            const { estat, canals, control } = mesa.info, hiEs = ['connectada', 'permis', 'senseperm', 'error'].includes(estat), f = el.querySelector('.dj-fitxa');
            el.querySelector('#dj').classList.toggle('amb-mesa', hiEs);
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

        const plat = d => el.querySelector(`[data-plat="${d}"]`);
        function obreLlista(si, d = -1) { desti = d; const x = el && el.querySelector('#dj'); if (!x) return; x.style.setProperty('--tria', `var(--${LLETRA[Math.max(0, d)]})`); x.classList.toggle('tria', si); if (motor) motor.plats.forEach((p, i) => { p.tria = si && i === d; }); if (si) pintaLlista(); }

        // ---------------------------------------------------------- pintar
        function pintaLlista() {
            llistaBruta = false;
            const g = grups(), sel = el.querySelector('.dj-cerca select'), files = el.querySelector('.dj-files');
            if (!g.some(x => x.id === grup)) grup = 'totes';
            const noms = { totes: t().totes, preferides: '♥ ' + t().preferides };
            sel.innerHTML = g.map(x => `<option value="${esc(x.id)}"${x.id === grup ? ' selected' : ''}>${esc(noms[x.id] || x.nom)} (${x.items.length})</option>`).join('');
            el.querySelector('.dj-cerca input').placeholder = t().cerca;
            const tot = llistaGrup();
            vista = filtra(tot, cerca);
            marcada = Math.min(marcada, vista.length - 1);
            files.innerHTML = vista.length ? vista.map((c, i) => {
                const bpm = (mem.llegeix(c.id) || {}).vist;
                return `<div class="dj-fila${posades.has(c.id) ? ' posada' : ''}${i === marcada ? ' ara' : ''}" data-i="${i}">${c.portada ? `<img src="${esc(c.portada)}" alt="" loading="lazy">` : '<s></s>'}<div data-dj-tria="${i}"><b>${esc(c.titol)}</b><small>${bpm ? Math.round(bpm) + ' BPM · ' : ''}${esc(c.sub)}</small></div>`
                    + [0, 1].map(d => boto({ text: 'AB'[d], titol: t().plat + 'AB'[d], led: d ? 'taronja' : 'blau', dades: { 'dj-posa': d, i }, classe: 'led-m', inactiu: Boolean(motor && motor.estat(d).toca) })).join('') + '</div>';
            }).join('') : `<div class="dj-avis">${esc(tot.length || cerca ? t().cap : t().buida)}</div>`;
        }

        async function pintaPortada(d, canco) {
            const img = plat(d).querySelector('.dj-vinil img'), lletra = plat(d).querySelector('.dj-vinil b');
            if (img.dataset.blob) URL.revokeObjectURL(img.dataset.blob);
            img.dataset.blob = ''; img.hidden = true;
            lletra.textContent = canco ? (canco.titol.trim()[0] || '♪').toUpperCase() : '';
            if (!canco) return;
            const u = await portada(canco.id).catch(() => '');
            if (!u || !motor.plats[d].canco || motor.plats[d].canco.id !== canco.id) return;
            img.onload = () => { img.hidden = false; };
            img.onerror = () => { img.hidden = true; };
            if (u.startsWith('blob:')) img.dataset.blob = u;
            img.src = u;
        }

        const posaClasse = (e, c, si) => { if (e.classList.contains(c) !== si) e.classList.toggle(c, si); };
        const valorDe = ordre => {
            const [q, k] = ordre.split('.');
            if (q === 'creuat') return motor ? motor.taula.creuat : .5;
            const d = LLETRA.indexOf(q);
            if (k === 'pitch') return motor ? lim(.5 + sentit() * (motor.estat(d).vel - 1) / Motor.MAX_PITCH / 2, 0, 1) : .5;
            return motor ? motor.plats[d][k] : REPOS[k];
        };

        function pintaControls() {
            brut = false;
            for (const c of el.querySelectorAll('[data-ctl]')) {
                const v = valorDe(c.dataset.ctl).toFixed(3);
                if (c.dataset.v !== v) { c.dataset.v = v; c.style.setProperty('--v', v); c.setAttribute('aria-valuenow', Math.round(v * 100)); }
            }
            posaClasse(el.querySelector('.dj-auto'), 'encen', Boolean(motor && motor.taula.auto));
            posaClasse(el.querySelector('.dj-ara'), 'viu', Boolean(motor && motor.mesclant()));
            if (!motor) return;
            for (const d of [0, 1]) {
                const p = motor.plats[d], e = motor.estat(d), x = plat(d), abans = estatPlats[d];
                const disc = x.querySelector('.dj-disc');
                posaClasse(disc, 'buit', !p.canco); posaClasse(disc, 'carrega', p.carregant); posaClasse(disc, 'sona', e.toca); posaClasse(disc, 'ma', e.ma);
                if (abans.canco !== p.canco) {
                    abans.canco = p.canco; abans.ondes = undefined; llistaBruta = true;
                    x.querySelector('.dj-nom b').textContent = p.canco ? p.canco.titol : '';
                    pintaPortada(d, p.canco);
                    disc.classList.remove('fora');
                    if (!p.canco) { x.querySelector('.dj-nom small').textContent = ''; x.querySelector('.dj-tot i').style.opacity = 0; x.querySelector('.dj-vinil').style.transform = ''; }
                }
                if (p.error) { toast(t()[p.error] || t().djNoLlegeix); p.error = ''; }
                if (abans.toca !== e.toca) {
                    abans.toca = e.toca; llistaBruta = true;
                    x.querySelector('[data-dj-fes$=".play"]').outerHTML = boto({ cristall: true, ico: e.toca ? 'pausa' : 'play', titol: e.toca ? 'Pause' : 'Play', dades: { 'dj-fes': LLETRA[d] + '.play' }, classe: e.toca ? 'viu' : '' });
                }
                posaClasse(x.querySelector('[data-dj-fes$=".cue"]'), 'encen', p.cue !== null);
                const altre = motor.estat(1 - d);
                posaClasse(x.querySelector('.dj-magic'), 'viu', e.toca && altre.toca && Math.abs(motor.bpmAra(d) - motor.bpmAra(1 - d)) < .05);
                for (const b of x.querySelectorAll('.dj-bucle')) posaClasse(b, 'viu', Boolean(e.bucle && e.bucle.temps === Number(b.dataset.val)));
                x.querySelectorAll('.dj-punt').forEach((b, i) => posaClasse(b, 'encen', p.punts[i] !== null));
                x.querySelector('.dj-bpm b').textContent = p.bpm ? motor.bpmAra(d).toFixed(1) : '–';
                const pct = (e.vel - 1) * 100;
                x.querySelector('.dj-bpm small').textContent = p.bpm ? (pct >= 0 ? '+' : '−') + Math.abs(pct).toFixed(1) + '%' : 'BPM';
                const clau = [p.cue, ...p.punts].join();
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
            const p = motor.plats[d], { g, w, h, dpr } = llenc(plat(d).querySelector('.dj-tot canvas')), n = p.ondes ? p.ondes.length / 3 : 0;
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
            p.punts.forEach((s, i) => marca(s, PUNTS[i]));
        }

        const SEGONS = 7;                                 // el que es veu de cada cançó
        /** Les dues ondes l'una contra l'altra: si els cops es toquen, van a temps. */
        function pintaOnes() {
            const { g, w, h, dpr } = llenc(el.querySelector('.dj-ones canvas')), mig = h / 2;
            g.clearRect(0, 0, w, h);
            for (const d of [0, 1]) {
                const p = motor.plats[d], e = motor.estat(d), dalt = d === 0, [r, v, b] = COLORS[d];
                if (!p.ondes) continue;
                const n = p.ondes.length / 3, vel = e.vel || 1, pps = w / SEGONS / vel, ara = motor.pos(d), x0 = w / 2 - ara * pps, pas = 2 * dpr;
                if (e.bucle) {
                    const sr = p.sr, a = x0 + e.bucle.a / sr * pps, z = x0 + e.bucle.b / sr * pps;
                    g.fillStyle = `rgba(${r},${v},${b},.22)`; g.fillRect(a, dalt ? 0 : mig, z - a, mig);
                }
                if (p.bpm) {
                    const per = 60 / p.bpm;
                    for (let k = Math.ceil((-x0 / pps - p.primer) / per); ; k++) {
                        const x = x0 + (p.primer + k * per) * pps;
                        if (x > w) break;
                        const u = ((k % 4) + 4) % 4 === 0;
                        g.fillStyle = u ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.22)';
                        g.fillRect(x, dalt ? 0 : mig, dpr, mig);
                    }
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
                p.punts.forEach((s, i) => marca(s, PUNTS[i]));
            }
            g.fillStyle = '#ffd600'; g.fillRect(w / 2 - dpr, 0, 2 * dpr, h);
            g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, mig, w, 1);
        }

        let fotograma = 0, signe = '';
        function bucle() {
            fotograma = 0;
            if (!el || !visible()) return;
            if (brut) pintaControls();
            if (llistaBruta) pintaLlista();
            if (mesa && !el.querySelector('.dj-fitxa').hidden) pintaMesa();
            if (motor) {
                let s = root.innerWidth + 'x' + root.innerHeight;
                for (const d of [0, 1]) {
                    const p = motor.plats[d], ara = p.ondes ? motor.pos(d) : 0, e = motor.estat(d), x = plat(d);
                    s += '|' + ara.toFixed(4) + (e.bucle ? e.bucle.temps : '') + e.vel + (p.canco || {}).id + p.cue + p.punts + p.bpm;
                    const n = e.toca ? motor.nivell(d) : 0, canal = el.querySelector(`[data-ctl="${LLETRA[d]}.vol"]`);
                    canal.style.setProperty('--n', n.toFixed(2));
                    if (!p.ondes) continue;
                    x.querySelector('.dj-vinil').style.transform = `rotate(${(ara / VOLTA * 360 % 360).toFixed(2)}deg)`;
                    const agulla = x.querySelector('.dj-tot i');
                    agulla.style.opacity = 1; agulla.style.left = (ara / p.durada * 100).toFixed(2) + '%';
                    const text = temps(ara) + '  −' + temps((p.durada - ara) / (e.vel || 1)) + (p.canco.sub ? ' · ' + p.canco.sub : ''), small = x.querySelector('.dj-nom small');
                    if (small.textContent !== text) small.textContent = text;
                }
                if (s !== signe) {
                    if (signe.split('|')[0] !== s.split('|')[0]) [0, 1].forEach(pintaSencera);
                    signe = s; pintaOnes();
                }
            }
            fotograma = requestAnimationFrame(bucle);
        }
        const visible = () => el.isConnected && el.offsetWidth > 0;
        const engegaBucle = () => { if (!fotograma) fotograma = requestAnimationFrame(bucle); };

        // ------------------------------------------------------------- dits
        const dits = new Map();                           // cada dit, el seu control: se'n poden moure uns quants alhora
        const mana = (ordre, v) => {
            const k = ordre.split('.').pop();
            return faMotor().fes(ordre, k === 'pitch' ? sentit() * (v * 2 - 1) : v);
        };
        const repos = ordre => { const k = ordre.split('.').pop(); return k === 'pitch' ? .5 : REPOS[k]; };
        let ultimToc = { ordre: '', quan: 0 };

        function baixa(e) {
            const ctl = e.target.closest('[data-ctl]'), disc = e.target.closest('[data-dj-disc]'), tot = e.target.closest('[data-dj-tot]'), ones = e.target.closest('.dj-ones'), punt = e.target.closest('.dj-punt');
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
                const llarg = tipus === 'roda' ? 150 : tipus === 'horitz' ? r.width - 26 : r.height - 20;
                let v0 = ara;
                if (tipus !== 'roda') {                   // tocar lluny del mànec hi va; a sobre, no salta
                    const aqui = lim(tipus === 'horitz' ? (e.clientX - r.left - 13) / llarg : 1 - (e.clientY - r.top - 10) / llarg, 0, 1);
                    if (Math.abs(aqui - ara) * llarg > 22) { v0 = aqui; mana(ordre, aqui); }
                }
                dits.set(e.pointerId, { tipus, ordre, v0, llarg, x: e.clientX, y: e.clientY });
            } else if (disc) {
                const d = Number(disc.dataset.djDisc);
                if (!motor || !motor.plats[d].canco) return;
                e.preventDefault();
                if (!motor.fes(LLETRA[d] + '.ma', true)) return;
                disc.setPointerCapture(e.pointerId);
                const r = disc.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
                dits.set(e.pointerId, { tipus: 'disc', d, disc, cx, cy, R: r.width / 2, a: Math.atan2(e.clientY - cy, e.clientX - cx), rastre: [] });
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
            if (x.tipus === 'roda' || x.tipus === 'vert') mana(x.ordre, lim(x.v0 + (x.y - e.clientY) / x.llarg, 0, 1));
            else if (x.tipus === 'horitz') mana(x.ordre, lim(x.v0 + (e.clientX - x.x) / x.llarg, 0, 1));
            else if (x.tipus === 'disc') {
                if (alaMa(x, e)) return;
                const a = Math.atan2(e.clientY - x.cy, e.clientX - x.cx);
                let g = a - x.a;
                if (g > Math.PI) g -= 2 * Math.PI; else if (g < -Math.PI) g += 2 * Math.PI;
                x.a = a;
                motor.fes(LLETRA[x.d] + '.gir', g / (2 * Math.PI) * VOLTA);
            } else if (x.tipus === 'ones') { motor.fes(LLETRA[x.d] + '.gir', (x.x - e.clientX) / x.pps); x.x = e.clientX; }
            else if (x.tipus === 'tot' && motor) motor.fes(LLETRA[x.d] + '.ves', lim((e.clientX - x.r.left) / x.r.width, 0, .999) * motor.plats[x.d].durada);
        }

        function puja(e) {
            const x = dits.get(e.pointerId);
            if (!x) return;
            dits.delete(e.pointerId);
            if (x.vol && e.type === 'pointerup') { llanca(x, e); return; }
            if (x.vol) torna(x);
            if (x.tipus === 'disc' || x.tipus === 'ones') motor.fes(LLETRA[x.d] + '.ma', false);
            else if (x.tipus === 'talla') mana(x.ordre, x.torna);
            else if (x.tipus === 'punt') clearTimeout(x.temps);
        }

        function clica(e) {
            const b = e.target.closest('[data-dj-fes],[data-dj-posa],[data-dj-tria],[data-dj-obre],[data-dj-llista],[data-dj-tanca],[data-dj-surt],[data-dj-mesa],[data-dj-invers],[data-dj-copia],.dj-disc.buit');
            if (!b || b.disabled) return;
            const x = b.dataset;
            if (x.llarg) { delete x.llarg; return; }      // ha estat un toc llarg: ja s'ha esborrat
            if (x.djSurt) surt();
            else if (x.djLlista) obreLlista(!el.querySelector('#dj').classList.contains('tria'));
            else if (x.djTanca) obreLlista(false);
            else if (x.djMesa) { const f = el.querySelector('.dj-fitxa'); f.hidden = !f.hidden; pintaMesa(); }
            else if (x.djInvers) { mesa.inverteix(inversa(!inversa())); brut = true; pintaMesa(); }
            else if (x.djCopia) copia();
            else if (x.djPosa !== undefined) posa(Number(x.djPosa), vista[x.i]);
            else if (x.djTria !== undefined) {
                // Al plat des d'on s'ha obert la llista; si no, al que està lliure
                const buit = d => !motor || !motor.plats[d].canco, para = d => !motor || !motor.estat(d).toca;
                posa(desti >= 0 ? desti : [0, 1].find(d => buit(d) && para(d)) ?? [0, 1].find(para) ?? 0, vista[x.djTria]);
            } else if (x.djObre !== undefined || x.djDisc !== undefined) obreLlista(true, Number(x.djObre ?? x.djDisc));
            else { const m = faMotor(); m.engega().catch(() => toast(t().djNoLlegeix)); m.fes(x.djFes, x.val === undefined ? undefined : Number(x.val)); }
        }

        /** Tecles, per a l'ordinador. */
        const TECLES = { a: 'a.play', s: 'a.cue', d: 'a.stop', f: 'a.magic', l: 'b.play', k: 'b.cue', j: 'b.stop', h: 'b.magic', ' ': 'automix' };
        function tecla(e) {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            const ordre = TECLES[e.key.toLowerCase()];
            const passa = { ArrowLeft: -.05, ArrowRight: .05 }[e.key];
            if (e.key === 'Escape') obreLlista(false);
            else if (passa) mana('creuat', lim(valorDe('creuat') + passa, 0, 1));
            else if (ordre && !e.repeat) faMotor().fes(ordre);
            else return;
            e.preventDefault();
        }

        function mount(on) {
            if (el !== on) {
                el = on;
                if (!document.getElementById('dj-estil')) { const s = document.createElement('style'); s.id = 'dj-estil'; s.textContent = ESTIL; document.head.appendChild(s); }
                el.innerHTML = html();
                el.addEventListener('pointerdown', baixa);
                el.addEventListener('pointermove', mou);
                for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, puja);
                el.addEventListener('click', clica);
                el.addEventListener('contextmenu', e => { if (!e.target.closest('input')) e.preventDefault(); });
                el.querySelector('.dj-cerca select').addEventListener('change', e => { grup = e.target.value; pintaLlista(); });
                el.querySelector('.dj-cerca input').addEventListener('input', e => { cerca = e.target.value; pintaLlista(); });
                for (const d of [0, 1]) plat(d).querySelector('.dj-disc').classList.add('buit');
            }
            textos();
            brut = llistaBruta = true;
            engegaBucle();
            if (taula) { if (motor) motor.engega().catch(() => {}); pintaMesa(); revisaSo(); }
            recarrega().then(() => { llistaBruta = true; }).catch(() => {});
        }

        function textos() {
            if (!el) return;
            const x = t(), titol = (s, v) => el.querySelectorAll(s).forEach(b => { b.title = v; b.setAttribute('aria-label', v); });
            el.querySelectorAll('.dj-posa').forEach(p => { p.textContent = x.posa; });
            titol('.dj-surt', x.surt); titol('.dj-tanca', x.surt); titol('.dj-obre', x.cancons); titol('.dj-ara', x.ara); titol('.dj-auto', x.auto);
            titol('.dj-magic', x.magic); titol('.dj-bpm', x.tap); titol('.dj-punt', x.treu);
            el.querySelector('.dj-obre').textContent = '♫ ' + x.cancons;
            llistaBruta = true;
        }

        if (taula && Mesa) obreMesa();

        return {
            mount, textos, tecla,
            /** S'ha canviat de pestanya. */
            fora: revisaSo,
            /** Ha arribat la portada d'una cançó que ja era al plat. */
            portada(id) { if (el && motor) [0, 1].forEach(d => { const c = motor.plats[d].canco; if (c && c.id === id) pintaPortada(d, c); }); llistaBruta = true; },
            sona: () => sonava,
            calla() { if (motor && sonava) motor.fes('calla'); },
            /** La porta de la mesa: les mateixes ordres que la pantalla. */
            fes: (ordre, v) => faMotor().fes(ordre, v),
            motor: () => motor,
        };
    }

    const api = { createUI, creaMemoria, triaSeguent, filtra, TEXTOS };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJ = api;
})(typeof window !== 'undefined' ? window : globalThis);
