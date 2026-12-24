"use strict";

// Matrice modello di una ruota: posizione, rotolamento e infine giro verso l'esterno (il primo applicato ai vertici)
function getMatriceRuota(i) {
    var r = ruote[i], stato = statoRuote[i];

    // Una ruota tolta si sfila lungo il suo asse (X) verso l'esterno, poi scende a terra:
    // da quel momento non segue piu' il cric
    var k = stato.fuori * stato.fuori * (3 - 2 * stato.fuori);   // parte e arriva dolcemente
    var x = r.x + (r.x > 0 ? 1 : -1) * DISTANZA_SMONTAGGIO * k;
    var y = r.y + (stato.fuori === 1 ? stato.quota : settings.sollevaCric);

    var mat = m4.translation(x, y, r.z);
    mat = m4.xRotate(mat, angoloRuota(i) * Math.PI / 180);
    return m4.yRotate(mat, r.giro);
}

// Rotazione della ruota in gradi: quando e' smontata non gira con le altre
function angoloRuota(i) {
    var stato = statoRuote[i];
    return stato.fuori > 0 ? stato.angoloFermo : settings.ruotaGomme + stato.sfasamento;
}

// Matrice modello di un bullone: parte da quella della ruota, cosi' gira insieme ad essa
function getMatriceBullone(i, j) {
    var bullone = statoBulloni[i][j];
    var mat = getMatriceRuota(i);

    // Ruota attorno all'asse X fino al foro, poi si sposta dal centro verso il foro
    mat = m4.xRotate(mat, (bullone.angolo + FASE_BULLONI) * Math.PI / 180);
    mat = m4.translate(mat, OFFSET_BULLONE, RAGGIO_BULLONI, 0);

    // Svitamento: si sfila verso l'esterno (-X) e gira mentre esce
    mat = m4.translate(mat, -bullone.estrazione, 0, 0);
    return m4.xRotate(mat, bullone.estrazione * 40);
}

// --- CICLO DI RENDERING ---
var _ultimoTempo = 0;

function render(time) {
    // Secondi dall'ultimo fotogramma (al massimo 0.1, se la scheda era in secondo piano)
    var dt = Math.min((time - _ultimoTempo) / 1000, 0.1);
    _ultimoTempo = time;
    aggiornaScena(dt);

    // Sui telefoni un pixel CSS vale 2-3 pixel reali: senza il fattore l'immagine e' sgranata
    webglUtils.resizeCanvasToDisplaySize(gl.canvas, Math.min(window.devicePixelRatio || 1, 2));
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);

    gl.clearColor(0.2, 0.2, 0.2, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Posizioni delle uniform nello shader
    var u_matrixLoc = gl.getUniformLocation(program, "u_matrix");
    var u_worldLoc = gl.getUniformLocation(program, "u_worldMatrix");
    var u_lightDirLoc = gl.getUniformLocation(program, "u_lightDirection");
    var u_textureLoc = gl.getUniformLocation(program, "u_texture");
    var u_colorLoc = gl.getUniformLocation(program, "u_color");

    gl.uniform3f(u_lightDirLoc, settings.luceX, settings.luceY, settings.luceZ);

    // Matrice viewProjection della Camera
    var viewProjectionMatrix = getViewProjectionMatrix(gl);

    // Matrice modello comune condizionata dal cric
    var carrozzeriaMatrix = m4.identity();
    carrozzeriaMatrix = m4.translate(carrozzeriaMatrix, 0, settings.sollevaCric, 0);

    var matrix = m4.multiply(viewProjectionMatrix, carrozzeriaMatrix);
    gl.uniformMatrix4fv(u_matrixLoc, false, matrix);
    gl.uniformMatrix4fv(u_worldLoc, false, carrozzeriaMatrix);

    // --- 1. CARROZZERIA ---
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textureCarrozzeria);
    gl.uniform1i(u_textureLoc, 0);
    gl.uniform3f(u_colorLoc, 1, 1, 1); // bianco: il colore della texture resta invariato
    glm.drawMesh(gl, meshCarrozzeria, program);
    glm.drawMesh(gl, meshMuso, program);

    // Occhi: stesse matrici della carrozzeria, texture diversa
    gl.bindTexture(gl.TEXTURE_2D, textureOcchi);
    glm.drawMesh(gl, meshOcchi, program);

    // --- 2. FONDO ---
    gl.uniformMatrix4fv(u_matrixLoc, false, matrix);
    gl.uniformMatrix4fv(u_worldLoc, false, carrozzeriaMatrix);
    gl.bindTexture(gl.TEXTURE_2D, textureFondo);
    glm.drawMesh(gl, meshFondo, program);

    // Parti di scocca, muso e fondo senza texture: colore Kd del materiale
    gl.bindTexture(gl.TEXTURE_2D, textureBianca);
    partiColorate.forEach(function (parte) {
        gl.uniform3fv(u_colorLoc, parte.colore);
        glm.drawMesh(gl, parte.mesh, program);
    });
    gl.uniform3f(u_colorLoc, 1, 1, 1);

    // --- 3. RUOTE E BULLONI ---
    for (var i = 0; i < ruote.length; i++) {
        var rMat = getMatriceRuota(i);

        // --- A. Disegna il Cerchione (Base metallica) ---
        matrix = m4.multiply(viewProjectionMatrix, rMat);
        gl.uniformMatrix4fv(u_matrixLoc, false, matrix);
        gl.uniformMatrix4fv(u_worldLoc, false, rMat);
        gl.bindTexture(gl.TEXTURE_2D, textureRuotaCerchio);
        glm.drawMesh(gl, meshRuotaCerchio, program);

        // --- B. Disegna lo Pneumatico (Gomma esterna) ---
        var gMat = m4.translate(rMat, OFFSET_GOMMA, 0, 0);
        matrix = m4.multiply(viewProjectionMatrix, gMat);
        gl.uniformMatrix4fv(u_matrixLoc, false, matrix);
        gl.uniformMatrix4fv(u_worldLoc, false, gMat);
        gl.bindTexture(gl.TEXTURE_2D, textureRuotaGomma);
        glm.drawMesh(gl, meshRuotaGomma, program);

        // --- C. Sotto-ciclo per i 5 Bulloni della ruota corrente ---
        gl.bindTexture(gl.TEXTURE_2D, textureBullone);

        for (var j = 0; j < 5; j++) {
            var bullone = statoBulloni[i][j];
            var bMat = getMatriceBullone(i, j);

            // Feedback visivo: il bullone sotto il mouse sporge un po' e gira su se stesso
            if (bullone.hover) {
                bMat = m4.translate(bMat, -0.03, 0, 0);
                bMat = m4.xRotate(bMat, time * 0.005);
            }

            // Calcola le matrici finali per lo shader del bullone
            var bMatrix = m4.multiply(viewProjectionMatrix, bMat);
            gl.uniformMatrix4fv(u_matrixLoc, false, bMatrix);
            gl.uniformMatrix4fv(u_worldLoc, false, bMat);

            glm.drawMesh(gl, meshBullone, program);
        }
    }

    requestAnimationFrame(render);
}
