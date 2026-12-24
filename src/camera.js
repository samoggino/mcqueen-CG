"use strict";

// --- TELECAMERA (stile Blender adattato per Web) ---
var cameraTheta = 0.5;      // angolo orizzontale (radians)
var cameraPhi = 0.8;        // angolo verticale (radians)
var cameraRadius = 15;      // distanza dal target
var cameraTarget = [0, 0, 0]; // punto guardato

// Riporta la telecamera alla vista iniziale
function resetCamera() {
    cameraTheta = 0.5;
    cameraPhi = 0.8;
    cameraRadius = 15;
    cameraTarget = [0, 0, 0];
}

// Stato interno per il dragging
var _camState = null;       // 'orbit', 'pan' o null

// Restituisce la posizione della telecamera nello spazio 3D
function getCameraPosition() {
    return [
        cameraTarget[0] + Math.sin(cameraTheta) * Math.sin(cameraPhi) * cameraRadius,
        cameraTarget[1] + Math.cos(cameraPhi) * cameraRadius,
        cameraTarget[2] + Math.cos(cameraTheta) * Math.sin(cameraPhi) * cameraRadius
    ];
}

// Calcola la viewProjectionMatrix (proiezione * vista)
function getViewProjectionMatrix(gl) {
    var fov = 60 * Math.PI / 180;
    var aspect = gl.canvas.clientWidth / gl.canvas.clientHeight;
    // Piano near vicino, cosi' lo zoom ravvicinato non taglia la carrozzeria
    var projectionMatrix = m4.perspective(fov, aspect, 0.1, 200);

    var cameraPosition = getCameraPosition();
    var cameraMatrix = m4.lookAt(cameraPosition, cameraTarget, [0, 1, 0]);
    var viewMatrix = m4.inverse(cameraMatrix);

    return m4.multiply(projectionMatrix, viewMatrix);
}

// Puntatori (mouse o dita) attualmente appoggiati, con la loro ultima posizione
var _puntatori = new Map();
var _gestoMultiplo = false;   // true se il gesto in corso ha usato almeno due dita

// Sposta il punto guardato lungo gli assi dello schermo
function panCamera(deltaX, deltaY) {
    var factor = cameraRadius * 0.002;
    var forward = [
        Math.sin(cameraTheta) * Math.sin(cameraPhi),
        Math.cos(cameraPhi),
        Math.cos(cameraTheta) * Math.sin(cameraPhi)
    ];
    var right = Normalize(Cross(forward, [0, 1, 0]));
    var up = Cross(right, forward);
    cameraTarget[0] += (right[0] * deltaX + up[0] * deltaY) * factor;
    cameraTarget[1] += (right[1] * deltaX + up[1] * deltaY) * factor;
    cameraTarget[2] += (right[2] * deltaX + up[2] * deltaY) * factor;
}

// Punto medio tra le due dita e loro distanza
function misuraDita() {
    var dita = Array.from(_puntatori.values());
    var dx = dita[1].x - dita[0].x, dy = dita[1].y - dita[0].y;
    return {
        x: (dita[0].x + dita[1].x) / 2,
        y: (dita[0].y + dita[1].y) / 2,
        distanza: Math.max(1, Math.sqrt(dx * dx + dy * dy))
    };
}

// Inizializza gli event listener del puntatore sulla canvas.
// Gli eventi pointer valgono sia per il mouse sia per il touch: ogni dito ha il suo pointerId.
//  - mouse o un dito: orbita (con Shift: pan)
//  - due dita: pinch per lo zoom, spostamento parallelo per il pan
function setupCameraInput(canvas) {

    canvas.addEventListener('pointerdown', function (e) {
        // Accetta sia il Click Sinistro (0) che il Click Centrale (1) per supportare il touchpad
        if (e.button !== 0 && e.button !== 1) return;
        e.preventDefault();

        // Continua a ricevere gli eventi anche se il puntatore esce dal canvas durante il drag
        canvas.setPointerCapture(e.pointerId);

        _puntatori.set(e.pointerId, { x: e.clientX, y: e.clientY });
        _gestoMultiplo = _puntatori.size > 1;
        _camState = e.shiftKey ? 'pan' : 'orbit';
    });

    // pointercancel arriva quando il sistema interrompe il tocco (es. una notifica)
    function rilascia(e) {
        _puntatori.delete(e.pointerId);
        if (_puntatori.size === 0) _camState = null;
    }
    canvas.addEventListener('pointerup', rilascia);
    canvas.addEventListener('pointercancel', rilascia);

    canvas.addEventListener('pointermove', function (e) {
        var p = _puntatori.get(e.pointerId);
        if (!p) return; // Se non stiamo trascinando, ignora il movimento

        if (_puntatori.size === 2) {
            var prima = misuraDita();
            p.x = e.clientX;
            p.y = e.clientY;
            var dopo = misuraDita();
            // Dita che si allontanano: la telecamera si avvicina in proporzione
            cameraRadius = Math.max(1, Math.min(100, cameraRadius * prima.distanza / dopo.distanza));
            panCamera(dopo.x - prima.x, dopo.y - prima.y);
            return;
        }

        var deltaX = e.clientX - p.x;
        var deltaY = e.clientY - p.y;
        p.x = e.clientX;
        p.y = e.clientY;
        if (_puntatori.size > 2) return;

        if (_camState === 'orbit') {
            cameraTheta -= deltaX * 0.005;
            cameraPhi = Math.max(0.1, Math.min(Math.PI - 0.1, cameraPhi - deltaY * 0.005));
        } else if (_camState === 'pan') {
            panCamera(deltaX, deltaY);
        }
    });

    // Lo zoom funziona nativamente con lo scorrimento a due dita dei touchpad moderni
    canvas.addEventListener('wheel', function (e) {
        e.preventDefault();
        cameraRadius *= (1 + e.deltaY * 0.001);
        cameraRadius = Math.max(1, Math.min(100, cameraRadius));
    });

    // Evita l'apertura del menu contestuale se si usano click alternativi
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
}