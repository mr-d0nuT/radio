# Tracks Engine

Motor P2P **clean-room** para la red Soulseek escrito desde cero en **Node.js 24 sin dependencias externas**, diseñado para potenciar la pestaña **Tracks** de `mr-d0nuT/radio`.

## Por qué hace falta este proceso

Los navegadores (y GitHub Pages) no pueden abrir sockets TCP ni aceptar conexiones P2P entrantes. `tracks-engine` corre en tu Mac, NAS, Raspberry Pi o VPS y ofrece:

- Protocolo binario Soulseek propio (servidor, peer-init, `PierceFirewall`, transferencias `F`, zlib).
- **Ranking inteligente y deduplicación** de resultados por calidad (FLAC / 320 / V0), *slot* libre, cola y velocidad.
- **Reintento y *fallback* automático** al siguiente mejor peer si una transferencia falla o se corta.
- **Streaming HTTP con `Range` + CORS** (incluso durante la descarga) para reproducir directo en `Ràdio` con su ecualizador real y *cast* a Sonos/DLNA/Chromecast/AirPlay.
- **WebSocket en vivo** (RFC 6455 sin dependencias) para progreso de descargas, búsquedas, chat y amigos.
- **Compartir carpeta local** (indexador + subidas seguras confinadas a tus carpetas).
- Autenticación por **token** (`Authorization: Bearer <token>` o `?token=<token>` para `<audio>`).

## Arrancar

```bash
node tracks-engine/index.mjs --serve-radio
```

Al arrancar te mostrará:
- La **URL** del motor (por defecto `http://127.0.0.1:8765`, usa `--host 0.0.0.0` para acceder desde el móvil en tu WiFi o Tailscale).
- El **API Token** autogenerado (guardado en `~/.tracks-engine/config.json`, con permisos `0600`).

Pega ambos en la pestaña **Tracks → Ajustes** dentro de `Ràdio`, pon tu usuario/contraseña de Soulseek y pulsa **Conectar**.

## Variables de entorno opcionales

- `TRACKS_PORT` (default `8765`)
- `TRACKS_HOST` (default `127.0.0.1`)
- `TRACKS_TOKEN` (fija un token propio)
- `TRACKS_DATA_DIR` (default `~/.tracks-engine`)
- `TRACKS_DOWNLOAD_DIR` (default `~/.tracks-engine/downloads`)
