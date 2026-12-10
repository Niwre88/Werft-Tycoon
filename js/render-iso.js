/* ==========================================================================
   Werft-Tycoon – Schrägansicht (isometrisch, schräg von oben). Liest nur den
   Spielstand. Himmel, Partikel, Wetter, Licht und Figuren kommen aus render.js.

   Welt-Koordinaten: x läuft von den Hallen zum Hafenbecken (im Bild nach
   rechts unten), y quer dazu (nach links unten), z nach oben.
   Boden z = 0, Wasserspiegel z = -8. Alle Schiffe liegen in x-Richtung.
   ========================================================================== */
(function (root) {
  'use strict';
  var WT = root.WT = root.WT || {};
  var I, ctx, R;              // Hilfen aus render.js, Zeichenfläche, Bildrahmen
  var K = 1, OX = 0, OY = 0;  // Maßstab und Verschiebung der Projektion
  var C = 0.42;               // wie steil wir von oben schauen (0,5 wäre klassisch isometrisch)
  var BLICK = [1, 1, 2 * C];  // Richtung zum Betrachter: nur Flächen, die dorthin zeigen, sind sichtbar
  var spiegel = false;        // true: alles als Spiegelbild im Wasser zeichnen
  var sonne = [0.5, 0.3, 0.8], hell = 1, zt = null;

  var WZ = -8;                // Wasserspiegel
  var KAI = 620;              // Kaikante, dahinter das Hafenbecken
  var UFER = 1380;            // anderes Emsufer
  var HORIZONT = -260;        // auf der Linie x + y = HORIZONT liegt der Horizont
  var HALLEN = [
    { x0: 150, x1: KAI, y0: 0, y1: 120, h: 115, g: { x0: 175, x1: KAI - 4, y0: 18, y1: 102, t: 18 } },
    { x0: 150, x1: KAI, y0: 200, y1: 340, h: 135, g: { x0: 170, x1: KAI - 4, y0: 218, y1: 322, t: 22 } }
  ];
  var STRASSE = [160, 375];   // y der beiden Fahrwege (zwischen den Hallen, vor Halle 2)
  var FERTIGUNG = { x0: -10, x1: 140, y0: 365, y1: 475, h: 58 };
  var SOZIAL = { x0: 10, x1: 110, y0: 205, y1: 285, h: 40 };
  var LAGER = { x0: 180, x1: 340, y0: 390, y1: 450 };
  var STAHL = { x0: -125, x1: -30, y0: 375, y1: 465 };
  var PIER = { x0: 640, x1: 1060, y0: -150, y1: -126 };
  var PIER_X = 670;           // Heck der Schiffe am Pier
  var AUSSER = 2600;          // so weit fahren Schiffe zur Probefahrt hinaus
  var ROH = { rumpf: '#8b7262', boden: '#7a5f52', aufbau: '#a29384', schornstein: '#8b7262', streifen: '#8b7262', kuppel: '#a29384' };
  var schiffe = {}, geister = [], wolkenSchatten = [], binnenY = 400;

  /* ---------- Projektion ------------------------------------------------- */
  function P(x, y, z) {
    z = z || 0;
    if (spiegel) z = 2 * WZ - z;
    return [OX + (x - y) * K, OY + ((x + y) * C - z) * K];
  }

  // Maßstab so wählen, dass Hallen, Fertigung und Pier mit großem Schiff ins Bild passen
  function einpassen() {
    R = I.rahmen();
    var pkt = [[-10, 475, 0], [150, 0, 130], [KAI, 340, 0], [1075, -90, 0], [1075, -150, 0], [340, 450, 0]];
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    pkt.forEach(function (p) {
      var sx = p[0] - p[1], sy = (p[0] + p[1]) * C - p[2];
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    });
    var oben = 92;   // Platz für Himmel und Horizont
    K = Math.min((R.W - 40) / (x1 - x0), (R.H - oben - 24) / (y1 - y0));
    OX = (R.LI + R.RE) / 2 - (x0 + x1) / 2 * K;
    OY = Math.max(oben, (R.H - (y1 - y0) * K) / 2 + 10) - y0 * K;
  }

  /* ---------- Flächen, Licht, Kästen ------------------------------------- */
  function norm(v) { var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

  // Sonnenstand aus der Tageszeit: Flächen zur Sonne hin sind heller
  function sonneSetzen(z) {
    hell = z.hell;
    var a = z.phase * Math.PI * 2;
    sonne = norm([0.35 + Math.cos(a) * 0.6, 0.25 + Math.sin(a) * 0.45, 0.55 + Math.max(0, z.hoehe) * 0.7]);
  }
  function schattiert(farbe, n) {
    var d = n[0] * sonne[0] + n[1] * sonne[1] + n[2] * sonne[2];
    var f = 0.6 + 0.4 * Math.max(0, d);
    return I.mischenHex(farbe, '#0b1016', 1 - f);
  }
  function pfad(pts) {
    ctx.beginPath();
    for (var i = 0; i < pts.length; i++) {
      var s = P(pts[i][0], pts[i][1], pts[i][2]);
      if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]);
    }
    ctx.closePath();
  }
  function fuellen(pts, farbe) { pfad(pts); ctx.fillStyle = farbe; ctx.fill(); }
  function linie(a, b, farbe, breite) {
    var p = P(a[0], a[1], a[2]), q = P(b[0], b[1], b[2]);
    ctx.strokeStyle = farbe; ctx.lineWidth = Math.max(0.6, breite * K);
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
  }

  // Fläche mit Außen-Normale n. Rückseiten (vom Betrachter weg) werden nicht gezeichnet.
  function flaeche(pts, farbe, n, alpha) {
    var nz = spiegel ? -n[2] : n[2];
    if (n[0] * BLICK[0] + n[1] * BLICK[1] + nz * BLICK[2] <= 0.001) return false;
    pfad(pts);
    ctx.fillStyle = schattiert(farbe, n);
    if (alpha != null) { var a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * alpha; ctx.fill(); ctx.globalAlpha = a0; }
    else ctx.fill();
    return true;
  }
  // Normale aus drei Punkten; zeigt sie ins Innere (Punkt innen), wird sie umgedreht
  function normale(a, b, c, innen) {
    var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    var n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if ((n[0] * (a[0] - innen[0]) + n[1] * (a[1] - innen[1]) + n[2] * (a[2] - innen[2])) < 0) n = [-n[0], -n[1], -n[2]];
    return norm(n);
  }

  // Quader von (x0,y0,z0) bis (x1,y1,z1). dach: eigene Farbe für die Oberseite
  function quader(x0, y0, z0, x1, y1, z1, farbe, dach, alpha) {
    flaeche([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], dach || farbe, [0, 0, 1], alpha);
    flaeche([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], farbe, [0, 0, -1], alpha);
    flaeche([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], farbe, [1, 0, 0], alpha);
    flaeche([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], farbe, [0, 1, 0], alpha);
    flaeche([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], farbe, [-1, 0, 0], alpha);
    flaeche([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], farbe, [0, -1, 0], alpha);
  }

  // Schrift auf einer Wand. achse 'x': Wand zeigt nach +y, Schrift läuft mit x.
  // achse 'y': Wand zeigt nach +x, Schrift läuft gegen y (so liest man sie von links nach rechts).
  function schrift(text, x, y, z, achse, groesse, farbe) {
    var s = P(x, y, z);
    ctx.save();
    ctx.translate(s[0], s[1]);
    if (achse === 'x') ctx.transform(K, K * C, 0, K, 0, 0); else ctx.transform(K, -K * C, 0, K, 0, 0);
    ctx.font = '800 ' + groesse + 'px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = farbe;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  /* ---------- Schatten der Gebäude (auf eine eigene Ebene, dann halbdurchsichtig) */
  var schattenCv = null, sctx = null;
  function schattenStart() {
    var cv = ctx.canvas;
    if (!schattenCv) { schattenCv = document.createElement('canvas'); sctx = schattenCv.getContext('2d'); }
    if (schattenCv.width !== cv.width || schattenCv.height !== cv.height) { schattenCv.width = cv.width; schattenCv.height = cv.height; }
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, cv.width, cv.height);
    sctx.setTransform(ctx.getTransform());
    sctx.fillStyle = '#000';
  }
  function schattenKasten(x0, y0, x1, y1, h) {
    var dx = -sonne[0] / sonne[2] * h, dy = -sonne[1] / sonne[2] * h;
    var f = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    function viereck(pts) {
      sctx.beginPath();
      pts.forEach(function (p, i) { var s = P(p[0], p[1], 0); if (i) sctx.lineTo(s[0], s[1]); else sctx.moveTo(s[0], s[1]); });
      sctx.closePath(); sctx.fill();
    }
    viereck(f);
    viereck(f.map(function (p) { return [p[0] + dx, p[1] + dy]; }));
    for (var i = 0; i < 4; i++) {
      var a = f[i], b = f[(i + 1) % 4];
      viereck([a, b, [b[0] + dx, b[1] + dy], [a[0] + dx, a[1] + dy]]);
    }
  }
  function schattenZeigen() {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.24 * hell;
    ctx.drawImage(schattenCv, 0, 0);
    ctx.restore();
  }

  /* ---------- Horizont, Boden, Wasser ------------------------------------ */
  function horizont(wetter) {
    var yH = OY + HORIZONT * C * K, t = zt.echtT;
    var dunst = I.mischenHex(I.mischenHex('#1d2735', '#8fa3ae', hell), '#7d878f', wetter.wolken * 0.6);
    var dunkel = I.mischenHex(dunst, '#26332a', 0.3);
    ctx.fillStyle = dunst;
    for (var x = R.LI - 30; x < R.RE + 30; x += 26) {   // Baumreihen und Höfe
      var hb = (8 + (Math.sin(x * 0.071) + Math.sin(x * 0.023)) * 4) * K;
      ctx.beginPath(); ctx.ellipse(x, yH + 1, 18 * K + 6, Math.max(2, hb), 0, Math.PI, 0); ctx.fill();
    }
    ctx.fillStyle = dunkel; ctx.strokeStyle = dunkel;
    // Kirchturm
    var kx = R.LI + R.W * 0.3;
    ctx.fillRect(kx - 5 * K, yH - 46 * K, 10 * K, 46 * K);
    ctx.beginPath(); ctx.moveTo(kx - 6 * K, yH - 46 * K); ctx.lineTo(kx, yH - 80 * K); ctx.lineTo(kx + 6 * K, yH - 46 * K); ctx.fill();
    // Windmühle mit drehenden Flügeln
    var mx = R.LI + R.W * 0.17, my = yH - 34 * K;
    ctx.beginPath(); ctx.moveTo(mx - 11 * K, yH); ctx.lineTo(mx - 7 * K, my); ctx.lineTo(mx + 7 * K, my); ctx.lineTo(mx + 11 * K, yH); ctx.fill();
    ctx.beginPath(); ctx.arc(mx, my, 7 * K, Math.PI, 0); ctx.fill();
    ctx.lineWidth = Math.max(1, 2.2 * K);
    for (var f = 0; f < 4; f++) {
      var w = t * 0.6 + f * Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + Math.cos(w) * 24 * K, my + Math.sin(w) * 24 * K); ctx.stroke();
    }
    // Windräder am anderen Emsufer
    [0.72, 0.8, 0.88, 0.95].forEach(function (a, i) {
      var wx = R.LI + R.W * a, hoch = (58 + i * 6) * K, nx = wx, ny = yH - hoch;
      ctx.lineWidth = Math.max(1, 1.6 * K);
      ctx.beginPath(); ctx.moveTo(wx, yH); ctx.lineTo(nx, ny); ctx.stroke();
      ctx.lineWidth = Math.max(0.8, 1.2 * K);
      for (var b = 0; b < 3; b++) {
        var bw = t * (1.1 + i * 0.13) + i + b * Math.PI * 2 / 3;
        ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(nx + Math.cos(bw) * 22 * K, ny + Math.sin(bw) * 22 * K); ctx.stroke();
      }
      if (hell < 0.5 && Math.sin(t * 2 + i) > 0) I.licht({ x: nx, y: ny - 2, r: 7, farbe: 'rgba(255,50,40,0.8)' });
    });
  }

  function boden(s, wetter) {
    var schnee = s.wetter === 'schnee', nass = wetter.draussen < 0.9 && !schnee;
    var wiese = schnee ? '#dfe6ea' : '#6f8a57', beton = schnee ? '#dde3e7' : (nass ? '#73797f' : '#9097a0');
    var H0 = HORIZONT;
    fuellen([[-3000, H0 + 3000, 0], [KAI, H0 - KAI, 0], [KAI, 3000, 0], [-3000, 3000, 0]], wiese);
    // Hafenbecken und Ems: oben spiegelt sich der Himmel, unten ist das Wasser tiefer
    var yH = OY + H0 * C * K;
    var g = ctx.createLinearGradient(0, yH, 0, R.H);
    var tief = s.wetter === 'sturm' ? '#34505f' : '#2f6f97';
    g.addColorStop(0, I.mischenHex('#9cc0d4', '#6f8590', wetter.wolken * 0.6));
    g.addColorStop(1, tief);
    pfad([[KAI, H0 - KAI, WZ], [UFER, H0 - UFER, WZ], [UFER, 3000, WZ], [KAI, 3000, WZ]]);
    ctx.fillStyle = g; ctx.fill();
    // anderes Ufer mit Deich
    fuellen([[UFER, H0 - UFER, 0], [4000, H0 - 4000, 0], [4000, 3000, 0], [UFER, 3000, 0]], wiese);
    linie([UFER + 25, H0 - UFER - 25, 6], [UFER + 25, 3000, 6], I.mischenHex(wiese, '#ffffff', 0.15), 10);
    // Kaimauer
    fuellen([[KAI, H0 - KAI, 0], [KAI, 3000, 0], [KAI, 3000, WZ], [KAI, H0 - KAI, WZ]], '#5d636a');
    // Werftgelände: Beton mit Fugen, Straße zwischen den Hallen
    fuellen([[-150, -40, 0], [KAI, -40, 0], [KAI, 505, 0], [-150, 505, 0]], beton);
    ctx.globalAlpha = 0.12;
    for (var x = -150; x <= KAI; x += 50) linie([x, -40, 0], [x, 505, 0], '#000000', 1);
    for (var y = -40; y <= 505; y += 50) linie([-150, y, 0], [KAI, y, 0], '#000000', 1);
    ctx.globalAlpha = 1;
    ctx.setLineDash([10 * K, 10 * K]);
    linie([150, STRASSE[0], 0], [KAI, STRASSE[0], 0], '#e8c547', 2);
    linie([-150, STRASSE[1], 0], [KAI, STRASSE[1], 0], '#e8c547', 2);
    ctx.setLineDash([]);
    if (nass) {   // nasser Boden glänzt
      ctx.globalAlpha = 0.18;
      fuellen([[-150, -40, 0], [KAI, -40, 0], [KAI, 505, 0], [-150, 505, 0]], '#a9c4d6');
      ctx.globalAlpha = 1;
    }
  }

  // Wellen und Glitzern auf dem Wasser
  function wellen() {
    var t = zt.echtT;
    for (var i = 0; i < 110; i++) {
      var wx = KAI + 15 + (i * 97.3) % (UFER - KAI - 30), wy = -420 + (i * 61.7) % 1500 + Math.sin(t * 0.4 + i) * 8;
      if (wx + wy < HORIZONT + 30) continue;
      var a = Math.sin(t * 1.3 + i * 2.1);
      if (a < 0.2) continue;
      var p = P(wx, wy, WZ);
      ctx.fillStyle = 'rgba(255,255,255,' + (a * (0.1 + 0.25 * hell)) + ')';
      ctx.fillRect(p[0], p[1], (6 + i % 4 * 2) * K, Math.max(1, K));
    }
  }

  function wolkenSchattenZeichnen(dt, wetter) {
    if (!wolkenSchatten.length) for (var i = 0; i < 5; i++) wolkenSchatten.push({ x: -600 + i * 420, y: -100 + (i * 173) % 600 });
    var a = (0.03 + wetter.wolken * 0.06) * hell;
    ctx.fillStyle = 'rgba(10,20,30,' + a + ')';
    wolkenSchatten.forEach(function (w) {
      w.x += 9 * dt; if (w.x > 1700) w.x = -900;
      var p = P(w.x, w.y, 0);
      ctx.beginPath(); ctx.ellipse(p[0], p[1], 150 * K, 52 * K, 0, 0, Math.PI * 2); ctx.fill();
    });
  }

  // Hinter den Hallen: Häuser, Baumreihe, Parkplatz der Belegschaft
  function baum(x, y, gr) {
    var f = P(x, y, 0), k = P(x, y, gr * 1.6);
    ctx.strokeStyle = '#4a3b2c'; ctx.lineWidth = Math.max(1, 1.5 * K);
    ctx.beginPath(); ctx.moveTo(f[0], f[1]); ctx.lineTo(k[0], k[1]); ctx.stroke();
    ctx.fillStyle = I.mischenHex('#3f6b3a', '#2c4a2a', (x * 7 % 10) / 20);
    ctx.beginPath(); ctx.arc(k[0], k[1] - gr * 0.4 * K, gr * K, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath(); ctx.arc(k[0] - gr * 0.3 * K, k[1] - gr * 0.7 * K, gr * 0.5 * K, 0, Math.PI * 2); ctx.fill();
  }
  function hinterland(s) {
    var dach = ['#9c4a3a', '#7b3b30', '#5e6a74'];
    for (var i = 0; i < 9; i++) {   // Häuser (Klinker, rote Dächer)
      var hx = 230 + (i % 3) * 120 + (i * 37) % 30, hy = -420 + Math.floor(i / 3) * 70;
      quader(hx, hy, 0, hx + 46, hy + 32, 18, '#a1543f', dach[i % 3]);
      if (hell < 0.55) fensterReihen(hx + 4, hx + 42, hy + 32, 4, 14, 3, 1, false, i % 2 === 0);
    }
    for (var b = 0; b < 16; b++) baum(150 + b * 30 + (b * 13) % 9, -165 + (b * 7) % 10, 10 + (b * 5) % 5);
    fuellen([[160, -120, 0], [600, -120, 0], [600, -55, 0], [160, -55, 0]], '#656b71');
    var farben = ['#b03a2e', '#2e5d8c', '#d9d9d9', '#2b2b2b', '#c9a227', '#4f7f4a'];
    var n = 8 + Math.round(I.klemm(Object.keys(s.personal).reduce(function (a, g) { return a + s.personal[g].stamm + s.personal[g].leih; }, 0) / 6, 0, 22));
    for (var c = 0; c < n; c++) {   // je mehr Leute, desto voller der Parkplatz
      var cx = 168 + (c % 15) * 28, cy = c < 15 ? -114 : -80;
      quader(cx, cy, 0, cx + 18, cy + 9, 4, farben[c % 6]);
      quader(cx + 5, cy + 1, 4, cx + 13, cy + 8, 7, I.mischenHex(farben[c % 6], '#203040', 0.4));
    }
  }

  // Ein Binnenschiff fährt auf der Ems vorbei
  function binnenschiff(dt) {
    binnenY -= 22 * dt;
    if (binnenY < -900) binnenY = 1100;
    var x = 1125, y = binnenY;
    quader(x - 11, y, WZ, x + 11, y + 130, WZ + 7, '#24384f', '#3b3f44');
    quader(x - 9, y + 8, WZ + 7, x + 9, y + 100, WZ + 13, '#6b5a3a');   // Ladung: Sand
    quader(x - 8, y + 108, WZ + 7, x + 8, y + 124, WZ + 20, '#e9e5da');
    if (hell < 0.5) { var l = P(x, y + 116, WZ + 22); I.licht({ x: l[0], y: l[1], r: 10, farbe: 'rgba(255,230,170,0.6)' }); }
  }

  /* ---------- Schiffe ----------------------------------------------------- */
  // Rumpf von oben gesehen: halbe Breite (0..1) entlang der Länge u (0 = Heck, 1 = Bug)
  var PROFIL = [[0, 0.8], [0.05, 0.97], [0.12, 1], [0.7, 1], [0.84, 0.86], [0.94, 0.48], [1, 0]];
  var STUETZ = [0, 0.05, 0.12, 0.3, 0.5, 0.7, 0.84, 0.94, 1];
  function breiteOben(u) {
    for (var i = 1; i < PROFIL.length; i++) {
      if (u <= PROFIL[i][0]) {
        var a = PROFIL[i - 1], b = PROFIL[i];
        return a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]);
      }
    }
    return 0;
  }
  // tau: 0 = Kiel, 1 = Deck. Unten ist der Rumpf schmaler, Heck und Bug laufen zu.
  function breite(u, tau) {
    var oben = breiteOben(u);
    var unten = oben * 0.72 * I.klemm(u / 0.12, 0, 1) * I.klemm((0.97 - u) / 0.12, 0, 1);
    return unten + (oben - unten) * Math.pow(tau, 0.6);
  }

  function masse(typ, x, y, zk) {
    var f = I.form(typ), L = f.L * 0.95, hd = f.H * 0.8, deck = f.deck[f.deck.length - 1][1];
    return { f: f, typ: typ, x: x, y: y, zk: zk, L: L, B: L * (typ === 'kreuzfahrtschiff' ? 0.17 : 0.155), hd: hd, top: deck * hd, tw: f.tiefgang / deck * 0.6 };
  }
  function kielSchwimmend(m) { return WZ - m.tw * m.top; }

  function rumpf(m, st, far, schwimmt) {
    var sicht = st.sicht == null ? 1 : st.sicht;
    var U = STUETZ.filter(function (u) { return u < sicht - 0.005; }).concat([sicht]);
    var stufen = schwimmt ? [m.tw, 1] : [0, m.tw, 1];
    var innen = [m.x + m.L * sicht / 2, m.y, m.zk + m.top / 2];
    function punkt(u, tau, seite) { return [m.x + u * m.L, m.y + seite * breite(u, tau) * m.B / 2, m.zk + tau * m.top]; }
    for (var k = 0; k < stufen.length - 1; k++) {
      var farbe = stufen[k] < m.tw - 1e-6 ? far.boden : far.rumpf;
      [1, -1].forEach(function (seite) {
        for (var j = 0; j < U.length - 1; j++) {
          var q = [punkt(U[j], stufen[k], seite), punkt(U[j + 1], stufen[k], seite), punkt(U[j + 1], stufen[k + 1], seite), punkt(U[j], stufen[k + 1], seite)];
          if (U[j + 1] >= 0.999 && breite(1, 1) === 0) q.splice(2, 1);   // Bugspitze: Dreieck
          flaeche(q, farbe, normale(q[0], q[1], q[3] || q[2], innen));
        }
      });
    }
    // Spiegel (Heck) und Deck
    var t0 = stufen[0];
    flaeche([punkt(0, t0, 1), punkt(0, 1, 1), punkt(0, 1, -1), punkt(0, t0, -1)], far.rumpf, [-1, 0, 0]);
    var deck = U.map(function (u) { return punkt(u, 1, 1); }).concat(U.slice().reverse().map(function (u) { return punkt(u, 1, -1); }));
    flaeche(deck, st.lackiert ? '#5b6168' : '#7d6a5e', [0, 0, 1]);
    if (spiegel) return;
    // Schnittfläche, solange der Rumpf noch nicht fertig ist: man sieht die Spanten
    if (sicht < 0.999) {
      var sq = [punkt(sicht, t0, 1), punkt(sicht, 1, 1), punkt(sicht, 1, -1), punkt(sicht, t0, -1)];
      flaeche(sq, '#3b3f44', [1, 0, 0]);
      for (var r = 0.2; r < 1; r += 0.2) linie(punkt(sicht, t0 + (1 - t0) * r, 1), punkt(sicht, t0 + (1 - t0) * r, -1), 'rgba(160,150,140,0.5)', 1);
    }
    // Zierstreifen und Blocknähte
    if (st.lackiert) {
      ctx.strokeStyle = far.streifen; ctx.lineWidth = Math.max(1, 2 * K);
      ctx.beginPath();
      U.forEach(function (u, i) { var p = P.apply(null, punkt(u, 0.86, 1)); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
      ctx.stroke();
    }
    if (!st.lackiert || st.naehte) {
      var N = st.sektionen || 8;
      for (var b = 1; b < N; b++) {
        var u = b / N;
        if (u < sicht) linie(punkt(u, t0, 1), punkt(u, 1, 1), 'rgba(40,30,25,0.45)', 1);
      }
    }
  }

  // Fensterreihen auf der Seite (+y) eines Aufbaus
  function fensterReihen(x0, x1, y, z0, z1, anzahl, reihen, rund, leuchten) {
    var w = (x1 - x0) / anzahl, hh = Math.min(2.2, (z1 - z0) / (reihen * 3.2));
    var farbe = leuchten ? '#ffd98a' : '#2c3e50';
    for (var r = 0; r < reihen; r++) {
      var zc = z0 + (z1 - z0) * (r + 0.5) / reihen;
      for (var k = 0; k < anzahl; k++) {
        var xa = x0 + w * (k + 0.2), xb = x0 + w * (k + (rund ? 0.45 : 0.8));
        fuellen([[xa, y, zc - hh], [xb, y, zc - hh], [xb, y, zc + hh], [xa, y, zc + hh]], farbe);
        if (leuchten && hell < 0.6) {
          var p = P(xa, y, zc + hh);
          I.lichtFlaeche({ x: p[0], y: p[1], w: Math.max(1.5, (xb - xa) * K), h: Math.max(1.5, 2 * hh * K), farbe: 'rgba(255,205,120,0.55)' });
        }
      }
    }
  }

  function aufbauten(m, st, far) {
    var f = m.f, n = f.aufbauten.length;
    var zeigen = st.fertig ? n : Math.min(n, Math.ceil(st.stufe * (n + 0.6)));
    var leuchten = st.elektro > 0.4 || st.fertig;
    var liste = f.aufbauten.slice(0, zeigen);
    liste.forEach(function (a, i) {
      var roh = !st.fertig && i === zeigen - 1 && st.stufe < 0.9;   // oberster Teil noch im Rohbau
      var wf = Math.max(0.55, 0.9 - i * 0.07);
      var x0 = m.x + a.x0 * m.L, x1 = m.x + a.x1 * m.L, y0 = m.y - m.B / 2 * wf, y1 = m.y + m.B / 2 * wf;
      var z0 = m.zk + a.y0 * m.hd, z1 = m.zk + a.y1 * m.hd;
      quader(x0, y0, z0, x1, y1, z1, roh ? ROH.aufbau : far.aufbau, roh ? '#8f8173' : I.mischenHex(far.aufbau, '#9aa3aa', 0.25));
      if (spiegel || roh) return;
      if (a.fenster) fensterReihen(x0, x1, y1, z0, z1, a.fenster, 1, false, leuchten);
      if (a.luken) fensterReihen(x0, x1, y1, z0, z1, a.luken, a.reihen || 1, false, false);
      if (a.bullaugen) fensterReihen(x0, x1, y1, z0, z1, a.bullaugen, 1, true, leuchten);
      // Brückenfenster vorne
      if (a.fenster && i === liste.length - 1) fuellen([[x1, y1 - 3, z1 - 4], [x1, y0 + 3, z1 - 4], [x1, y0 + 3, z1 - 1.5], [x1, y1 - 3, z1 - 1.5]], leuchten && hell < 0.6 ? '#ffd98a' : '#2c3e50');
    });
    if (zeigen && !spiegel && m.typ === 'kreuzfahrtschiff' && zeigen >= 2) {   // Rettungsboote
      var zB = m.zk + f.aufbauten[1].y0 * m.hd + 1.5, yB = m.y + m.B / 2 * 0.86 + 1.5;
      for (var b = 0; b < 8; b++) {
        var bx = m.x + m.L * (0.2 + b * 0.075);
        quader(bx, yB, zB, bx + m.L * 0.05, yB + 3, zB + 3, '#f07a1a');
      }
    }
    if (st.fertig && !spiegel && m.typ === 'kreuzfahrtschiff') {   // Pool auf dem Oberdeck
      var oben = f.aufbauten[3], zp = m.zk + oben.y1 * m.hd + 0.2;
      fuellen([[m.x + m.L * 0.4, m.y - 8, zp], [m.x + m.L * 0.52, m.y - 8, zp], [m.x + m.L * 0.52, m.y + 8, zp], [m.x + m.L * 0.4, m.y + 8, zp]], '#47c1e8');
    }
  }

  function ausstattung(m, st, far) {
    var f = m.f;
    // Ladetanks des Gastankers als Kugeln
    if (f.kuppeln && (st.stufe > 0.1 || st.fertig)) {
      f.kuppeln.forEach(function (u, i) {
        if (!st.fertig && i / f.kuppeln.length > st.stufe * 1.3) return;
        var r = m.B * 0.36, c = P(m.x + u * m.L, m.y, m.zk + m.top + r * 0.55);
        var g = ctx.createRadialGradient(c[0] - r * K * 0.35, c[1] - r * K * 0.4, r * K * 0.1, c[0], c[1], r * K);
        g.addColorStop(0, '#ffffff'); g.addColorStop(1, spiegel ? '#9aa3aa' : (st.lackiert ? far.kuppel || '#e9e6dd' : ROH.kuppel));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(c[0], c[1], r * K, r * K * 0.92, 0, 0, Math.PI * 2); ctx.fill();
      });
    }
    var sch = f.schornstein;
    if (sch && (st.maschine > 0.4 || st.fertig)) {
      var x0 = m.x + sch.x0 * m.L, x1 = m.x + sch.x1 * m.L, bw = m.B * 0.16;
      var z0 = m.zk + sch.y0 * m.hd, z1 = m.zk + sch.y1 * m.hd;
      quader(x0, m.y - bw, z0, x1, m.y + bw, z1, far.schornstein);
      quader(x0, m.y - bw, z1 - 2.5, x1, m.y + bw, z1, '#1b1d20');
      if (!spiegel && st.rauch && Math.random() < 0.35) { var r = P((x0 + x1) / 2, m.y, z1 + 2); I.rauch(r[0], r[1], st.rauchDunkel); }
    }
    if (spiegel) return;
    var ma = f.mast;
    if (ma && (st.technik > 0.5 || st.fertig)) {
      var mx = m.x + ma.x * m.L, mz0 = m.zk + ma.y0 * m.hd, mz1 = m.zk + ma.y1 * m.hd;
      linie([mx, m.y, mz0], [mx, m.y, mz1], '#d8d8d8', 1.4);
      var w = zt.echtT * 2.5;   // Radar dreht sich
      linie([mx - Math.cos(w) * 5, m.y - Math.sin(w) * 5, mz1 - 3], [mx + Math.cos(w) * 5, m.y + Math.sin(w) * 5, mz1 - 3], '#f4f4f4', 1.6);
      if (hell < 0.6 && (st.elektro > 0.5 || st.fertig)) {
        var l = P(mx, m.y, mz1);
        I.licht({ x: l[0], y: l[1], r: 9, farbe: 'rgba(255,255,240,0.8)' });
      }
      // Über die Toppen geflaggt, wenn das Schiff fertig ist
      if (st.flagge || st.fertig) {
        var farben = ['#ff4d4d', '#ffd23f', '#3ec1ff', '#ffffff'];
        var bug = [m.x + m.L, m.y, m.zk + m.top + 4], heck = [m.x, m.y, m.zk + m.top + 4], top = [mx, m.y, mz1];
        [[heck, top], [top, bug]].forEach(function (seg) {
          for (var k = 1; k < 9; k++) {
            var q = k / 9, p = P(seg[0][0] + (seg[1][0] - seg[0][0]) * q, m.y, seg[0][2] + (seg[1][2] - seg[0][2]) * q - Math.sin(q * Math.PI) * 6);
            ctx.fillStyle = farben[k % 4]; ctx.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 3);
          }
        });
      }
    }
  }

  function schiffZeichnen(m, st, schwimmt) {
    var far = st.lackiert ? m.f.farben : ROH;
    if (spiegel) { aufbauten(m, st, far); ausstattung(m, st, far); rumpf(m, st, far, true); return; }
    rumpf(m, st, far, schwimmt);
    aufbauten(m, st, far);
    ausstattung(m, st, far);
    if (st.lackiert && st.sicht >= 1 && m.name) {
      var hellerRumpf = far.rumpf === '#f4f2ec';
      schrift(m.name, m.x + m.L * 0.8, m.y + m.B / 2 * breite(0.8, 0.6), m.zk + m.top * 0.55, 'x', Math.max(6, m.L * 0.022), hellerRumpf ? '#1f3f6b' : '#f2f2f2');
    }
    if (st.schweissen && zt.funkenTempo > 0 && Math.random() < 0.3) {
      var sp = P(m.x + m.L * st.schweissen, m.y + m.B / 2, m.zk + m.top * Math.random());
      I.funken(sp[0], sp[1], 2);
      I.licht({ x: sp[0], y: sp[1], r: 18, farbe: 'rgba(150,200,255,0.5)' });
    }
  }

  // Kleiner Schlepper
  function schlepper(x, y) {
    quader(x - 14, y - 5, WZ, x + 14, y + 5, WZ + 6, '#c8402e', '#3b3f44');
    quader(x - 6, y - 3, WZ + 6, x + 4, y + 3, WZ + 12, '#f0ede4');
    if (Math.random() < 0.06) { var r = P(x - 4, y, WZ + 16); I.rauch(r[0], r[1]); }
  }

  /* ---------- Gebäude ----------------------------------------------------- */
  function sozialgebaeude(s) {
    var S = SOZIAL, nacht = hell < 0.55;
    quader(S.x0, S.y0, 0, S.x1, S.y1, S.h, '#c9c0ae', '#7b6f66');
    fensterReihen(S.x0 + 4, S.x1 - 4, S.y1, 4, S.h - 4, 7, 2, false, nacht);
    schrift('SOZIALGEBÄUDE', (S.x0 + S.x1) / 2, S.y1, S.h - 2, 'x', 8, '#3a3a3a');
    var u = s.ausbau && s.ausbau.umkleide;
    if (u) {   // Anbau mit zusätzlichen Umkleiden
      quader(S.x0, S.y1 + 6, 0, S.x0 + 70, S.y1 + 42, u.done ? 28 : 12, u.done ? '#bdb4a2' : '#a7a097', '#6f655d');
      if (u.done) fensterReihen(S.x0 + 4, S.x0 + 66, S.y1 + 42, 4, 24, 5, 1, false, nacht);
      else for (var x = S.x0; x <= S.x0 + 70; x += 14) linie([x, S.y1 + 42, 0], [x, S.y1 + 42, 26], '#8c7a5a', 1.2);
    }
  }

  function fertigung(s) {
    var F = FERTIGUNG, wand = '#8996a0', zahn = (F.x1 - F.x0) / 5;
    quader(F.x0, F.y0, 0, F.x1, F.y1, F.h, wand, '#77838d');
    // Sheddach: schräge Flächen mit Oberlicht
    for (var k = 0; k < 5; k++) {
      var a = F.x0 + k * zahn, b = a + zahn;
      var q = [[a, F.y0, F.h + 14], [a, F.y1, F.h + 14], [b, F.y1, F.h], [b, F.y0, F.h]];
      flaeche(q, '#a3adb5', normale(q[0], q[1], q[2], [a + zahn / 2, (F.y0 + F.y1) / 2, 0]));
      flaeche([[a, F.y1, F.h], [b, F.y1, F.h], [a, F.y1, F.h + 14]], wand, [0, 1, 0]);
    }
    schrift('FERTIGUNG', (F.x0 + F.x1) / 2, F.y1, F.h - 16, 'x', 14, '#ffffff');
    // Tor zur Werft hin, drinnen liegen fertige Sektionen
    var t0 = F.y0 + 14, t1 = F.y1 - 14;
    fuellen([[F.x1, t0, 0], [F.x1, t1, 0], [F.x1, t1, 42], [F.x1, t0, 42]], '#1e252c');
    linie([F.x1, t0, 42], [F.x1, t1, 42], '#e8c547', 2.5);
    var p = s.projekte.filter(function (x) { return ['paneele', 'sektionen', 'bloecke'].indexOf(x.phase) >= 0; })[0];
    if (p) {
      var fort = p.phase === 'paneele' ? I.anteil(p, 'paneele') * 0.3 : (p.phase === 'sektionen' ? 0.3 + I.anteil(p, 'sektionen') * 0.7 : 1);
      var n = Math.round(fort * 6);
      for (var i = 0; i < n; i++) quader(F.x1 - 22, t0 + 6 + i * 13, 0, F.x1 - 4, t0 + 16 + i * 13, 8 + (i % 2) * 4, '#8b7262');
      if (hell < 0.6) { var g = P(F.x1, (t0 + t1) / 2, 20); I.licht({ x: g[0], y: g[1], r: 60 * K, farbe: 'rgba(255,220,160,0.35)' }); }
      if (!p.gestoppt) {
        var nf = I.figurenZahl(s, 'stahl', 6);
        for (var f = 0; f < nf; f++) {
          var fp = P(F.x1 + 10 + (f % 2) * 12, t0 + 8 + f * 12, 0);
          I.figur(fp[0], fp[1], I.HELM.stahl, f % 2 ? 'schweissen' : 'stehen', zt.animT + f, f % 2 ? 1 : -1, 0.6 + 0.5 * K);
        }
        if (nf && Math.random() < 0.04) I.klang('klonk');
      }
    }
    // Absaugung auf dem Dach
    quader(F.x0 + 14, F.y0 + 12, F.h + 14, F.x0 + 22, F.y0 + 20, F.h + 30, '#5c666e');
    if (p && !p.gestoppt && Math.random() < 0.05) { var r = P(F.x0 + 18, F.y0 + 16, F.h + 32); I.rauch(r[0], r[1]); }
  }

  function stahllager(s) {
    var S = STAHL;
    for (var i = 0; i < 6; i++) {
      var x = S.x0 + (i % 3) * 32, y = S.y0 + Math.floor(i / 3) * 46, h = 6 + ((i * 7) % 5) * 2;
      quader(x, y, 0, x + 26, y + 38, h, '#6f777e', '#9aa3aa');
    }
    // Gabelstapler bringt Platten zur Fertigung, solange dort gearbeitet wird
    var aktiv = s.projekte.some(function (p) { return (p.phase === 'paneele' || p.phase === 'sektionen') && !p.gestoppt; });
    var u = aktiv ? (Math.sin(zt.animT * 0.5) + 1) / 2 : 0.2;
    var x0 = S.x1 + 8, x1 = FERTIGUNG.x1 + 30, gx = x0 + (x1 - x0) * u, gy = 490;
    quader(gx, gy - 7, 0, gx + 16, gy + 7, 8, '#e0a21b');
    quader(gx + 16, gy - 6, 0, gx + 18, gy + 6, 18, '#2a2a2a');
    if (aktiv && Math.cos(zt.animT * 0.5) > 0) quader(gx + 18, gy - 8, 2, gx + 32, gy + 8, 5, '#9aa3aa');
  }

  // Blocklager: fertige Blöcke warten auf die Montage im Dock
  function blocklager(s) {
    var n = 0;
    s.projekte.forEach(function (p) {
      var N = I.bloeckeVon(p);
      if (p.phase === 'bloecke') n += Math.floor(I.anteil(p, 'bloecke') * N + 1e-6);
      if (p.phase === 'dock') n += N - I.platzierteSektionen(p, N);
    });
    n = Math.min(n, 20);
    for (var i = 0; i < n; i++) {
      var spalte = i % 5, reihe = Math.floor(i / 5) % 2, lage = Math.floor(i / 10);
      var x = LAGER.x0 + spalte * 31, y = LAGER.y0 + reihe * 30, z = lage * 15;
      quader(x, y, z, x + 27, y + 26, z + 14, '#8b7262', '#a08676');
    }
  }

  // Selbstfahrender Schwerlasttransporter bringt Blöcke zur Halle
  function blocktransporter(i, x, y, beladen) {
    quader(x, y - 12, 0, x + 44, y + 12, 5, '#3c4650', '#e0b020');
    if (beladen) quader(x + 6, y - 10, 5, x + 38, y + 10, 19, '#8b7262', '#a08676');
  }

  /* ---------- Dockhallen -------------------------------------------------- */
  // Schiff in einer Dockhalle: im Bau, wartend aufs Ausdocken oder gerade beim Ausdocken
  function dockSchiff(s, i, aus) {
    var h = HALLEN[i], g = h.g;
    if (aus && aus.dock === i && aus.drinnen) return aus;
    var p = s.projekte.filter(function (x) { return x.phase === 'dock' && x.dock === i; })[0];
    var st;
    if (p) st = I.zustandFuer(p, { hell: hell });
    else {
      var w = I.stapelWarte().filter(function (x) { return x.dock === i; })[0];
      p = w && WT.Logic.projekt(s, w.id);
      if (!p) return null;
      st = { sicht: 1, stufe: 0, lackiert: true, sektionen: I.bloeckeVon(p) };
    }
    st.sektionen = I.bloeckeVon(p); st.naehte = true;
    var m = masse(p.typ, 0, (g.y0 + g.y1) / 2, -g.t + 4);
    m.x = g.x0 + (g.x1 - g.x0 - m.L) / 2; m.name = p.name;
    return { p: p, m: m, st: st, arbeitet: p.phase === 'dock' && I.aktiv(p, 'dock') };
  }

  function halle(s, i, aus) {
    var h = HALLEN[i], g = h.g, cy = (g.y0 + g.y1) / 2;
    if (i >= s.docks.length) { bauplatz(s, h); return; }
    var e = dockSchiff(s, i, aus);
    var flut = aus && aus.dock === i ? aus : null;
    // 1) Boden um die Grube, Grube mit Wänden und Pallen (Kielstapel)
    var bo = '#a2a8ad';
    fuellen([[h.x0, h.y0, 0], [h.x1, h.y0, 0], [h.x1, g.y0, 0], [h.x0, g.y0, 0]], bo);
    fuellen([[h.x0, g.y1, 0], [h.x1, g.y1, 0], [h.x1, h.y1, 0], [h.x0, h.y1, 0]], bo);
    fuellen([[h.x0, g.y0, 0], [g.x0, g.y0, 0], [g.x0, g.y1, 0], [h.x0, g.y1, 0]], bo);
    fuellen([[g.x0, g.y0, -g.t], [g.x1, g.y0, -g.t], [g.x1, g.y1, -g.t], [g.x0, g.y1, -g.t]], '#4d5257');
    flaeche([[g.x0, g.y0, -g.t], [g.x0, g.y1, -g.t], [g.x0, g.y1, 0], [g.x0, g.y0, 0]], '#6b7177', [1, 0, 0]);
    flaeche([[g.x0, g.y0, -g.t], [g.x1, g.y0, -g.t], [g.x1, g.y0, 0], [g.x0, g.y0, 0]], '#5f656b', [0, 1, 0]);
    for (var x = g.x0 + 18; x < g.x1 - 14; x += 26) quader(x, cy - 5, -g.t, x + 8, cy + 5, -g.t + 5, '#33383d');
    ctx.setLineDash([6 * K, 6 * K]);
    linie([g.x0, g.y1 + 3, 0], [g.x1, g.y1 + 3, 0], '#e8c547', 1.5);
    ctx.setLineDash([]);
    // 2) hintere Wände: Stirnwand immer, Längswand nur bei Halle 1 ganz hoch (sonst Brüstung)
    flaeche([[h.x0, h.y0, 0], [h.x0, h.y1, 0], [h.x0, h.y1, h.h], [h.x0, h.y0, h.h]], '#7d8b97', [1, 0, 0]);
    for (var yy = h.y0 + 10; yy < h.y1; yy += 10) linie([h.x0, yy, 0], [h.x0, yy, h.h], 'rgba(0,0,0,0.12)', 1);
    if (i === 0) {
      flaeche([[h.x0, h.y0, 0], [h.x1, h.y0, 0], [h.x1, h.y0, h.h], [h.x0, h.y0, h.h]], '#74818c', [0, 1, 0]);
      for (var xx = h.x0 + 12; xx < h.x1; xx += 12) linie([xx, h.y0, 0], [xx, h.y0, h.h], 'rgba(0,0,0,0.1)', 1);
      schrift('FEHNWERFT', (h.x0 + h.x1) / 2, h.y0 + 0.5, h.h - 22, 'x', 30, 'rgba(255,255,255,0.85)');
    } else {
      quader(h.x0, h.y0 - 3, 0, h.x1, h.y0, 16, '#6e7b86');
      for (var xs = h.x0; xs <= h.x1 - 5; xs += 67) quader(xs, h.y0 - 5, 0, xs + 5, h.y0, h.h, '#5b6670');
    }
    // 3) Schiff, Gerüst und Leute, Flutwasser
    if (e) {
      schiffZeichnen(e.m, e.st, false);
      if (!flut) dockArbeiter(s, e);
    }
    if (flut && flut.wasser > -g.t + 0.5) {
      var a0 = ctx.globalAlpha;
      ctx.globalAlpha = 0.72;
      fuellen([[g.x0, g.y0, flut.wasser], [g.x1, g.y0, flut.wasser], [g.x1, g.y1, flut.wasser], [g.x0, g.y1, flut.wasser]], '#3f7fa6');
      ctx.globalAlpha = a0;
      if (Math.random() < 0.7) {
        var bp = P(I.zz(g.x0, g.x1), I.zz(g.y0, g.y1), flut.wasser);
        I.teilchen({ x: bp[0], y: bp[1], vx: I.zz(-8, 8), vy: I.zz(-40, -15), g: 0, leben: 0.5, max: 0.5, farbe: '#d8f3ff', r: I.zz(1.2, 2.6), alpha: 0.8 });
      }
    }
    // 4) Brückenkran
    hallenKran(h, i, e);
    // 5) vordere Seite aufgeschnitten: Brüstung, Stützen, Traufträger
    quader(h.x0, h.y1, 0, h.x1, h.y1 + 3, 5, '#6e7b86');
    for (var xv = h.x0; xv <= h.x1 - 5; xv += 67) quader(xv, h.y1, 0, xv + 5, h.y1 + 5, h.h, '#5b6670');
    quader(h.x0, h.y1, h.h - 10, h.x1, h.y1 + 5, h.h, '#5b6670');
    if (i === 1) quader(h.x0, h.y0 - 5, h.h - 10, h.x1, h.y0, h.h, '#5b6670');
    // 6) Torseite zum Hafen: Rahmen, Rolltor (fährt beim Ausdocken hoch), Docktor unten
    var offen = flut ? flut.tor : 0;
    quader(h.x1 - 6, h.y0, 0, h.x1, h.y0 + 6, h.h, '#5b6670');
    quader(h.x1 - 6, h.y1 - 6, 0, h.x1, h.y1, h.h, '#5b6670');
    quader(h.x1 - 6, h.y0, h.h - 20, h.x1, h.y1, h.h, '#8796a2');
    schrift('DOCKHALLE ' + (i + 1), h.x1, (h.y0 + h.y1) / 2, h.h - 9, 'y', 10, '#ffffff');
    var torUnten = 2 + (h.h - 22) * offen;
    if (torUnten < h.h - 21) {
      var a1 = ctx.globalAlpha;
      ctx.globalAlpha = a1 * 0.32;
      fuellen([[h.x1, h.y0 + 6, torUnten], [h.x1, h.y1 - 6, torUnten], [h.x1, h.y1 - 6, h.h - 20], [h.x1, h.y0 + 6, h.h - 20]], '#cfd8de');
      ctx.globalAlpha = a1;
      for (var zl = torUnten; zl < h.h - 20; zl += 8) linie([h.x1, h.y0 + 6, zl], [h.x1, h.y1 - 6, zl], 'rgba(220,230,235,0.35)', 1);
    }
    var docktor = flut ? -g.t * flut.senkung : 0;
    quader(g.x1, g.y0, -g.t, h.x1 + 3, g.y1, docktor, '#3f4850', '#59636c');
    // 7) Dach: offenes Fachwerk, hinten ein Stück Dach, Lampen
    quader(h.x0, h.y0, h.h, h.x1, h.y0 + 18, h.h + 3, '#5d6873');
    for (var xd = h.x0; xd <= h.x1; xd += 44) {
      linie([xd, h.y0, h.h + 1], [xd, h.y1, h.h + 1], '#46515b', 2.4);
      if (hell < 0.6) {
        var lp = P(xd + 22, cy, h.h - 4);
        I.licht({ x: lp[0], y: lp[1], r: 48 * K, farbe: 'rgba(255,226,160,0.38)' });
      }
    }
    linie([h.x0, h.y1, h.h + 1], [h.x1, h.y1, h.h + 1], '#46515b', 3);
    linie([h.x1, h.y0, h.h + 1], [h.x1, h.y1, h.h + 1], '#46515b', 3);
    if (hell < 0.55 && Math.sin(zt.echtT * 3 + i) > 0) {   // Warnlicht auf dem Dach
      var wl = P(h.x1 - 3, h.y0 + 3, h.h + 6);
      I.licht({ x: wl[0], y: wl[1], r: 12, farbe: 'rgba(255,60,40,0.75)' });
    }
  }

  function dockArbeiter(s, e) {
    if (!e.arbeitet || e.p.gestoppt) return;
    var m = e.m, ys = m.y + m.B / 2 + 7, xa = m.x + 6, xb = m.x + m.L * e.st.sicht - 4;
    if (xb - xa < 20) return;
    for (var x = xa; x <= xb; x += 30) linie([x, ys, m.zk], [x, ys, m.zk + m.top + 4], 'rgba(150,130,95,0.95)', 1.1);
    [0.35, 0.85].forEach(function (q) { linie([xa, ys, m.zk + m.top * q], [xb, ys, m.zk + m.top * q], 'rgba(150,130,95,0.95)', 2.2); });
    var n = I.figurenZahl(s, 'stahl', 8);
    for (var i = 0; i < n; i++) {
      var fx = xa + (xb - xa) * ((i + 0.5) / n), fz = m.zk + m.top * (i % 2 ? 0.85 : 0.35);
      var sp = P(fx, ys, fz);
      I.figur(sp[0], sp[1], I.HELM.stahl, 'schweissen', zt.animT * 1.3 + i, i % 3 ? 1 : -1, 0.6 + 0.5 * K);
    }
    if (n && Math.random() < 0.03) I.klang('klonk');
  }

  // Brückenkran: holt Blöcke am hinteren Hallenende und setzt sie im Dock ab
  function hallenKran(h, i, e) {
    var zb = h.h - 16, cy = (h.y0 + h.y1) / 2;
    quader(h.x0, h.y0, zb - 6, h.x1, h.y0 + 5, zb, '#c9a21c');
    quader(h.x0, h.y1 - 5, zb - 6, h.x1, h.y1, zb, '#c9a21c');
    var kx = h.x1 - 80, haken = zb - 24, last = false;
    if (e && e.arbeitet && !e.p.gestoppt && e.st.sicht < 1) {
      var ph = (zt.animT * 0.16 + i * 0.37) % 1, hol = h.x0 + 34;
      var ziel = e.m.x + e.m.L * Math.min(0.95, e.st.sicht + 0.03);
      if (ph < 0.15) { kx = hol; haken = zb - 24 - 50 * Math.sin(ph / 0.15 * Math.PI); last = ph > 0.075; }
      else if (ph < 0.5) { kx = hol + (ziel - hol) * I.weich((ph - 0.15) / 0.35); last = true; }
      else if (ph < 0.65) { kx = ziel; haken = zb - 24 - 50 * Math.sin((ph - 0.5) / 0.15 * Math.PI); last = ph < 0.575; }
      else kx = ziel + (hol - ziel) * I.weich((ph - 0.65) / 0.35);
    }
    if (last) {
      var bl = e.m.L / (e.st.sektionen || 8), bb = e.m.B * 0.45;
      quader(kx + 6 - bl / 2, cy - bb, haken - 16, kx + 6 + bl / 2, cy + bb, haken - 2, '#8b7262', '#a08676');
    }
    linie([kx + 6, cy, zb + 8], [kx + 6, cy, haken], '#2a2a2a', 1);
    quader(kx + 3, cy - 2, haken - 3, kx + 9, cy + 2, haken, '#d23b2a');
    quader(kx, h.y0 + 2, zb, kx + 12, h.y1 - 2, zb + 8, '#e3b51f');
    quader(kx - 3, cy - 9, zb + 8, kx + 15, cy + 9, zb + 14, '#3c4650');
  }

  // Dockhalle 2 noch nicht gebaut: freie Fläche oder Baustelle
  function bauplatz(s, h) {
    var a = s.ausbau && s.ausbau.dockhalle2, A = WT.DATA.ausbau.dockhalle2;
    if (!a) {
      fuellen([[h.x0, h.y0, 0], [h.x1, h.y0, 0], [h.x1, h.y1, 0], [h.x0, h.y1, 0]], '#8a8f6e');
      for (var x = h.x0; x <= h.x1; x += 30) { linie([x, h.y1, 0], [x, h.y1, 9], '#777', 1); linie([x, h.y0, 0], [x, h.y0, 9], '#777', 1); }
      linie([h.x0, h.y1, 8], [h.x1, h.y1, 8], '#999', 1);
      schrift('ERWEITERUNGSFLÄCHE', (h.x0 + h.x1) / 2, (h.y0 + h.y1) / 2, 0, 'x', 16, 'rgba(255,255,255,0.55)');
      return;
    }
    var f = I.klemm(1 - (a.fertig - s.woche) / A.wochen, 0, 1), g = h.g;
    fuellen([[h.x0, h.y0, 0], [h.x1, h.y0, 0], [h.x1, h.y1, 0], [h.x0, h.y1, 0]], '#b4b8bb');
    fuellen([[g.x0, g.y0, -g.t * f], [g.x1, g.y0, -g.t * f], [g.x1, g.y1, -g.t * f], [g.x0, g.y1, -g.t * f]], '#6b5f50');
    var hoch = h.h * I.klemm(f * 1.4 - 0.2, 0, 1);
    if (hoch > 2) {
      for (var xs = h.x0; xs <= h.x1 - 5; xs += 67) {
        quader(xs, h.y0 - 5, 0, xs + 5, h.y0, hoch, '#5b6670');
        quader(xs, h.y1, 0, xs + 5, h.y1 + 5, hoch, '#5b6670');
      }
    }
    turmkran(h.x0 + 230, h.y1 + 22, 170, zt.animT * 0.15);
    schrift('BAUSTELLE · fertig in ' + Math.max(0, a.fertig - s.woche) + ' Wo.', (h.x0 + h.x1) / 2, h.y1 + 8, 0, 'x', 12, '#ffd36b');
  }

  function turmkran(x, y, hoch, winkel) {
    quader(x - 4, y - 4, 0, x + 4, y + 4, hoch, '#e0b020');
    for (var z = 10; z < hoch; z += 14) linie([x + 4, y + 4, z], [x + 4, y + 4, z + 14], '#8a6d10', 1);
    var cx = Math.cos(winkel), cy = Math.sin(winkel);
    linie([x - cx * 40, y - cy * 40, hoch + 4], [x + cx * 150, y + cy * 150, hoch + 4], '#e0b020', 3);
    quader(x - cx * 40 - 6, y - cy * 40 - 6, hoch - 4, x - cx * 40 + 6, y - cy * 40 + 6, hoch + 6, '#6b6f73');
    var tx = x + cx * 110, ty = y + cy * 110, haken = hoch * 0.45 + Math.sin(zt.animT * 0.7) * 20;
    linie([tx, ty, hoch + 4], [tx, ty, haken], '#222', 1);
    quader(tx - 8, ty - 5, haken - 8, tx + 8, ty + 5, haken, '#7d858c');
    if (hell < 0.55 && Math.sin(zt.echtT * 3) > 0) { var l = P(x, y, hoch + 8); I.licht({ x: l[0], y: l[1], r: 12, farbe: 'rgba(255,60,40,0.75)' }); }
  }

  /* ---------- Ausrüstungspier mit Kaikran ---------------------------------- */
  function pier(s) {
    quader(KAI - 2, PIER.y0, -9, PIER.x0, PIER.y1, 2, '#8d9298', '#a5aaaf');
    quader(PIER.x0, PIER.y0, -9, PIER.x1, PIER.y1, 2, '#8d9298', '#a5aaaf');
    for (var x = PIER.x0 + 10; x < PIER.x1; x += 40) {
      quader(x, PIER.y1 - 5, 2, x + 4, PIER.y1 - 1, 6, '#26292d');
      quader(x + 14, PIER.y1, -8, x + 24, PIER.y1 + 2, 0, '#1b1b1b');
    }
    for (var xl = PIER.x0 + 40; xl < PIER.x1; xl += 120) {
      linie([xl, PIER.y0 + 4, 2], [xl, PIER.y0 + 4, 34], '#3a3f44', 1.2);
      if (hell < 0.6) { var l = P(xl, PIER.y0 + 4, 34); I.licht({ x: l[0], y: l[1], r: 40 * K, farbe: 'rgba(255,230,170,0.45)' }); }
    }
    schrift('AUSRÜSTUNGSPIER', PIER.x0 + 120, PIER.y1, -2, 'x', 9, '#ffffff');
    kranTurm();
  }
  var KRAN = { x: 900, y: -141, h: 250 };
  function kranTurm() {
    quader(KRAN.x - 6, KRAN.y - 6, 2, KRAN.x + 6, KRAN.y + 6, KRAN.h, '#2f6fb0');
    for (var z = 10; z < KRAN.h; z += 16) linie([KRAN.x + 6, KRAN.y + 6, z], [KRAN.x + 6, KRAN.y - 6, z + 16], '#1d4a78', 1);
  }
  // Ausleger über den Schiffen (wird nach den Schiffen gezeichnet, er ist höher als sie)
  function kranAusleger(s) {
    var arbeit = s.projekte.some(function (p) { return (p.phase === 'ausruestung' || p.phase === 'nachbesserung') && !p.gestoppt; });
    var w = 1.75 + Math.sin(zt.animT * 0.12) * (arbeit ? 0.45 : 0.05);
    var cx = Math.cos(w), cy = Math.sin(w), z = KRAN.h + 6;
    quader(KRAN.x - 9, KRAN.y - 9, KRAN.h, KRAN.x + 9, KRAN.y + 9, KRAN.h + 12, '#2f6fb0', '#e9e5da');
    linie([KRAN.x - cx * 45, KRAN.y - cy * 45, z], [KRAN.x + cx * 170, KRAN.y + cy * 170, z + 10], '#2f6fb0', 3.2);
    linie([KRAN.x, KRAN.y, z + 26], [KRAN.x + cx * 170, KRAN.y + cy * 170, z + 10], '#2f6fb0', 1);
    quader(KRAN.x - cx * 45 - 7, KRAN.y - cy * 45 - 7, z - 10, KRAN.x - cx * 45 + 7, KRAN.y - cy * 45 + 7, z + 4, '#6b6f73');
    var tx = KRAN.x + cx * 150, ty = KRAN.y + cy * 150;
    var haken = arbeit ? 70 + Math.sin(zt.animT * 0.5) * 40 : z - 30;
    linie([tx, ty, z + 8], [tx, ty, haken], '#222', 1);
    if (arbeit) quader(tx - 7, ty - 6, haken - 12, tx + 7, ty + 6, haken, '#3f7f6a');
    if (hell < 0.55 && Math.sin(zt.echtT * 3 + 1) > 0) { var l = P(KRAN.x, KRAN.y, z + 18); I.licht({ x: l[0], y: l[1], r: 12, farbe: 'rgba(255,60,40,0.75)' }); }
  }

  /* ---------- Schiffe im Hafen: Bewegung ----------------------------------- */
  function amPier(p) { return p.phase !== 'planung' && WT.Logic.ablaufIndex(p.phase) < 0; }

  // Liegeplatz quer zum Pier: Platz 2 liegt im Päckchen außen am ersten Schiff
  function liegeY(s, p) {
    var B = masse(p.typ, 0, 0, 0).B, y = PIER.y1 + 4 + B / 2;
    if (p.kai === 1 && p.phase !== 'probefahrt') {
      var q = s.projekte.filter(function (x) { return x !== p && x.kai === 0 && amPier(x) && x.phase !== 'probefahrt'; })[0];
      if (q) y = PIER.y1 + 4 + masse(q.typ, 0, 0, 0).B + 8 + B / 2;
    }
    return y;
  }

  function ausdocken(s, dt) {
    var sl = I.stapellauf();
    if (!sl) return null;
    sl.t += dt;
    var t = sl.t, i = sl.dock || 0, g = HALLEN[i].g, p = WT.Logic.projekt(s, sl.projekt);
    var m = masse(sl.typ, 0, 0, 0), dockY = (g.y0 + g.y1) / 2, dockX = g.x0 + (g.x1 - g.x0 - m.L) / 2;
    var zielY = p ? liegeY(s, p) : PIER.y1 + 4 + m.B / 2;
    var wasser = -g.t + (WZ + g.t) * I.weich((t - 0.6) / 3.6);
    if (t > 9.8) wasser = WZ - (WZ + g.t) * I.weich((t - 9.8) / 1.1);
    // Im Dock hebt das Flutwasser das Schiff von den Pallen, draußen liegt es tiefer im Wasser
    var kiel = -g.t + 4 + 4 * I.weich((t - 2.6) / 1.4);
    kiel += (kielSchwimmend(m) - kiel) * I.weich((t - 6.2) / 2.4);
    var oben = P(g.x1, dockY, 20);
    if (t > 0.3 && !sl.isoVentile) { sl.isoVentile = true; I.klang('wasser'); I.schwebeText('Flutventile auf!', oben[0], oben[1] - 20, '#bfe9ff', 24); }
    if (t > 0.3 && t < 4.5) {
      for (var k = 0; k < 3; k++) {
        var q = P(g.x1 - 2, dockY + I.zz(-g.t, g.t), -6 - k * 8);
        I.teilchen({ x: q[0], y: q[1], vx: I.zz(-150, -80), vy: I.zz(-70, -20), g: 260, leben: 0.6, max: 0.6, farbe: '#d8f3ff', r: I.zz(1.5, 3), alpha: 0.8 });
      }
    }
    if (t > 3.2 && !sl.isoSchwimmt) { sl.isoSchwimmt = true; var sp = P(dockX + m.L / 2, dockY, 90); I.schwebeText('Sie schwimmt!', sp[0], sp[1], '#ffffff', 28); }
    var tor = I.weich((t - 4.2) / 1.4), senkung = I.weich((t - 4.6) / 1);
    if (t > 9.8) { tor = 1 - I.weich((t - 9.8) / 1); senkung = 1 - I.weich((t - 9.8) / 0.8); }
    if (t > 5.2 && !sl.isoHupe) { sl.isoHupe = true; I.wackeln(0.3); I.klang('horn'); var hp = P(dockX + m.L, dockY, 130); I.schwebeText('TUUUUUT!', hp[0], hp[1], '#ffe08a', 34); }
    if (t > 5.6 && t < 9.5) {
      sl.isoFeuer = (sl.isoFeuer || 0) - dt;
      if (sl.isoFeuer <= 0) { var fp = P(I.zz(800, 1100), I.zz(-250, 150), I.zz(220, 300)); I.feuerwerk(fp[0], fp[1]); sl.isoFeuer = I.zz(0.25, 0.6); }
    }
    if (t > 7 && !sl.isoKonfetti) { sl.isoKonfetti = true; I.klang('jubel'); var kp = P(KAI - 20, 330, 10); I.konfetti(kp[0], kp[1], 140); }
    var x = dockX + (PIER_X - dockX) * I.weich((t - 5.8) / 3.2);
    var y = dockY + (zielY - dockY) * I.weich((t - 9) / 1.7);
    m.x = x; m.y = y; m.zk = kiel; m.name = sl.name;
    if (t >= sl.dauer) {
      schiffe[sl.projekt] = { x: PIER_X, y: zielY };
      I.stapellaufEnde();
    }
    return { p: p, m: m, dock: i, wasser: wasser, tor: tor, senkung: senkung, drinnen: x < KAI - 30,
      st: { sicht: 1, stufe: 0, lackiert: true, fertig: false, rauch: t > 5.8 }, faehrt: t > 5.8 && t < 10.8 };
  }

  // Alle schwimmenden Schiffe: Position fortschreiben, Liste zum Zeichnen
  function schwimmer(s, dt, tempo, aus, z) {
    var liste = [], warte = I.stapelWarte();
    s.projekte.forEach(function (p) {
      if (!amPier(p) || (aus && aus.p === p)) return;
      if (warte.some(function (w) { return w.id === p.id; })) return;
      var zielY = liegeY(s, p), zielX = p.phase === 'probefahrt' && p.probefahrtRest > 0 ? AUSSER : PIER_X;
      var r = schiffe[p.id] || (schiffe[p.id] = { x: PIER_X, y: zielY });
      var v = 170 * Math.max(1, tempo) * dt, faehrt = false;
      if (Math.abs(zielY - r.y) > 0.5 && Math.abs(r.x - PIER_X) < 2) { r.y += I.klemm(zielY - r.y, -v * 0.3, v * 0.3); faehrt = true; }
      else if (Math.abs(zielX - r.x) > 1) { r.x += I.klemm(zielX - r.x, -v, v); faehrt = true; }
      if (r.x > AUSSER - 5) return;
      var m = masse(p.typ, r.x, r.y, 0);
      m.zk = kielSchwimmend(m) + Math.sin(zt.echtT * 1.6 + p.id) * (s.wetter === 'sturm' ? 2.2 : 0.8);
      m.name = p.name;
      var st = I.zustandFuer(p, z);
      st.rauch = faehrt || p.phase === 'probefahrt';
      st.rauchDunkel = p.ergebnis && p.ergebnis.some(function (b) { return b.gewerk === 'maschine' && !b.ok; });
      liste.push({ p: p, m: m, st: st, faehrt: faehrt, arbeitet: !faehrt && (p.phase === 'ausruestung' || p.phase === 'nachbesserung') && !p.gestoppt });
    });
    if (aus && !aus.drinnen) liste.push(aus);
    geister = geister.filter(function (g) {
      g.x += 150 * dt;
      var m = masse(g.typ, g.x, g.y, 0);
      m.zk = kielSchwimmend(m);
      liste.push({ m: m, st: { sicht: 1, stufe: 1, maschine: 1, elektro: 1, technik: 1, lackiert: true, fertig: true, flagge: true, rauch: true }, faehrt: true });
      return g.x < AUSSER;
    });
    return liste.sort(function (a, b) { return a.m.y - b.m.y; });
  }

  function schwimmerZeichnen(e, s) {
    schiffZeichnen(e.m, e.st, true);
    var m = e.m;
    // Bugwelle und Kielwasser
    if (e.faehrt) {
      var bw = P(m.x + m.L, m.y, WZ);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(bw[0], bw[1], 10 * K, 4 * K, 0, 0, Math.PI * 2); ctx.fill();
      schlepper(m.x + m.L + 28, m.y);
      schlepper(m.x - 28, m.y);
    }
    if (!e.arbeitet) return;
    // Ausrüster an Deck, einer läuft auf dem Pier
    var gewerke = ['maschine', 'elektro', 'technik', 'innenausbau'].filter(function (g) { return I.aktiv(e.p, g); });
    var k = 0;
    gewerke.forEach(function (g) {
      var n = I.figurenZahl(s, g, 3);
      for (var i = 0; i < n; i++, k++) {
        var gehen = k % 3 === 0, fx = m.x + m.L * (0.12 + (k * 0.17) % 0.72) + (gehen ? Math.sin(zt.animT * 0.6 + k) * 14 : 0);
        var fp = P(fx, m.y + m.B * (k % 2 ? 0.32 : 0.1), m.zk + m.top);
        I.figur(fp[0], fp[1], I.HELM[g], gehen ? 'gehen' : (g === 'elektro' || g === 'maschine' ? 'schweissen' : 'stehen'), zt.animT + k, k % 2 ? 1 : -1, 0.55 + 0.45 * K);
      }
    });
    if (gewerke.length && e.p.kai !== 1) {
      var px = PIER.x0 + 40 + (Math.sin(zt.animT * 0.3) + 1) / 2 * (PIER.x1 - PIER.x0 - 80);
      var pp = P(px, PIER.y0 + 12, 2);
      I.figur(pp[0], pp[1], I.HELM[gewerke[0]], 'gehen', zt.animT, Math.cos(zt.animT * 0.3) > 0 ? 1 : -1, 0.55 + 0.45 * K);
    }
    if (zt.funkenTempo > 0 && Math.random() < 0.06) {
      var fu = P(m.x + m.L * I.zz(0.3, 0.8), m.y + m.B / 2, m.zk + m.top + I.zz(5, 30));
      I.funken(fu[0], fu[1], 3);
    }
  }

  // Spiegelbilder der schwimmenden Schiffe, nur auf dem Wasser
  function spiegelbilder(liste) {
    ctx.save();
    pfad([[KAI, HORIZONT - KAI, WZ], [UFER, HORIZONT - UFER, WZ], [UFER, 3000, WZ], [KAI, 3000, WZ]]);
    ctx.clip();
    ctx.globalAlpha = 0.16;
    spiegel = true;
    liste.forEach(function (e) { if (e.m.x > KAI - 10) schiffZeichnen(e.m, e.st, true); });
    spiegel = false;
    ctx.restore();
  }

  function beschriftung(liste, s, aus) {
    var alle = liste.slice();
    HALLEN.forEach(function (h, i) { if (i < s.docks.length) { var e = dockSchiff(s, i, aus); if (e) alle.push(e); } });
    alle.forEach(function (e) {
      if (!e.p) return;
      var m = e.m, oben = e.p.phase === 'dock' || (e.st.stufe || 0) < 0.05 ? m.top + 14 : m.f.oben * m.hd + 10;
      var aussen = e.p.kai === 1 && m.y > PIER.y1 + 10 + m.B / 2;   // Päckchen: Schild unter den Rumpf
      var a = aussen ? P(m.x + m.L * 0.45, m.y + m.B / 2, m.zk) : P(m.x + m.L / 2, m.y, m.zk + oben);
      if (aussen) a[1] += 22;
      ctx.font = '600 12px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      var name = '„' + e.p.name + '"' + (aussen ? ' · Pierplatz 2' : '');
      ctx.strokeText(name, a[0], a[1]);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(name, a[0], a[1]);
      ctx.textAlign = 'left';
      var p = e.p, y = aussen ? a[1] + 22 : a[1] - 18;
      if (p.gestoppt) I.schild('🛑 Stillstand', a[0], y);
      else if (p.wartetAuf && p.wartetAuf.length && p.phase !== 'dock') I.schild('⏳ Wartet auf Material/Leute', a[0], y);
      else if (p.wartetAufKai) I.schild('⏳ Kai belegt', a[0], y);
      else if (p.phase === 'ueberfuehrung') I.schild('⚓ Wartet auf die Emsüberführung', a[0], y);
    });
  }

  /* ---------- Szene --------------------------------------------------------- */
  function szene(s, dt, tempo, z, wetter) {
    I = WT.Render.intern;
    ctx = I.ctx();
    zt = I.zeit();
    einpassen();
    sonneSetzen(z);
    var aus = ausdocken(s, dt);
    var liste = schwimmer(s, dt, tempo, aus, z);

    horizont(wetter);
    boden(s, wetter);
    wellen();
    binnenschiff(dt);
    hinterland(s);
    wolkenSchattenZeichnen(dt, wetter);
    schattenStart();
    HALLEN.forEach(function (h, i) { if (i < s.docks.length) schattenKasten(h.x0, h.y0, h.x1, h.y1, h.h * 0.7); });
    schattenKasten(FERTIGUNG.x0, FERTIGUNG.y0, FERTIGUNG.x1, FERTIGUNG.y1, FERTIGUNG.h + 8);
    schattenKasten(SOZIAL.x0, SOZIAL.y0, SOZIAL.x1, SOZIAL.y1, SOZIAL.h);
    schattenKasten(KRAN.x - 6, KRAN.y - 6, KRAN.x + 6, KRAN.y + 6, KRAN.h);
    schattenZeigen();
    spiegelbilder(liste);

    sozialgebaeude(s);
    halle(s, 0, aus);
    var hallenSchiff1 = s.projekte.some(function (p) { return p.phase === 'dock' && p.dock === 0 && I.aktiv(p, 'dock'); });
    blocktransporter(0, 160 + (Math.sin(zt.animT * 0.35) + 1) / 2 * 360, STRASSE[0], hallenSchiff1 && Math.cos(zt.animT * 0.35) > 0);
    pier(s);
    liste.forEach(function (e) { if (e.m.y < 190) schwimmerZeichnen(e, s); });
    kranAusleger(s);
    halle(s, 1, aus);
    liste.forEach(function (e) { if (e.m.y >= 190) schwimmerZeichnen(e, s); });
    var hallenSchiff2 = s.projekte.some(function (p) { return p.phase === 'dock' && p.dock === 1 && I.aktiv(p, 'dock'); });
    blocktransporter(1, 160 + (Math.sin(zt.animT * 0.3 + 2) + 1) / 2 * 360, STRASSE[1], hallenSchiff2 && Math.cos(zt.animT * 0.3 + 2) > 0);
    blocklager(s);
    stahllager(s);
    fertigung(s);
    beschriftung(liste, s, aus);
  }

  /* ---------- Schnittstelle --------------------------------------------- */
  // Wo Texte zu Signalen erscheinen
  function ort(name) {
    if (!I) { I = WT.Render.intern; ctx = I.ctx(); einpassen(); }
    if (name === 'fertigung') return P(80, 420, 90);
    if (name === 'dock') return P(400, 140, 150);
    return P(860, -60, 150);
  }

  function signal(sig, s) {
    if (sig.typ === 'ablieferung') {
      var r = schiffe[sig.projekt];
      var p = WT.Logic.projekt(s, sig.projekt);
      geister.push({ typ: sig.typSchiff, x: Math.min(r ? r.x : PIER_X, PIER_X), y: r ? r.y : PIER.y1 + 40 });
      delete schiffe[sig.projekt];
      if (p) delete schiffe[p.id];
    }
  }

  WT.RenderIso = { szene: szene, ort: ort, signal: signal };
})(typeof window !== 'undefined' ? window : globalThis);
