"use strict";

// --- STATO DELLA SCENA ---
var meshCarrozzeria = null, textureCarrozzeria = null;
var meshOcchi = null, textureOcchi = null;
var meshMuso = null;                          // usa la texture della carrozzeria
var meshFondo = null, textureFondo = null;

// Parti senza texture della carrozzeria: elenco di { mesh, colore }, con il colore Kd del file MTL
var partiColorate = [];
var textureBianca = null;

// Componenti della ruota sdoppiate + Bullone singolo
var meshRuotaGomma = null, textureRuotaGomma = null;
var meshRuotaCerchio = null, textureRuotaCerchio = null;
var meshBullone = null, textureBullone = null;

// Contatore degli asset caricati (7 in totale)
var _assetsLoaded = 0;

var settings = {
    sollevaCric: 0.0,
    ruotaGomme: 0.0,
    ruoteInMoto: false,
    luceX: 1.0,
    luceY: 2.0,
    luceZ: 1.5
};

// --- POSIZIONE DELLE RUOTE ---
// Centri dei passaruota, presi dal modello originale (mcforepxort1.obj).
// La ruota esportata da Blender ha il lato esterno verso -X, giusto per il lato destro.
// A sinistra va girata di 180 gradi attorno a Y, cosi' cerchione e bulloni guardano verso l'esterno.
var ruote = [
    { x: 1.434, y: 0.673, z: 2.183, giro: Math.PI },   // 0: anteriore sinistra
    { x: -1.396, y: 0.673, z: 2.183, giro: 0 },  // 1: anteriore destra
    { x: 1.434, y: 0.673, z: -1.489, giro: Math.PI },  // 2: posteriore sinistra
    { x: -1.396, y: 0.673, z: -1.489, giro: 0 }  // 3: posteriore destra
];

// Distanze lungo l'asse della ruota, rispetto al centro del cerchione
var OFFSET_GOMMA = 0.081;
var OFFSET_BULLONE = 0.069;
var RAGGIO_BULLONI = 0.118;    // distanza dei bulloni dal centro della ruota
var FASE_BULLONI = 45;         // angolo del primo foro (gradi)
var ESTRAZIONE_MASSIMA = 0.4;  // quanto si sfila un bullone svitato

// --- STRUTTURA DATI INTERATTIVA PER I BULLONI ---
// Gestiamo le 4 ruote in modo indipendente. Ognuna ha 5 bulloni con il proprio stato.
// Indici ruote: 0 = Ant_Sx, 1 = Ant_Dx, 2 = Post_Sx, 3 = Post_Dx (stesso ordine del renderer)
var statoBulloni = [
    // 0. Anteriore Sinistra
    [
        { angolo: 0, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 72, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 144, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 216, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 288, svitato: false, estrazione: 0.0, hover: false }
    ],
    // 1. Anteriore Destra
    [
        { angolo: 0, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 72, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 144, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 216, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 288, svitato: false, estrazione: 0.0, hover: false }
    ],
    // 2. Posteriore Sinistra
    [
        { angolo: 0, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 72, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 144, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 216, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 288, svitato: false, estrazione: 0.0, hover: false }
    ],
    // 3. Posteriore Destra
    [
        { angolo: 0, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 72, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 144, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 216, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 288, svitato: false, estrazione: 0.0, hover: false }
    ]
];

// --- STATO DELLE RUOTE ---
var RAGGIO_RUOTA = 0.69;
var DISTANZA_SMONTAGGIO = 1.1;  // quanto si allontana dall'auto una ruota tolta

// tolta: posizione richiesta; fuori: da 0 (montata) a 1 (sfilata del tutto);
// quota: altezza da terra di una ruota sfilata; angoloFermo: rotazione mentre e' smontata;
// sfasamento: differenza di rotazione dalle altre ruote, se nel frattempo quelle hanno girato
var statoRuote = ruote.map(function () {
    return { tolta: false, fuori: 0, quota: 0, angoloFermo: 0, sfasamento: 0 };
});

// --- CARICAMENTO ASSET ---
// capovolgi: true se le coordinate V del file OBJ partono dal basso dell'immagine.
// WebGL mette la prima riga del PNG (quella in alto) a V = 0, quindi in quel caso va ribaltata.
function loadTexture(imgUrl, capovolgi, callback) {
    var texture = gl.createTexture();
    var image = new Image();
    image.onload = function () {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, capovolgi);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        callback(texture);
    };
    image.src = imgUrl;
}

function loadObjAndTexture(objUrl, imgUrl, capovolgi, callback) {
    glm.loadOBJ(objUrl, function (mesh) {
        glm.initMeshBuffers(gl, mesh);
        loadTexture(imgUrl, capovolgi, function (texture) {
            callback(mesh, texture);
        });
    });
}

// Sposta in una nuova mesh le facce che usano un certo materiale, per disegnarle in modo diverso.
// I vertici restano condivisi. La faccia 0 e' un segnaposto: glm conta le facce da 1.
// Dopo l'ultima separazione vanno ricreati i buffer della mesh di partenza.
function separaMateriale(mesh, nomeMateriale) {
    var usaMateriale = function (face, i) {
        return i > 0 && mesh.materials[face.material].name === nomeMateriale;
    };
    var facce = [mesh.face[0]].concat(mesh.face.filter(usaMateriale));
    var nuova = {
        vert: mesh.vert, normal: mesh.normal, textCoords: mesh.textCoords,
        face: facce, nface: facce.length - 1
    };
    mesh.face = mesh.face.filter(function (face, i) { return !usaMateriale(face, i); });
    mesh.nface = mesh.face.length - 1;

    glm.initMeshBuffers(gl, nuova);
    return nuova;
}

// Separa le facce dei materiali che nel file MTL non hanno una texture (map_Kd):
// vanno disegnate con il loro colore diffuso Kd
function separaPartiColorate(mesh) {
    mesh.materials.forEach(function (materiale) {
        if (materiale.name === 'default' || materiale.parameter.has('map_Kd')) return;
        partiColorate.push({
            mesh: separaMateriale(mesh, materiale.name),
            colore: materiale.parameter.get('Kd')
        });
    });
}

// Texture bianca di un solo pixel: moltiplicata per il colore Kd da' il colore stesso
function creaTextureBianca() {
    var texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    return texture;
}

function checkIfReady() {
    _assetsLoaded++;
    if (_assetsLoaded >= 7) { // Attende i 6 file OBJ e la texture degli occhi
        document.getElementById("loading").style.display = "none";
        requestAnimationFrame(render);
    }
}

function loadScene() {
    textureBianca = creaTextureBianca();

    // 1. Scocca
    loadObjAndTexture(
        'blender/source/scocca.obj',
        'blender/textures/Mainbodycoloras1.png',
        true,
        function (mesh, tex) {
            meshCarrozzeria = mesh;
            textureCarrozzeria = tex;
            meshOcchi = separaMateriale(mesh, 'mcq_eye.001');
            separaPartiColorate(mesh);
            glm.initMeshBuffers(gl, mesh);
            checkIfReady();
        }
    );

    // Occhi (sul parabrezza): fanno parte della scocca ma hanno una texture propria
    loadTexture('blender/textures/Maineyespaint.png', true, function (tex) {
        textureOcchi = tex;
        checkIfReady();
    });

    // Muso e bocca: mesh originale, perche' la versione semplificata della scocca li rovinava
    glm.loadOBJ('blender/source/muso.obj', function (mesh) {
        meshMuso = mesh;
        separaPartiColorate(mesh);  // denti e interno della bocca
        glm.initMeshBuffers(gl, mesh);
        checkIfReady();
    });

    // 2. Fondo (usa la stessa immagine della scocca)
    loadObjAndTexture(
        'blender/source/fondo.obj',
        'blender/textures/Mainbodycoloras1.png',
        true,
        function (mesh, tex) {
            meshFondo = mesh;
            textureFondo = tex;
            separaPartiColorate(mesh);
            glm.initMeshBuffers(gl, mesh);
            checkIfReady();
        }
    );

    // 3. Pneumatico (Gomma)
    loadObjAndTexture(
        'blender/source/pneumatico.obj',
        'blender/textures/mcqueentyrelycolor-1.png',
        false,
        function (mesh, tex) {
            meshRuotaGomma = mesh;
            textureRuotaGomma = tex;
            checkIfReady();
        }
    );

    // 4. Cerchione (Base metallica senza bulloni)
    loadObjAndTexture(
        'blender/source/cerchione.obj',
        'blender/textures/Maintyrepaint.png',
        false,
        function (mesh, tex) {
            meshRuotaCerchio = mesh;
            textureRuotaCerchio = tex;
            checkIfReady();
        }
    );

    // 5. Bullone Singolo (Condivide la stessa texture del cerchione)
    loadObjAndTexture(
        'blender/source/bullone.obj',
        'blender/textures/Maintyrepaint.png',
        false,
        function (mesh, tex) {
            meshBullone = mesh;
            textureBullone = tex;
            checkIfReady();
        }
    );
}

function setupGUI() {
    var gui = new dat.GUI();
    gui.add(settings, 'sollevaCric', 0, 5).name('Solleva Auto').listen();
    gui.add(settings, 'ruotaGomme', 0, 360).name('Gira Ruote').listen();
    gui.add(settings, 'ruoteInMoto').name('Ruote in moto').listen();
    gui.add({ bulloni: svitaRiavvitaTutti }, 'bulloni').name('Svita / riavvita tutti');
    gui.add({ vista: resetCamera }, 'vista').name('Vista iniziale');

    var folderLuce = gui.addFolder('Posizione Luce');
    folderLuce.add(settings, 'luceX', -5, 5);
    folderLuce.add(settings, 'luceY', -5, 5);
    folderLuce.add(settings, 'luceZ', -5, 5);
    folderLuce.open();

    // Su uno schermo stretto il pannello parte chiuso, per non coprire l'auto
    if (window.innerWidth < 600) gui.close();
}