# McQueen: progetto di Computer Graphics 🚧

Applicazione 3D interattiva in **WebGL**, scritta in JavaScript e GLSL senza motori grafici, per l'esame di
**Computer Graphics** della laurea magistrale (Università di Bologna, A.A. 2025/2026).

> **Lavori in corso.** Il progetto è in sviluppo: qui sotto c'è quello che funziona oggi e quello che manca.

## Cosa c'è

- Un modello di Saetta McQueen, **diviso in Blender** in più mesh (carrozzeria, muso, fondo, pneumatico,
  cerchione, bullone) e caricato da file **OBJ**.
- Le quattro ruote sono istanze della stessa mesh, ognuna con i suoi **5 bulloni**.
- **Texture** su tutti i pezzi e illuminazione con una **luce direzionale** negli shader.
- **Telecamera in stile Blender**: orbita, pan e zoom con mouse, touchpad e rotella, in proiezione
  prospettica.
- **Pannello di controllo** (dat.GUI) per sollevare l'auto con il cric, far girare le ruote e spostare la
  luce.
- **Bulloni interattivi**: un clic svita o riavvita il singolo bullone, con animazione.
- **Cambio ruota**: un clic sul bullone centrale inquadra la ruota di fronte; svitati i suoi 5 bulloni, un clic
  sulla ruota la toglie e un altro la rimette.
- **Comandi da tastiera** per vista, cric, ruote e bulloni, elencati sullo schermo.
- **Touch**: un dito ruota la vista, due dita per zoom e spostamento, un tocco svita il bullone.

## Cosa manca

Il progetto deve arrivare a soddisfare tutte le richieste della [specifica](SPECIFICA.md):

- texture con una foto dell'autore;
- una tecnica di resa avanzata da attivare e disattivare dal menu, per esempio le ombre.

## Struttura

| Percorso | Contenuto |
|---|---|
| `index.html` | Pagina: canvas, pulsante e testo dei comandi |
| `style.css` | Stile della pagina: canvas, pulsante e testo dei comandi |
| `app.js` | Avvio: contesto WebGL, programma degli shader, caricamento della scena |
| `src/scene.js` | Caricamento di mesh e texture, stato della scena, pannello di controllo |
| `src/renderer.js` | Ciclo di rendering e matrici di trasformazione dei pezzi |
| `src/shaders.js` | Shader GLSL (vertex e fragment) |
| `src/camera.js` | Telecamera e input del puntatore |
| `src/collisioni.js` | Impedisce alla telecamera di entrare nell'auto |
| `src/input.js` | Tastiera, selezione di bulloni e ruote, aggiornamento delle animazioni |
| `lib/` | Librerie fornite dal corso (`webgl-utils`, `m4`, `glm_utils`, `dat.gui`) |
| `blender/` | File Blender, modelli OBJ esportati e texture |

## Avvio

Il browser non carica i file OBJ e le texture da `file://`, quindi serve un server locale:

```sh
python3 -m http.server
```

e poi si apre http://localhost:8000 in Chrome.

### Con Docker

```sh
docker compose up -d --build
```

e poi si apre http://localhost:8090. Le etichette in `compose.yaml` lo pubblicano anche sulla rete Tailscale
tramite [TSDProxy](https://github.com/almeidapaulopt/tsdproxy), con il nome `mcqueen`. Dopo una modifica al
codice si ripete lo stesso comando.
