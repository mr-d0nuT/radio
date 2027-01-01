# L'app per a Windows, com la fa servir algú que la baixa. Fa servir les carpetes de debò de l'usuari: només per a una màquina de proves.
if (-not $env:GITHUB_ACTIONS) { throw 'Aquesta prova posa i treu l''app: nomes a la maquina de proves del GitHub' }
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$base = 'http://127.0.0.1:8765'; $fotos = Join-Path $PWD 'prova-windows'; New-Item -ItemType Directory -Force $fotos | Out-Null
$script:mal = 0
function Mira($que, $be, $detall = '') { if ($be) { "OK   $que $detall" } else { $script:mal++; "MAL  $que $detall" } }
function Foto($nom) {
    $r = [System.Windows.Forms.SystemInformation]::VirtualScreen; $b = New-Object System.Drawing.Bitmap $r.Width, $r.Height
    $g = [System.Drawing.Graphics]::FromImage($b); $g.CopyFromScreen($r.Location, [System.Drawing.Point]::Empty, $r.Size); $b.Save("$fotos\$nom.png"); $g.Dispose(); $b.Dispose()
}
function Viu { try { (Invoke-RestMethod "$base/health" -TimeoutSec 3).service -eq 'tracks-engine' } catch { $false } }
function Motor { (Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue).OwningProcess }
function Espera($s, [scriptblock]$fins) { $t = Get-Date; while (((Get-Date) - $t).TotalSeconds -lt $s) { if (& $fins) { return $true }; Start-Sleep -Milliseconds 500 }; $false }
function Obre-Cmd($carpeta) { $t = Get-Date; cmd /c "`"$carpeta\Radio.cmd`" < nul" | Out-Host; "$LASTEXITCODE $([int]((Get-Date) - $t).TotalSeconds)" }

# Com la descompressio de l'Explorador: carpeta amb accents i espais, i cada arxiu amb la marca d'Internet
$de = Join-Path $env:USERPROFILE "Downloads\Baixades i més"
Expand-Archive pc\build\Radio-Windows.zip $de
Get-ChildItem $de -Recurse -File | ForEach-Object { Set-Content -LiteralPath $_.FullName -Stream Zone.Identifier -Value "[ZoneTransfer]`r`nZoneId=3" }
$versio = (Get-Content pc\versio.json | ConvertFrom-Json).versio
$casa = "$env:LOCALAPPDATA\Radio"; $app = "$casa\app-$versio"

$r = Obre-Cmd "$de\Radio"
Mira 'Radio.cmd acaba be' ($LASTEXITCODE -eq 0) $r
Mira 'el motor respon' (Viu)
Mira 'copiada a LocalAppData' (Test-Path "$app\fet.txt")
Mira 'sense marca d''Internet' (-not (Get-ChildItem $app -Recurse -File | Where-Object { Get-Item -LiteralPath $_.FullName -Stream Zone.Identifier -ErrorAction SilentlyContinue }))
$sh = New-Object -ComObject WScript.Shell
foreach ($on in 'Desktop', 'Programs') {
    $f = Join-Path ([Environment]::GetFolderPath($on)) 'Radio.lnk'; $l = $sh.CreateShortcut($f)
    Mira "drecera $on" ((Test-Path $f) -and $l.TargetPath -eq "$app\node.exe" -and (Test-Path $l.IconLocation.Split(',')[0])) "$($l.TargetPath) $($l.Arguments)"
}
Mira 'la musica, a Musica\Soulseek' (Test-Path (Join-Path $env:USERPROFILE 'Music\Soulseek'))
$pagina = (Invoke-WebRequest "$base/" -UseBasicParsing).Content
Mira 'la pagina sap que es l''app de Windows' ($pagina -match ('__RADIO_PC__=\{"versio":"' + [Regex]::Escape($versio) + '"\}'))
Start-Sleep 12
Mira 'cap finestra negra' (-not (Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$casa*" -and $_.MainWindowHandle -ne 0 }))
$nav = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*--app=http://127.0.0.1:8765/*' }
Mira 'finestra del navegador' ([bool]$nav) (($nav | Select-Object -First 1).Name)
Mira 'la pagina s''hi ha connectat' ([bool](Get-NetTCPConnection -LocalPort 8765 -State Established -ErrorAction SilentlyContinue))
Foto '1-oberta'

# Si el motor cau, torna sol
$un = Motor; Stop-Process -Id $un -Force
Mira 'el motor torna si cau' (Espera 20 { (Motor) -and (Motor) -ne $un }) "$un -> $(Motor)"

# La drecera, amb tot en marxa
$abans = Motor; Start-Process (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Radio.lnk'); Start-Sleep 4
Mira 'la drecera reaprofita el motor' ((Motor) -eq $abans)

# El tauler de la carpeta: Enter la tria, Esc la deixa correr
$muda = ([Uri]"$app\motor\tracks-engine\muda.mjs").AbsoluteUri; $tria = Join-Path $env:USERPROFILE 'Música meva'; New-Item -ItemType Directory -Force $tria | Out-Null
foreach ($cas in @(@('{ENTER}', $tria), @('{ESC}', ''))) {
    $js = "import(process.env.MUDA).then(m => m.tauler('Tria on vols la Biblioteca «prova»', 'Aqui', process.env.TRIA)).then(x => require('fs').writeFileSync(process.env.SURT, JSON.stringify(x)), e => require('fs').writeFileSync(process.env.SURT, 'ERROR ' + e.message))"
    $env:MUDA = $muda; $env:TRIA = $tria; $env:SURT = "$env:RUNNER_TEMP\tauler.txt"; Remove-Item $env:SURT -ErrorAction SilentlyContinue
    Set-Content "$env:RUNNER_TEMP\tauler.cjs" $js -Encoding utf8
    $p = Start-Process "$app\node.exe" "`"$env:RUNNER_TEMP\tauler.cjs`"" -PassThru -WindowStyle Hidden
    Start-Sleep 8; Foto "2-tauler-$($cas[0].Trim('{}'))"
    [System.Windows.Forms.SendKeys]::SendWait($cas[0])
    $be = Espera 15 { Test-Path $env:SURT }; $surt = if ($be) { Get-Content $env:SURT -Raw -Encoding utf8 } else { '(no ha respost)' }
    Mira "tauler amb $($cas[0])" ($be -and $surt -notlike 'ERROR*' -and ($surt | ConvertFrom-Json) -eq $cas[1]) $surt
    if (-not $p.HasExited) { taskkill /T /F /PID $p.Id | Out-Null }
}

# Triar tot el disc D: no hi posa res a l'arrel, sino a D:\Soulseek
if (Test-Path 'D:\') {
    $js = @'
const fs = require('fs'), path = require('path'), os = require('os'), { EventEmitter } = require('events');
(async () => {
    const { creaMuda } = await import(process.env.MUDA), { StateStore } = await import(process.env.MUDA.replace('muda.mjs', 'state.mjs'));
    const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'muda-')), vella = path.join(casa, 'Music'), dades = path.join(casa, 'dades');
    fs.mkdirSync(vella); fs.mkdirSync(dades); fs.writeFileSync(path.join(vella, 'Cançó «ñ».mp3'), 'so');
    fs.writeFileSync(path.join(dades, 'config.json'), JSON.stringify({ apiToken: 'x', downloadDir: vella }));
    fs.writeFileSync(path.join(dades, 'library.json'), JSON.stringify([{ id: 'a', title: 'Cançó «ñ»', localPath: path.join(vella, 'Cançó «ñ».mp3') }]));
    const store = new StateStore(dades, { home: casa }), m = creaMuda({ store, engine: Object.assign(new EventEmitter(), { rescanShares() {} }), tria: async () => 'D:\\' });
    m.tria('ca'); while (['tria', 'va'].includes(m.estat().estat)) await new Promise(r => setTimeout(r, 50));
    fs.writeFileSync(process.env.SURT, m.estat().estat + ' ' + store.getLibrary().map(x => x.localPath + ' ' + fs.readFileSync(x.localPath, 'utf8')).join());
})();
'@
    Set-Content "$env:RUNNER_TEMP\disc.cjs" $js -Encoding utf8; Remove-Item $env:SURT -ErrorAction SilentlyContinue
    & "$app\node.exe" "$env:RUNNER_TEMP\disc.cjs"; $surt = Get-Content $env:SURT -Raw -Encoding utf8
    Mira 'el disc D: sencer' ($surt -like 'fet D:\Soulseek\*.mp3 so') $surt
}

# Una versio nova amb la vella en marxa: la fa plegar i n'ocupa el lloc
New-Item -ItemType Directory "$casa\app-0.9" | Out-Null
Set-Content "$de\Radio\app\motor\compilat.txt" 'una altra' -NoNewline
$abans = Motor; $r = Obre-Cmd "$de\Radio"
Mira 'la nova substitueix la vella en marxa' ((Viu) -and (Motor) -ne $abans -and (Get-Content "$app\fet.txt" -Raw) -eq 'una altra' -and -not (Test-Path "$casa\app-0.9")) $r

# Sense cap finestra, plega
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*127.0.0.1:8765*' -and $_.Name -in 'chrome.exe', 'msedge.exe' } | ForEach-Object { taskkill /T /F /PID $_.ProcessId 2>$null | Out-Null }
$t = Get-Date
Mira 'plega sola en tancar' (Espera 170 { -not (Motor) }) "$([int]((Get-Date) - $t).TotalSeconds) s"
Start-Sleep 2
Mira 'no queda res en marxa' (-not (Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$casa*" }))
'--- motor.log'; Get-Content "$env:USERPROFILE\.tracks-engine\motor.log" -ErrorAction SilentlyContinue
"`n$script:mal coses malament"; exit [Math]::Min($script:mal, 1)
