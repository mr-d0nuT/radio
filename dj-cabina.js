/*
 * DJ, LA CABINA — què farà AUTO
 *
 * La intensitat i la mescla que ve, amb el compte enrere en compassos: amb la taula de sempre, una tira sota de tot;
 * amb una de debò, la intensitat és un mando seu i el que ve ho diu la pantalla (curt). L'estil no es tria:
 * surt de les cançons. Aquí només es pinta; qui decideix són dj-rutines.js i dj-pastis.js.
 */
(function (root) {
    'use strict';
    const Botons = root.Botons || (typeof require !== 'undefined' ? require('./botons.js') : null);

    const RUTINES = ['blend', 'doble', 'tasta', 'veu', 'redoble', 'talls', 'respir', 'capes', 'resposta', 'anada', 'eco', 'filtre', 'fons', 'sala', 'enrere', 'frena', 'fosa', 'flota', 'alhora', 'bandes', 'escalada', 'engany', 'quequeig', 'scratch', 'falsa', 'rentat', 'tons', 'suspens', 'clava', 'malabars', 'traspas', 'paraula'];
    const DITS = ['precis', 'club', 'festival', 'intensitat', 've', 'en', 'compas', 'compassos', 'ara', 'espera', 'lliguen', 'noLliguen', 'pont'];
    const CRU = {
        ca: ['PRECÍS|CLUB|FESTIVAL|Tempo i estil de mescla|A continuació|en|compàs|compassos|Mesclant|Buscant el moment…|els tons lliguen|els tons no lliguen|pont entre gèneres',
            'mescla llarga|dos temes alhora|un tast abans de caure|la veu a sobre del ritme|redoble|talls de fader|respir i caiguda|capes|pregunta i resposta|anada i tornada|sortida amb eco|sortida amb filtre|de fons|sortida amb reverberació|rebobinat|frenada|fosa|la melodia flota a sobre del ritme nou|doble caiguda|relleu per bandes|escalada|falsa caiguda|la veu encallada|scratch|puja l\'una i cau l\'altra|es dissol i cau|una nota tocada amb els pads|silenci i caiguda|tall en sec|malabars de ritmes|traspàs de la frase|la mateixa paraula'],
        es: ['PRECISO|CLUB|FESTIVAL|Tempo y estilo de mezcla|A continuación|en|compás|compases|Mezclando|Buscando el momento…|los tonos encajan|los tonos no encajan|puente entre géneros',
            'mezcla larga|dos temas a la vez|un adelanto antes de caer|la voz sobre el ritmo|redoble|cortes de fader|respiro y caída|capas|pregunta y respuesta|ida y vuelta|salida con eco|salida con filtro|de fondo|salida con reverberación|rebobinado|frenada|fundido|la melodía flota sobre el ritmo nuevo|doble caída|relevo por bandas|escalada|falsa caída|la voz atascada|scratch|sube uno y cae el otro|se disuelve y cae|una nota tocada con los pads|silencio y caída|corte en seco|malabares de ritmos|traspaso de la frase|la misma palabra'],
        en: ['PRECISE|CLUB|FESTIVAL|Tempo and mixing style|Up next|in|bar|bars|Mixing|Finding the moment…|keys match|keys clash|bridge between genres',
            'long blend|two tracks at once|a tease before the drop|vocal over the beat|loop roll|fader cuts|breakdown and drop|layers|call and response|there and back|echo out|filter out|in the background|reverb out|backspin|brake|fade|melody floats over the new beat|double drop|band-by-band swap|climb|fake drop|vocal stutter|scratch|one builds, the other drops|washout and drop|tone play on the pads|silence, then drop|hard cut|beat juggling|phrase hand-off|the shared word'],
        fr: ['PRÉCIS|CLUB|FESTIVAL|Tempo et style de mix|Ensuite|dans|mesure|mesures|Mix en cours|Recherche du bon moment…|les tonalités s\'accordent|les tonalités jurent|pont entre genres',
            'mix long|deux titres à la fois|un avant-goût avant le drop|la voix sur le rythme|roulement|coupes au fader|respiration et drop|couches|question-réponse|aller-retour|sortie en écho|sortie au filtre|en fond|sortie en réverb|rembobinage|freinage|fondu|la mélodie flotte sur le nouveau rythme|double drop|relais par bandes|montée|faux drop|voix hachée|scratch|l\'un monte, l\'autre tombe|se dissout et tombe|une note jouée aux pads|silence, puis drop|coupe franche|jonglage de rythmes|relais de la phrase|le mot partagé'],
        it: ['PRECISO|CLUB|FESTIVAL|Tempo e stile di mix|A seguire|tra|battuta|battute|Mixando|Cerco il momento…|le tonalità legano|le tonalità non legano|ponte tra generi',
            'mix lungo|due brani insieme|un assaggio prima del drop|la voce sul ritmo|rullata|tagli di fader|respiro e drop|strati|domanda e risposta|andata e ritorno|uscita con eco|uscita con filtro|di sottofondo|uscita con riverbero|riavvolgimento|frenata|dissolvenza|la melodia fluttua sul nuovo ritmo|doppio drop|passaggio per bande|scalata|falso drop|voce balbettante|scratch|uno sale, l\'altro cade|si dissolve e cade|una nota suonata sui pad|silenzio e caduta|taglio netto|giocoleria di ritmi|passaggio della frase|la stessa parola'],
        de: ['PRÄZISE|CLUB|FESTIVAL|Tempo und Mix-Stil|Als Nächstes|in|Takt|Takten|Mixt gerade|Sucht den Moment…|Tonarten passen|Tonarten passen nicht|Brücke zwischen Genres',
            'langer Übergang|zwei Titel zugleich|Vorgeschmack vor dem Drop|Stimme über dem Beat|Loop-Wirbel|Fader-Cuts|Break und Drop|Schichten|Frage und Antwort|hin und zurück|Ausstieg mit Echo|Ausstieg mit Filter|im Hintergrund|Ausstieg mit Hall|Rückspulen|Bremse|Blende|Melodie schwebt über dem neuen Beat|Doppel-Drop|Wechsel Band für Band|Anstieg|falscher Drop|stotternde Stimme|Scratch|einer steigt, der andere droppt|Washout und Drop|ein Ton auf den Pads gespielt|Stille, dann Drop|harter Schnitt|Beat Juggling|Phrasenübergabe|dasselbe Wort'],
        zh: ['精准|俱乐部|音乐节|速度与混音风格|下一首|还有|小节|小节|正在混音|正在寻找时机…|调性相合|调性冲突|曲风过渡',
            '长混音|两首同时|落点前的预告|人声叠加节奏|循环滚奏|推子切换|留白与落点|分层|一问一答|来回切换|回声退出|滤波退出|作为背景|混响退出|倒带|刹车|淡出|旋律漂浮在新节奏上|双重落点|逐频段交接|音高攀升|假落点|人声切碎|搓碟|一首铺垫另一首落下|洗声后落点|用打击垫演奏一个音|静默后落下|硬切|节拍杂耍|乐句交接|同一个词'],
        ja: ['正確|クラブ|フェス|テンポとミックスのスタイル|次の曲|あと|小節|小節|ミックス中|タイミングを探しています…|キーが合う|キーが合わない|ジャンルの橋渡し',
            'ロングミックス|2曲同時|ドロップ前のチラ見せ|ビートに声を重ねる|ループロール|フェーダーカット|ブレイクからドロップ|レイヤー|コール＆レスポンス|行って戻る|エコーで抜ける|フィルターで抜ける|背景に残す|リバーブで抜ける|バックスピン|ブレーキ|フェード|新しいビートに旋律を浮かべる|ダブルドロップ|帯域ごとの受け渡し|ピッチ上昇|フェイクドロップ|声の連打|スクラッチ|片方が上げてもう片方が落とす|ウォッシュアウトからドロップ|パッドで一音を演奏|無音からドロップ|ハードカット|ビートジャグリング|フレーズの受け渡し|同じ言葉'],
        ar: ['دقيق|نادٍ|مهرجان|السرعة وأسلوب المزج|التالي|بعد|مازورة|مازورات|يمزج الآن|يبحث عن اللحظة…|المقامات منسجمة|المقامات متعارضة|جسر بين الأنواع',
            'مزج طويل|أغنيتان معًا|لمحة قبل الهبوط|الصوت فوق الإيقاع|تكرار متسارع|قطع بالفيدر|تنفّس ثم هبوط|طبقات|سؤال وجواب|ذهاب وعودة|خروج بالصدى|خروج بالفلتر|في الخلفية|خروج بالارتداد|إرجاع سريع|كبح|تلاشٍ|اللحن يطفو فوق الإيقاع الجديد|هبوط مزدوج|تسليم نطاقًا بعد نطاق|تصاعد|هبوط كاذب|صوت متقطّع|سكراتش|واحدة تصعد والأخرى تهبط|يذوب ثم يهبط|نغمة تُعزف على الباد|صمت ثم هبوط|قطع حاد|تلاعب بالإيقاع|تسليم الجملة|الكلمة نفسها'],
    };
    const TEXTOS = Object.fromEntries(Object.entries(CRU).map(([l, [dits, noms]]) => [l, { ...Object.fromEntries(dits.split('|').map((x, i) => [DITS[i], x])), rutines: Object.fromEntries(noms.split('|').map((x, i) => [RUTINES[i], x])) }]));
    const DOSIS = ['precis', 'club', 'festival'];
    /** La intensitat, i recordar-la. */
    function creaEstat(ls, clau = 'radioDJcabina') {
        let dosi = 1;
        try { const x = JSON.parse(ls.getItem(clau)) || {}; if ([0, 1, 2].includes(x.dosi)) dosi = x.dosi; } catch {}
        return { get dosi() { return dosi; }, canviaDosi(a = (dosi + 1) % 3) { dosi = a; try { ls.setItem(clau, JSON.stringify({ dosi })); } catch {} } };
    }

    const html = () => `<div class="dj-cabina">${Botons.html({ text: '—', led: 'or', dades: { cab: 'dosi' }, classe: 'led-m cab-dosi' })}<div class="cab-ve" dir="auto"><b></b><small></small><i></i></div></div>`;
    const ESTIL = `
#dj-panel:not(.hidden){position:relative;display:flex;flex-direction:column}#dj-panel>#dj:not(.hw){padding-bottom:6px}
.dj-cabina{flex:none;order:9;display:flex;align-items:stretch;gap:6px;height:34px;padding:0 max(8px,env(safe-area-inset-right)) calc(4px + env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));box-sizing:content-box;user-select:none;-webkit-user-select:none}
.dj-cabina .btn-led{flex:none;height:100%;min-height:0;padding:0 10px;font-size:11px}
.dj-cabina .cab-dosi{min-width:76px}
.cab-ve{position:relative;flex:1;min-width:0;overflow:hidden;display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:1fr 1fr;align-items:center;column-gap:8px;padding:1px 10px;border-radius:9px;text-align:start;color:#fff;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12)}
.cab-ve b,.cab-ve small{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.25}
.cab-ve b{font-size:12px;font-weight:700}.cab-ve small{grid-row:2;font-size:10px;color:rgba(255,255,255,.65)}
.cab-ve small:empty{display:none}.cab-ve b:has(+small:empty){grid-row:1/3}
.cab-ve i{grid-column:2;grid-row:1/3;font-style:normal;font-variant-numeric:tabular-nums;font-weight:800;font-size:17px;color:#ffd600}
.cab-ve.buida{visibility:hidden}
.cab-ve.ara{border-color:#4ade80}.cab-ve.ara i{color:#4ade80}
`;

    const pct = v => (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(1) + ' %';
    /** Per què: el tempo, els tons i si fa de pont. */
    const perque = (t, p) => [p.bpm ? Math.round(p.bpm) + ' BPM' : '', p.tempo === null || p.tempo === undefined ? '' : pct(p.tempo), t[p.lliguen ? 'lliguen' : 'noLliguen'], p.pont ? t.pont : ''].filter(Boolean).join(' · ');

    /** El que diu la tira. `p`: motor.proxima(). Si no sona res, no diu res. */
    function diu(t, p, sona = true) {
        if (!p) return { b: sona ? t.espera : '', small: '', i: '', ara: false };
        const b = p.a || '—';
        if (!p.rutina) return { b, small: t.espera, i: '', ara: false };
        return { b, small: (p.ara ? t.ara + ': ' : '') + (t.rutines[p.rutina] || p.rutina) + ' · ' + perque(t, p), i: p.compassos > 0 ? String(p.compassos) : '', ara: p.ara };
    }

    /** El mateix en una ratlla, per a la pantalla d'una taula: quan entra i com. `estret`: només el nombre. Si no hi ha res previst, null. */
    function curt(t, p, estret = false) {
        if (!p) return null;
        const x = diu(t, p), com = p.rutina ? t.rutines[p.rutina] || p.rutina : t.espera, n = p.rutina && !p.ara ? p.compassos : 0;
        const quan = p.ara && !estret ? t.ara + ' · ' : n > 0 ? (estret ? n + ' ▸ ' : `${t.en} ${n} ${t[n === 1 ? 'compas' : 'compassos']} · `) : '';
        return { text: quan + com, titol: `${t.ve}: ${x.b}. ${x.small}`, ara: Boolean(p.ara), ...(p.ara && { gran: com }) };
    }

    /** Quants «em» fa la ratlla més llarga d'un text en negreta si es parteix tan igualat com es pot en una, dues i tres ratlles. */
    function mides(text) {
        const ample = s => [...s].reduce((n, c) => n + (/[\u2e80-\uffef]/.test(c) ? 1.04 : /[A-ZÀ-Þ]/.test(c) ? .74 : /[mwMW]/.test(c) ? .92 : c === ' ' ? .25 : /[iljtfrI'’íì]/.test(c) ? .38 : .6), 0);
        const oriental = /[\u2e80-\uffef]/.test(text), trossos = oriental ? [...text] : text.split(' '), junta = xs => ample(xs.join(oriental ? '' : ' '));
        const millor = (xs, n) => {
            let m = junta(xs);
            if (n > 1) for (let i = 1; i < xs.length; i++) m = Math.min(m, Math.max(junta(xs.slice(0, i)), millor(xs.slice(i), n - 1)));
            return m;
        };
        return [1, 2, 3].map(n => millor(trossos, n));
    }

    /**
     * El compte enrere que surt dins d'AUTO: els mateixos compassos que diu la pantalla. `fase` diu com s'encén:
     * lluny, prop (8), ja (4) i ultim, on la corona s'apaga cop a cop. Quan l'altra ja ha caigut i encara es mescla, MIX.
     */
    function compte(p) {
        if (!p || !p.rutina || !Number.isFinite(p.cops)) return null;
        if (p.cops <= 0) return p.ara ? { text: 'MIX', fase: 'mix', cops: 0 } : null;
        const n = Math.ceil(p.cops / 4);
        return { text: String(n), fase: n > 8 ? 'lluny' : n > 4 ? 'prop' : n > 1 ? 'ja' : 'ultim', cops: Math.ceil(p.cops) };
    }

    const api = { TEXTOS, RUTINES, DOSIS, creaEstat, html, ESTIL, diu, curt, mides, compte };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJCabina = api;
})(typeof window !== 'undefined' ? window : globalThis);
