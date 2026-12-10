/* ==========================================================================
   Werft-Tycoon – Bedienoberfläche (Panels, Knöpfe, Entscheidungsfenster).
   Liest den Spielstand und ruft für jede Aktion WT.Main.aktion(...) auf.
   ========================================================================== */
(function (root) {
  'use strict';
  var WT = root.WT = root.WT || {};
  var D = WT.DATA, L = WT.Logic;

  var el = {};
  var lieferWahl = null;        // Auswahl im Lieferantenfenster
  var modalSchluessel = null;   // damit das Fenster nicht bei jedem Update flackert

  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function kw(woche) { var k = L.kalender(woche); return 'KW ' + k.kw + '/' + k.jahr; }
  function prozent(x) { return Math.round(Math.max(0, Math.min(1, x)) * 100); }

  function init() {
    ['w-geld', 'w-kredit', 'w-ruf', 'w-zeit', 'w-wetter', 'projekte', 'angebote', 'personal', 'log', 'modal', 'modal-box', 'pause-hinweis', 'pause-grund', 'leiste'].forEach(function (id) { el[id] = $(id); });
    // Ein Klick-Verteiler für alle Knöpfe mit data-aktion
    document.body.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-aktion]');
      if (!b || b.disabled) return;
      if (WT.Sound) WT.Sound.spiele('klick');
      klick(b.dataset);
    });
    werftMaus();
    // Schalter und Regler im Einstellungsfenster
    el['modal-box'].addEventListener('change', function (ev) {
      var e = ev.target.dataset.einst;
      if (!e) return;
      WT.Main.einstellungSetzen(e, ev.target.type === 'checkbox' ? ev.target.checked : Number(ev.target.value));
      if (WT.Sound) WT.Sound.spiele('klick');
    });
  }

  function klick(d) {
    var M = WT.Main;
    switch (d.aktion) {
      case 'annehmen':
        M.aktion(function (s) { return L.annehmen(s, Number(d.id)); });
        break;
      case 'personal':
        M.aktion(function (s) { return L.personalAendern(s, d.gewerk, d.art, Number(d.delta)); });
        break;
      case 'tempo':
        M.aktion(function (s) { return L.tempoSetzen(s, Number(d.id), d.wert); });
        break;
      case 'partner':
        M.aktion(function (s) { return L.partnerBestellen(s, Number(d.id), d.partner); });
        break;
      case 'standort':
        M.aktion(function (s) { return L.standortStarten(s, d.ort, d.id); });
        break;
      case 'rueckkauf':
        M.aktion(function (s) { return L.staatsanteilZurueckkaufen(s); });
        break;
      case 'ausbau':
        M.aktion(function (s) { return L.ausbauen(s, d.id); });
        break;
      case 'kredit':
        M.aktion(function (s) { return d.art === 'auf' ? L.kreditAufnehmen(s) : L.kreditTilgen(s); });
        break;
      case 'liefer':
        lieferWahl[d.material] = d.lieferant;
        modalSchluessel = null;
        aktualisieren(M.stand());
        break;
      case 'bestellen':
        M.aktion(function (s) { return L.lieferantenWaehlen(s, lieferWahl); });
        break;
      case 'option':
        M.aktion(function (s) { return L.entscheiden(s, Number(d.index)); });
        break;
      case 'neustart':
        frageOffen = false;
        M.neustart(true);
        break;
      case 'neustart-nein':
        frageOffen = false;
        modalSchluessel = null;
        aktualisieren(M.stand());
        break;
      case 'halle':
        WT.Render.halleZeigen(Number(d.id));
        hallenwahl(M.stand());
        break;
      case 'werft-zu':
        tippZeigen(null);
        break;
      case 'zoom':
        if (!iso()) break;
        if (d.wert === 'ganz') WT.RenderIso.kamera.ganz(); else WT.RenderIso.kamera.zoomen(d.wert === 'rein' ? 1.5 : 1 / 1.5);
        kameraGeaendert();
        break;
      case 'ansicht':
        tippZeigen(null);
        M.einstellungSetzen('ansicht', WT.Render.modus(WT.Render.modus() === 'iso' ? 'seite' : 'iso'));
        hallenwahl(M.stand());
        break;
      case 'bericht-zu':
        M.aktion(function (s) { s.bericht = null; return { ok: true }; });
        break;
      case 'stufe':
        M.einstellungSetzen('stufe', d.id);
        modalSchluessel = null;
        aktualisieren(M.stand());
        break;
      case 'hilfe-zu':
        modalSchluessel = null;
        hilfeOffen = false;
        einstOffen = false;
        aktualisieren(M.stand());
        break;
      case 'weiter':
        M.weiter();
        break;
      case 'einklappen':     // Entscheidung kurz wegklappen, Spiel bleibt pausiert
        eingeklappt = true;
        modalSchluessel = null;
        aktualisieren(M.stand());
        break;
      case 'aufklappen':
        eingeklappt = false;
        modalSchluessel = null;
        aktualisieren(M.stand());
        break;
    }
  }

  /* ---------- Kopfzeile -------------------------------------------------- */
  function kreditKnopf(s, art, text, klasse) {
    var geht = art === 'auf' ? s.kredit < L.kreditLinie(s) : s.kredit > 0 && s.geld > 0;
    return '<button class="' + (klasse || '') + '" data-aktion="kredit" data-art="' + art + '" title="' + L.euro(D.finanzen.kreditSchritt) + (art === 'auf' ? ' aufnehmen' : ' tilgen') + '"' +
      (geht ? '' : ' disabled') + '>' + text + '</button>';
  }
  function kopf(s) {
    var b = s.bilanz, saldo = b.lohn + b.fix + b.zinsen + b.material + b.einnahmen + b.sonstiges;
    el['w-geld'].innerHTML = '<span class="label" title="So weit darf das Konto kurz ins Minus. Darunter springt die Bank mit Notkredit ein, solange die Kreditlinie reicht.">Kontostand · Dispo ' + L.euro(L.dispoRahmen(s)) + '</span><b class="' + (s.geld < 0 ? 'minus' : '') + '">' +
      L.euro(s.geld) + '</b><small class="' + (saldo < 0 ? 'minus' : 'plus') + '">' + (saldo >= 0 ? '+' : '') + L.euro(saldo) + '/Wo</small>';
    var linie = L.kreditLinie(s), idx = s.preisIndex;
    el['w-kredit'].innerHTML = '<span class="label" title="Baukredit: rund 6 % Zinsen im Jahr. Die Kreditlinie wächst mit Ruf und offenen Restzahlungen deiner Kunden.">Baukredit · Linie ' + L.euro(linie) + '</span>' +
      '<b>' + L.euro(s.kredit) + '</b>' +
      kreditKnopf(s, 'auf', '+', 'mini') + kreditKnopf(s, 'ab', '−', 'mini') +
      ' <span class="index ' + (idx > 1.05 ? 'teuer' : (idx < 0.95 ? 'billig' : '')) + '" title="Materialpreis-Index. Bezahlt wird bei Lieferung zum Tagespreis, außer beim Festpreis-Lieferanten.">Material ' + Math.round(idx * 100) + ' %</span>';
    el['w-ruf'].innerHTML = '<span class="label">Ruf</span><b>' + Math.round(s.ruf) + '</b> / 100<div class="rufbalken"><i style="width:' + s.ruf + '%"></i></div>';
    el['w-zeit'].innerHTML = '<span class="label">Datum</span><b>' + kw(s.woche) + '</b>';
    var w = D.wetter.arten[s.wetter];
    el['w-wetter'].innerHTML = '<span class="label">Wetter an der Ems</span><b>' + w.icon + ' ' + w.name + '</b>';
  }

  /* ---------- Projekte --------------------------------------------------- */
  var PIPELINE = D.ablauf.map(function (a) { return [a.id, a.name]; }).concat([['ausruestung', 'Ausrüstung'], ['ueberfuehrung', 'Ems'], ['probefahrt', 'Probefahrt']]);
  var RUMPF = ['paneele', 'sektionen', 'bloecke', 'dock'];   // in der Karte zu einer Zeile zusammengefasst

  function paketStatus(s, p, paket) {
    var a = p.arbeit[paket];
    if (L.fertig(p, paket)) return ['ok', '✓ fertig'];
    if (paket === 'dock' && p.wartetAufDock) return ['warn', '⏳ wartet auf freies Dock'];
    var mat = p.material[D.pakete[paket].material];
    var aktivListe = L.aktivePakete(p);
    if (aktivListe.indexOf(paket) < 0) return ['', 'später'];
    if (p.gestoppt || p.stopp > 0) return ['warn', '🛑 Stillstand'];
    if (mat && !mat.da) return ['warn', '⏳ Material ' + kw(mat.ankunft)];
    if (paket === 'technik' && p.arbeit.elektro.ist < p.arbeit.elektro.soll * 0.5) return ['warn', '⏳ wartet auf Elektro'];
    var g = L.GEWERK_VON[paket];
    if (s.personal[g].stamm + s.personal[g].leih === 0) return ['warn', '⚠ keine Leute'];
    if (p.wartetAuf && p.wartetAuf.indexOf(paket) >= 0) return ['warn', '⏳ alle Leute am anderen Schiff'];
    return ['', 'läuft (' + Math.round(a.soll - a.ist) + ' MW offen)'];
  }

  function launeText(w) { return w >= 0.6 ? 'ändert gern noch was' : (w >= 0.4 ? 'ab und zu Sonderwünsche' : 'weiß, was er will'); }

  // Vertragsdaten oben in der Auftragskarte, so wie bei der Anfrage
  function vertragKopf(s, p) {
    var T = D.schiffe[p.typ], rest = p.frist - s.woche;
    var preis = p.preis * (1 + p.preisAenderung) * (1 - p.nachlass);
    var aenderung = [];
    if (p.preisAenderung) aenderung.push((p.preisAenderung > 0 ? '+' : '−') + Math.round(Math.abs(p.preisAenderung) * 100) + ' % Änderung');
    if (p.nachlass) aenderung.push('−' + Math.round(p.nachlass * 100) + ' % Nachlass');
    var strafeBisher = rest < 0 ? Math.min(-rest * p.strafe, p.preis * T.maxStrafeAnteil) : 0;
    var felder = [
      ['Preis', L.euro(preis) + (aenderung.length ? '<small>' + aenderung.join(', ') + '</small>' : '')],
      ['Anzahlung erhalten', L.euro(p.anzahlung)],
      ['Bei Ablieferung', L.euro(preis - p.anzahlung - strafeBisher) + (strafeBisher ? '<small>nach Strafe</small>' : '')],
      ['Frist', kw(p.frist) + '<small class="' + (rest < 0 ? 'frist-spaet' : (rest < 6 ? 'frist-knapp' : '')) + '">' + (rest >= 0 ? 'noch ' + rest + ' Wo.' : Math.abs(rest) + ' Wo. drüber!') + '</small>'],
      ['Strafe pro Woche', L.euro(p.strafe) + (strafeBisher ? '<small class="frist-spaet">bisher ' + L.euro(strafeBisher) + '</small>' : '<small>max. ' + L.euro(p.preis * T.maxStrafeAnteil) + '</small>')],
      ['Qualität min.', p.minQualitaet + '<small>je Gewerk</small>']
    ];
    return '<div class="titel"><b>' + T.name + ' „' + esc(p.name) + '"</b><span class="klein">' + esc(p.kunde) + ' · Kunde ' + launeText(p.wankelmut) + '</span></div>' +
      '<div class="vertrag">' + felder.map(function (f) { return '<span><small>' + f[0] + '</small><b>' + f[1] + '</b></span>'; }).join('') + '</div>';
  }

  function projektKarte(s, p) {
    var T = D.schiffe[p.typ];
    var phaseIdx = p.phase === 'nachbesserung' ? PIPELINE.length - 2 : -1;
    PIPELINE.forEach(function (ph, i) { if (ph[0] === p.phase) phaseIdx = i; });
    var pipe = PIPELINE.map(function (ph, i) {
      var cls = i < phaseIdx ? 'fertig' : (i === phaseIdx ? 'jetzt' : '');
      var name = (p.phase === 'nachbesserung' && ph[0] === 'ausruestung') ? 'Nachbesserung' : ph[1];
      return '<span class="' + cls + '">' + name + '</span>';
    }).join('');

    function zeile(name, ist, soll, st) {
      return '<span>' + name + '</span><div class="balken"><i style="width:' + prozent(soll ? ist / soll : 1) + '%"></i></div><span class="status ' + st[0] + '" title="' + esc(st[1]) + '">' + st[1] + '</span>';
    }
    // Rumpf = Paneele + Sektionen + Blöcke + Dockmontage; Status kommt vom gerade laufenden Teil
    var rIst = 0, rSoll = 0, rAktiv = null;
    RUMPF.forEach(function (k) { rIst += p.arbeit[k].ist; rSoll += p.arbeit[k].soll; if (!rAktiv && !L.fertig(p, k)) rAktiv = k; });
    var rSt = rAktiv ? paketStatus(s, p, rAktiv) : ['ok', '✓ fertig'];
    if (rAktiv && rSt[1].indexOf('läuft') === 0) rSt = ['', D.pakete[rAktiv].name + ': ' + rSt[1].replace('läuft (', '').replace(')', '')];
    var zeilen = zeile('Rumpf (Stahl)', rIst, rSoll, rSt);
    ['leitungen'].concat(L.AUSRUESTUNG).forEach(function (k) {
      zeilen += zeile(D.pakete[k].name, p.arbeit[k].ist, p.arbeit[k].soll, paketStatus(s, p, k));
    });

    var qual = '';
    L.GEWERKE.forEach(function (g) {
      var q = L.qualitaet(p, g), hat = p.qual[g].menge > 0;
      qual += '<span>' + D.gewerke[g].name + '</span><div class="balken q' + (hat && q < p.minQualitaet ? ' schwach' : '') + '"><i style="width:' + (hat ? q : 0) + '%"></i><span class="marke" style="left:' + p.minQualitaet + '%"></span></div>' +
        '<span class="status">' + (hat ? Math.round(q) : '–') + ' / min. ' + p.minQualitaet + '</span>';
    });

    var chips = Object.keys(p.material).map(function (m) {
      var mat = p.material[m], Lf = L.lieferant(mat.lieferant);
      var cls = mat.da ? 'da' : (mat.gemeldet ? 'spaet' : '');
      var text = D.material[m].name + ': ' + (mat.da ? '✓ da' : kw(mat.ankunft));
      return '<span class="chip ' + cls + '" title="' + esc(Lf.name) + '">' + esc(text) + '</span>';
    }).join('');

    var tempo = tempoKnoepfe(s, p);

    // Partnerwerften: Module bestellen oder Ankunft anzeigen
    var spaet = ['ausruestung', 'ueberfuehrung', 'probefahrt', 'nachbesserung'].indexOf(p.phase) >= 0;
    var partner = Object.keys(D.partner).map(function (id) {
      var P = D.partner[id], x = p.partner && p.partner[id];
      if (x) chips += '<span class="chip ' + (x.da ? 'da' : '') + '">' + esc(P.modul) + ': ' + (x.da ? '✓ da' : kw(x.ankunft)) + '</span>';
      if (x || spaet) return '';
      return '<button data-aktion="partner" data-id="' + p.id + '" data-partner="' + id + '" title="' + esc(P.text) + '">🏭 ' + esc(P.modul) + ' aus ' + esc(P.name) + ' · ' + L.euro(L.partnerKosten(p, id)) +
        ' · −' + Math.round(P.anteil * 100) + ' % ' + esc(D.pakete[P.paket].name) + '</button>';
    }).join('');

    return '<div class="projekt">' + vertragKopf(s, p) +
      '<div class="pipeline">' + pipe + '</div>' +
      '<div class="spalten"><div><h3>Arbeit (MW = Mann-Wochen)</h3><div class="zeilen">' + zeilen + '</div></div>' +
      '<div><h3>Qualität (weiße Marke = Vertrag)</h3><div class="zeilen">' + qual + '</div></div></div>' +
      '<div class="chips">' + chips + '</div>' +
      '<div class="tempo"><span class="klein">Arbeitstempo:</span>' + tempo + '</div>' +
      (partner ? '<div class="tempo partner"><span class="klein">Partnerwerften:</span>' + partner + '</div>' : '') +
      '</div>';
  }

  function tempoKnoepfe(s, p) {
    return Object.keys(D.tempo).map(function (t) {
      var verboten = t === 'druck' && s.krise && s.krise.staat && !s.krise.zurueckgekauft;   // Auflage des Staates
      return '<button data-aktion="tempo" data-id="' + p.id + '" data-wert="' + t + '" class="' + (p.tempo === t ? 'aktiv' : '') + '"' +
        (verboten ? ' disabled title="Auflage des Staates"' : '') + '>' + D.tempo[t].name + '</button>';
    }).join('');
  }

  function projekte(s) {
    var html = s.projekte.map(function (p) { return projektKarte(s, p); }).join('');
    el.projekte.innerHTML = html || '<p class="leer">Kein Schiff in Arbeit. Die Halle hallt. Nimm unten einen Auftrag an.</p>';
  }

  // Werft ausbauen: Dockhalle 2
  function ausbauBox(s) {
    return Object.keys(D.ausbau).map(function (id) {
      var a = s.ausbau && s.ausbau[id];
      return a && a.done ? '' : '<div class="angebot ausbau">' + ausbauEintrag(s, id) + '</div>';
    }).join('');
  }
  function ausbauEintrag(s, id) {
    var A = D.ausbau[id], a = s.ausbau && s.ausbau[id], inhalt;
    if (a) inhalt = '<div class="daten">' + (a.done ? '✓ Fertig gebaut.' : 'Im Bau, fertig in ' + kw(a.fertig) + '.') + '</div>';
    else inhalt = '<div class="daten">' + esc(A.text) + '</div><div class="daten">Kosten <b>' + L.euro(A.kosten) + '</b> · Bauzeit <b>' + A.wochen + ' Wo.</b>' + (A.ruf ? ' · ab Ruf <b>' + A.ruf + '</b>' : '') + '</div>';
    var knopf = a ? '' : '<button data-aktion="ausbau" data-id="' + id + '"' + (s.ruf >= A.ruf ? '' : ' disabled title="Ruf zu niedrig"') + '>Bauen</button>';
    return '<div><b>🏗️ ' + esc(A.name) + '</b>' + inhalt + '</div>' + knopf;
  }

  // Standorte: eigener Auftrag läuft oder kann gestartet werden
  function standorteBox(s) {
    return Object.keys(D.standorte).map(function (ort) {
      var O = D.standorte[ort], x = s.standorte && s.standorte[ort], inhalt;
      if (x) {
        var A = O.auftraege.filter(function (a) { return a.id === x.id; })[0];
        inhalt = '<div class="daten">Baut: <b>' + esc(A.name) + '</b> · noch ' + x.rest + ' Wo.' + (x.verzug ? ' · ' + x.verzug + ' Wo. Sturmverzug' : '') +
          ' · kostet ' + L.euro(A.kostenProWoche) + '/Wo</div>';
      } else {
        inhalt = O.auftraege.map(function (A) {
          var gewinn = A.preis - A.wochen * A.kostenProWoche;
          return '<button data-aktion="standort" data-ort="' + ort + '" data-id="' + A.id + '"' + (s.ruf >= A.ruf ? '' : ' disabled title="Ab Ruf ' + A.ruf + '"') + '>' +
            esc(A.name) + ' · ' + L.euro(A.preis) + ' · ' + A.wochen + ' Wo. · ca. ' + L.euro(gewinn) + ' Gewinn' + (s.ruf >= A.ruf ? '' : ' (ab Ruf ' + A.ruf + ')') + '</button>';
        }).join('');
      }
      return '<div class="angebot standort"><div><b>📍 ' + esc(O.name) + '</b>' + (O.wetterAnfaellig ? ' <span class="klein">· Montage im Freien, Sturm hält auf</span>' : '') + '<div class="knoepfe">' + inhalt + '</div></div></div>';
    }).join('');
  }

  // Krise: Hinweis und Rückkauf der Staatsanteile
  function kriseBox(s) {
    var k = s.krise, html = '';
    if (!k) return '';
    if (L.kriseLaeuft(s)) html += '<div class="angebot krise"><div><b>⚠ Krise bis ' + kw(k.ende) + '</b><div class="daten">Keine neuen Anfragen, höhere Stahlpreise. Kunden in früher Bauphase können stornieren.</div></div></div>';
    if (k.staat && !k.zurueckgekauft) {
      var R = D.krise.staat;
      html += '<div class="angebot krise"><div><b>🏛️ Staat hält ' + R.anteil + ' %</b><div class="daten">Auflagen: kein „Unter Druck“, höhere Löhne. ' +
        (s.zielErreicht ? 'Das Kreuzfahrtschiff ist abgeliefert, nur noch der Rückkauf fehlt zum Sieg!' : 'Für den Sieg musst du die Anteile zurückkaufen.') + '</div></div>' +
        '<button data-aktion="rueckkauf"' + (s.geld >= R.rueckkauf ? '' : ' disabled title="Dafür fehlt das Geld"') + '>Zurückkaufen · ' + L.euro(R.rueckkauf) + '</button></div>';
    }
    return html;
  }

  function angebote(s) {
    var html = s.angebote.map(function (a) {
      var T = D.schiffe[a.typ];
      var dockFrei = L.kannAnnehmen(s, a.typ);
      var laune = launeText(a.wankelmut);
      return '<div class="angebot"><div><b>' + T.name + ' „' + esc(a.name) + '"</b> <span class="klein">· ' + esc(a.kunde) + '</span>' +
        '<div class="daten">Preis <b>' + L.euro(a.preis) + '</b> · Frist <b>' + a.fristWochen + ' Wo.</b> · Strafe <b>' + L.euro(a.strafe) + '</b>/Wo · Qualität min. <b>' + a.minQualitaet + '</b></div>' +
        '<div class="daten">Kunde ' + laune + ' · Angebot gilt bis ' + kw(a.gueltigBis) + '</div></div>' +
        '<button data-aktion="annehmen" data-id="' + a.id + '"' + (dockFrei ? '' : ' disabled title="Fertigungshalle und Docks sind voll verplant"') + '>Annehmen</button></div>';
    }).join('');
    el.angebote.innerHTML = kriseBox(s) + (html || '<p class="leer">Gerade keine Anfragen. Das Telefon schweigt beleidigt.</p>') + ausbauBox(s) + standorteBox(s);
  }

  /* ---------- Personal --------------------------------------------------- */
  // Zähler mit − und + für Stamm- oder Leihpersonal eines Gewerks
  function zaehler(s, g, art) {
    var pers = s.personal[g], n = pers.stamm + pers.leih;
    return '<span class="zaehler"><button data-aktion="personal" data-gewerk="' + g + '" data-art="' + art + '" data-delta="-1"' + (pers[art] ? '' : ' disabled') + '>−</button><b>' + pers[art] +
      '</b><button data-aktion="personal" data-gewerk="' + g + '" data-art="' + art + '" data-delta="1"' + (n >= L.maxProGewerk(s) ? ' disabled title="Umkleide voll: Sozialgebäude bauen"' : '') + '>+</button></span>';
  }
  function personal(s) {
    var bedarf = L.bedarf(s), einsatz = s.einsatz || {};
    var P = D.personal;
    var zeilen = L.GEWERKE.map(function (g) {
      var pers = s.personal[g], n = pers.stamm + pers.leih, e = einsatz[g] || 0, b = bedarf[g];
      // Lage in Worten statt drei nackter Zahlen
      var lage;
      if (n > b) lage = ['leerlauf', (n - b) + ' ohne Arbeit', b ? 'nur ' + b + ' gebraucht' : 'gerade keine Arbeit'];
      else if (n < b) lage = ['mangel', (b - n) + ' fehlen', b + ' gebraucht'];
      else if (b) lage = ['passt', '✓ passt', b + ' gebraucht'];
      else lage = ['', '–', 'gerade keine Arbeit'];
      return '<tr><td>' + D.gewerke[g].icon + ' ' + D.gewerke[g].name + '</td><td>' + zaehler(s, g, 'stamm') + '</td><td>' + zaehler(s, g, 'leih') + '</td>' +
        '<td class="lage ' + lage[0] + '">' + lage[1] + '<small>' + lage[2] + (e ? ' · ' + e + ' arbeiten' : '') + '</small></td></tr>';
    }).join('');
    var b = s.bilanz;
    el.personal.innerHTML =
      '<table class="personal"><tr><th>Gewerk</th><th>Stamm</th><th>Leih</th><th>Lage</th></tr>' + zeilen + '</table>' +
      '<div class="kosten">' +
      '<span>Erschöpfung' + (L.krankFaktor(s) < 1 ? ' – Krankmeldungen!' : '') + '</span><b class="' + ((s.muede || 0) >= D.erschoepfung.krankAb ? 'minus' : (s.muede || 0) >= 30 ? 'warn' : '') + '">' + Math.round(s.muede || 0) + ' %</b>' +
      '<span>Leiharbeiter am Markt noch frei</span><b>' + Math.max(0, L.leihFrei(s)) + ' von ' + L.stufe(s).leihMarkt + '</b>' +
      '<span>Lohnkosten pro Woche</span><b>' + L.euro(L.lohnProWoche(s)) + '</b>' +
      '<span>Fixkosten pro Woche</span><b>' + L.euro(D.finanzen.fixkostenProWoche) + '</b>' +
      '<span>Letzte Woche: Löhne / Material / Sonstiges</span><b>' + L.euro(b.lohn) + ' / ' + L.euro(b.material) + ' / ' + L.euro(b.sonstiges + b.zinsen) + '</b>' +
      '<span>Letzte Woche: Einnahmen</span><b class="plus">' + L.euro(b.einnahmen) + '</b>' +
      '</div>' +
      '<div class="hinweis"><b>Stamm:</b> ' + L.euro(P.stamm.lohn) + '/Wo, einstellen ' + L.euro(P.stamm.einstellen) + ', entlassen ' + L.euro(P.stamm.entlassen) + '.<br>' +
      '<b>Leih:</b> ' + L.euro(P.leih.lohn) + '/Wo, einstellen ' + L.euro(P.leih.einstellen) + ', jederzeit weg. Etwas langsamer und schlampiger. Der Markt ist begrenzt.<br>' +
      '<b>Erschöpfung:</b> steigt bei „Unter Druck“. Müde Leute arbeiten langsamer und pfuschen, ab ' + D.erschoepfung.krankAb + ' % melden sich welche krank. Normal oder sorgfältig arbeiten lässt sie sinken.<br>' +
      '<b>Lage:</b> „gebraucht“ heißt, so viele Leute können an den gerade laufenden Arbeiten gleichzeitig mitmachen. ' +
      'Mehr Leute stehen nur herum und kosten trotzdem Lohn (gelb). Fehlen welche (rot), dauert der Bau länger. ' +
      'Wartet ein Schiff auf Material, wird in dem Gewerk niemand gebraucht.</div>';
  }

  /* ---------- Logbuch ---------------------------------------------------- */
  function logbuch(s) {
    el.log.innerHTML = s.log.slice(0, 50).map(function (e) {
      return '<li class="' + e.art + '"><span class="kw">' + kw(e.woche) + '</span>' + esc(e.text) + '</li>';
    }).join('');
  }

  /* ---------- Entscheidungsfenster -------------------------------------- */
  var hilfeOffen = false, frageOffen = false, einstOffen = false;
  var eingeklappt = false, letzteEntscheidung = null;

  function einstellungenFenster() {
    var E = WT.Main.einstellungen();
    var pausen = Object.keys(D.pauseTexte).map(function (k) {
      return '<label><input type="checkbox" data-einst="pause.' + k + '"' + (E.pause[k] ? ' checked' : '') + '>' + esc(D.pauseTexte[k].name) + '</label>';
    }).join('');
    var s = WT.Main.stand();
    var stufen = Object.keys(D.schwierigkeit).map(function (k) {
      var St = D.schwierigkeit[k];
      return '<button class="option' + (E.stufe === k ? ' gewaehlt' : '') + '" data-aktion="stufe" data-id="' + k + '"><b>' + esc(St.name) + '</b><span>' + esc(St.text) + '</span></button>';
    }).join('');
    return '<h2>Einstellungen</h2>' +
      '<h3>Schwierigkeit</h3><div class="optionen stufen">' + stufen + '</div>' +
      '<p class="klein">Gilt ab dem nächsten Neustart. Dieses Spiel läuft auf „' + esc(L.stufe(s).name) + '“.</p>' +
      '<h3>Automatisch pausieren, wenn …</h3><div class="einst">' + pausen + '</div>' +
      '<p class="klein">Bei Entscheidungen hält das Spiel immer an. Wer weniger Pausen einstellt, muss besser aufpassen. Das macht das Spiel schwerer.</p>' +
      '<h3>Ton</h3><div class="einst">' +
      '<label><input type="checkbox" data-einst="ton"' + (E.ton ? ' checked' : '') + '>Töne an (Horn, Kasse, Warnungen)</label>' +
      '<label><input type="checkbox" data-einst="geraeusche"' + (E.geraeusche ? ' checked' : '') + '>Leise Werftgeräusche (Schweißen, Möwen)</label>' +
      '<label>Lautstärke <input type="range" min="0" max="1" step="0.05" value="' + E.lautstaerke + '" data-einst="lautstaerke"></label>' +
      '</div>' +
      '<button class="aktiv" data-aktion="hilfe-zu">Fertig</button>';
  }

  function frageFenster() {
    return '<h2>Wirklich neu anfangen?</h2><p>Der aktuelle Spielstand geht verloren. Die Werft fängt wieder bei null an.</p>' +
      '<div class="optionen"><button class="option" data-aktion="neustart"><b>Ja, neu anfangen</b><span>Alles auf Anfang.</span></button>' +
      '<button class="option" data-aktion="neustart-nein"><b>Abbrechen</b><span>Weiterspielen wie bisher.</span></button></div>';
  }

  function lieferFenster(s) {
    var p = L.projekt(s, s.entscheidung.projekt), T = D.schiffe[p.typ];
    if (!lieferWahl) {
      lieferWahl = {};
      Object.keys(T.material).forEach(function (m) { lieferWahl[m] = 'solide'; });
    }
    var summe = 0;
    var kopfZeile = '<span class="kopf">Material</span>' + D.lieferanten.map(function (Lf) {
      return '<span class="kopf" title="' + esc(Lf.text) + '">' + esc(Lf.name) + '<br><i>' + esc(Lf.text) + '</i></span>';
    }).join('');
    var zeilen = Object.keys(T.material).map(function (m) {
      var basis = T.material[m];
      return '<span><b>' + D.material[m].name + '</b><br><small class="klein">Lieferzeit ' + basis.lieferzeit + ' Wo.</small></span>' +
        D.lieferanten.map(function (Lf) {
          var kosten = Math.round(basis.kosten * Lf.preis * s.preisIndex);
          var aktiv = lieferWahl[m] === Lf.id;
          if (aktiv) summe += kosten;
          var risiko = Lf.verzugChance > 0.3 ? 'Verzug: oft' : (Lf.verzugChance > 0.1 ? 'Verzug: manchmal' : 'Verzug: selten');
          return '<button data-aktion="liefer" data-material="' + m + '" data-lieferant="' + Lf.id + '" class="' + (aktiv ? 'aktiv' : '') + '">' +
            L.euro(kosten) + '<small>' + risiko + (Lf.qualitaet ? ' · Qualität ' + (Lf.qualitaet > 0 ? '+' : '') + Lf.qualitaet : '') +
            (Lf.festpreis ? ' · Festpreis' : '') + '</small></button>';
        }).join('');
    }).join('');
    return '<h2>Lieferanten für die „' + esc(p.name) + '"</h2>' +
      '<p>Wer liefert was? Bezahlt wird bei Lieferung zum dann gültigen Materialpreis (jetzt ' + Math.round(s.preisIndex * 100) + ' %). ' +
      'Nur der Premium-Lieferant garantiert den heutigen Preis. Billige Ware kommt gern zu spät und bringt manchmal verdeckte Mängel mit.</p>' +
      '<div class="lieferwahl">' + kopfZeile + zeilen + '</div>' +
      '<div class="summe"><span>Materialkosten gesamt: <b>' + L.euro(summe) + '</b> · Vertragspreis ' + L.euro(p.preis) + '</span>' +
      '<button class="aktiv" data-aktion="bestellen">Bestellen</button></div>' + EINKLAPPEN;
  }

  var EINKLAPPEN = '<button class="einklappen" data-aktion="einklappen">👁 Fenster einklappen und Zahlen ansehen (Spiel bleibt pausiert)</button>';

  // Leiste unten, solange eine Entscheidung eingeklappt ist
  function leiste(s) {
    var zeigen = eingeklappt && s.entscheidung && s.status === 'laeuft';
    el.leiste.classList.toggle('versteckt', !zeigen);
    if (!zeigen) return;
    var titel = s.entscheidung.typ === 'lieferanten' ? 'Lieferanten wählen' : L.entscheidungAnzeige(s).titel;
    el.leiste.innerHTML = '<span>⏸ Entscheidung offen: <b>' + esc(titel) + '</b></span><button class="aktiv" data-aktion="aufklappen">Fenster öffnen</button>';
  }

  function ereignisFenster(s) {
    var a = L.entscheidungAnzeige(s);
    var befunde = '';
    if (a.projekt && a.projekt.ergebnis && (a.id === 'probefahrt_ok' || a.id === 'probefahrt_mangel')) {
      befunde = '<ul class="befunde">' + a.projekt.ergebnis.map(function (b) {
        return '<li><span class="' + (b.ok ? 'ok' : 'nok') + '">' + (b.ok ? '✓' : '✗') + ' ' + D.gewerke[b.gewerk].name + '</span> (' + b.wert + ' / min. ' + a.projekt.minQualitaet + '): ' + esc(b.text) + '</li>';
      }).join('') + '</ul>';
    }
    var opts = a.optionen.map(function (o, i) {
      return '<button class="option" data-aktion="option" data-index="' + i + '"><b>' + esc(o.label) + '</b><span>' + esc(o.desc) + '</span></button>';
    }).join('');
    return '<h2>' + esc(a.titel) + '</h2><p>' + esc(a.text) + '</p>' + befunde + '<div class="optionen">' + opts + '</div>' + EINKLAPPEN;
  }

  // Bericht nach der Ablieferung: Was hat das Schiff eingebracht, wo ging Geld verloren?
  function berichtFenster(s) {
    var b = s.bericht, T = D.schiffe[b.typ], k = b.kosten;
    var kosten = k.lohn + k.material + k.sonstiges, gewinn = b.einnahmen - kosten;
    var zeile = function (name, wert, cls) { return '<span>' + name + '</span><b class="' + (cls || '') + '">' + wert + '</b>'; };
    // Wo ging das meiste Geld hin?
    var fazit = [];
    if (b.strafe > 0) fazit.push('Die Verspätung von ' + b.verspaetung + ' Wochen hat ' + L.euro(b.strafe) + ' Strafe gekostet.');
    if (k.lohn > b.einnahmen * 0.5) fazit.push('Die Löhne haben über die Hälfte des Preises gefressen. Weniger Leerlauf und weniger Überstunden helfen.');
    if (k.material > b.einnahmen * 0.45) fazit.push('Das Material war teuer. Lieferanten und Materialpreis im Blick behalten.');
    if (k.sonstiges > b.einnahmen * 0.08) fazit.push('Sonderkosten (Express, Ems, Partnerwerften, Ereignisse) waren hoch.');
    if (!fazit.length) fazit.push(gewinn > 0 ? 'Sauber kalkuliert. So darf es weitergehen.' : 'Knapp daneben. Kein einzelner großer Fehler, eher viele kleine.');
    var qual = L.GEWERKE.map(function (g) {
      var q = b.qualitaet[g];
      return zeile(D.gewerke[g].name, q == null ? '–' : q + ' / min. ' + b.minQualitaet, q != null && q < b.minQualitaet ? 'minus' : '');
    }).join('');
    return '<h2>⚓ „' + esc(b.name) + '" abgeliefert</h2>' +
      '<p class="klein">' + T.name + ' für ' + esc(b.kunde) + ' · Bauzeit ' + b.bauzeit + ' von ' + b.fristWochen + ' Wochen' +
      (b.verspaetung ? ' · <span class="minus">' + b.verspaetung + ' Wo. zu spät</span>' : ' · pünktlich') + ' · Ruf ' + (b.ruf >= 0 ? '+' : '') + b.ruf + '</p>' +
      '<div class="spalten"><div><h3>Abrechnung</h3><div class="ende-werte">' +
      zeile('Vertragspreis', L.euro(b.preis)) +
      (b.endpreis !== b.preis ? zeile('Nach Änderungen/Nachlass', L.euro(b.endpreis)) : '') +
      (b.strafe ? zeile('Vertragsstrafe', '−' + L.euro(b.strafe), 'minus') : '') +
      zeile('Einnahmen gesamt', L.euro(b.einnahmen), 'plus') +
      zeile('Löhne (eingesetzte Leute)', '−' + L.euro(k.lohn)) +
      zeile('Material', '−' + L.euro(k.material)) +
      zeile('Sonstiges', '−' + L.euro(k.sonstiges)) +
      zeile(gewinn >= 0 ? 'Gewinn' : 'Verlust', L.euro(gewinn), gewinn >= 0 ? 'plus' : 'minus') +
      '</div></div><div><h3>Qualität</h3><div class="ende-werte">' + qual + '</div></div></div>' +
      '<p>' + fazit.join(' ') + '</p>' +
      '<p class="klein">Nicht eingerechnet: Löhne für Leute ohne Arbeit, Fixkosten und Zinsen. Die zahlt die ganze Werft.</p>' +
      '<button class="aktiv" data-aktion="bericht-zu">Weiter</button>';
  }

  function endeFenster(s) {
    var gewonnen = s.status === 'gewonnen';
    return '<h2>' + (gewonnen ? '🏆 Gewonnen!' : '💸 Pleite') + '</h2>' +
      '<p>' + (gewonnen ? 'Das Kreuzfahrtschiff ist abgeliefert. Im Hafen wird von dir gesprochen. Meistens gut.' :
        'Konto überzogen, Kreditlinie ausgeschöpft. Die Bank übernimmt die Schlüssel. Die Hallenkatze darf bleiben.') + '</p>' +
      '<div class="ende-werte"><span>Spieldauer</span><b>' + s.woche + ' Wochen</b><span>Abgelieferte Schiffe</span><b>' + s.stats.abgeliefert + '</b>' +
      '<span>Kontostand</span><b>' + L.euro(s.geld) + '</b><span>Ruf</span><b>' + Math.round(s.ruf) + '</b></div>' +
      '<button class="aktiv" data-aktion="neustart">Neues Spiel</button>';
  }

  function hilfeFenster() {
    return '<h2>Kurzanleitung</h2><p>' +
      '1. Auftrag annehmen (Anfragen unten links). Die Dockhalle muss frei sein. Fähren und Gastanker gibt es erst mit mehr Ruf.\n' +
      '2. Lieferanten wählen: billig und unzuverlässig, solide, oder teuer, pünktlich und zum Festpreis.\n' +
      '3. Blockbau mit Stahlbau: Platten schneiden und Paneele schweißen, Sektionen bauen (Elektro verlegt gleichzeitig die Leitungen), Blöcke fügen, Blöcke im Dock montieren. Leitungen, die beim Sektionsbau nicht fertig werden, kosten später im fertigen Rumpf 50 % mehr Arbeit.\n' +
      '4. Nach Klassenabnahme wird ausgedockt: Das Dock wird geflutet, das Schiff schwimmt zum Ausrüstungspier. Die Halle ist frei für den nächsten Auftrag.\n' +
      '5. Ausrüstung am Pier: Maschine, Elektro, Technik (braucht halbfertige Elektrik), Innenausbau.\n' +
      '6. Emsüberführung: Das fertige Schiff muss die Ems hinab. Tiefe Schiffe brauchen einen Aufstau am Sperrwerk, der große Stau ist nur im Herbst und Winter erlaubt. Sturm und Nebel erhöhen das Risiko einer Grundberührung.\n\n' +
      '7. Probefahrt: Jetzt zeigt sich, wie sauber gearbeitet wurde. Verdeckte Mängel ziehen die Qualität runter.\n\n' +
      'Partnerwerften: Rostock-Warnemünde baut Maschinenraummodule, Turku fertige Kabinen. Das spart Arbeit in Papenburg, kostet aber Geld, und das Modul braucht ein paar Wochen bis hierher. Bestellen geht nur bis zum Ausdocken.\n\n' +
      'Standorte: Rostock und Turku nehmen eigene Aufträge an, die im Hintergrund laufen. Du bekommst 20 % sofort und den Rest am Ende, zahlst aber jede Woche die Kosten. In Turku wird im Freien montiert: Sturm kostet dort Wochen.\n\n' +
      'Krise: Irgendwann nach dem zweiten Jahr kommt eine Auftragsflaute mit steigenden Stahlpreisen. Halte Geld zurück! Wird es eng, entscheidest du über die Rettung: Sanierung aus eigener Kraft, Staatseinstieg (dann musst du für den Sieg die Anteile zurückkaufen) oder Verkauf von Turku.\n\n' +
      'Mehrere Aufträge: Das Dock wird erst belegt, wenn die Blöcke fertig sind. Während ein Schiff im Dock liegt, kannst du das nächste schon in der Fertigungshalle vorbauen. Aber Vorsicht: Mehr Aufträge heißt mehr Leute und mehr Terminrisiko.\n\n' +
      'Ausbau: Ab Ruf 50 kannst du unter „Anfragen“ die Dockhalle 2 bauen. Erst dann kommen Anfragen für Kreuzfahrtschiffe (ab Ruf 60). Wer eins abliefert, gewinnt.\n\n' +
      'Geld: Der Kunde zahlt 20 % bei Vertrag und 80 % bei Ablieferung. Dazwischen finanzierst du den Bau mit Baukredit (oben: + aufnehmen, − tilgen). Material zahlst du bei Lieferung zum Tagespreis, der Preisindex schwankt.\n' +
      'Rutscht das Konto unter den Dispo, gibt die Bank Notkredit und dein Ruf leidet. Pleite bist du erst, wenn auch die Kreditlinie ausgeschöpft ist.\n\n' +
      'Arbeitstempo: „Unter Druck" ist schneller, kostet Überstunden und erzeugt Pfusch. „Sorgfältig" ist langsamer, aber sauber.\n\n' +
      'Personal: Jedes Gewerk hat Stammkräfte (günstiger pro Woche, aber teuer zu entlassen) und Leiharbeiter (teurer, jederzeit weg, etwas langsamer und schlampiger). ' +
      'Die Spalte „Lage“ sagt dir, ob Leute fehlen (rot), ob es passt (grün) oder ob welche ohne Arbeit herumstehen (gelb). Wie viele gleichzeitig arbeiten können, hängt vom Bauabschnitt ab: Im Dock gibt es mehr Platz als in der Technik.\n\n' +
      'Pausen: Bei Entscheidungen hält das Spiel an. Mit „Fenster einklappen“ siehst du dir vorher in Ruhe die Zahlen an. Außerdem hält das Spiel bei Ablieferung, Ausdocken und Geldproblemen automatisch an. Das stellst du unter ⚙ ein, ebenso den Ton.\n\n' +
      'Tasten: Leertaste = Pause, 1/2/4 = Tempo.</p>' +
      '<button class="aktiv" data-aktion="hilfe-zu">Verstanden</button>';
  }

  function modal(s) {
    var schluessel, html;
    // Neue Entscheidung: Fenster wieder aufklappen und Ton spielen
    var entsch = s.entscheidung ? (s.entscheidung.typ + '-' + (s.entscheidung.id || s.entscheidung.projekt) + '-' + s.woche) : null;
    if (entsch !== letzteEntscheidung) {
      eingeklappt = false;
      var TOENE = { probefahrt_ok: 'gut', krise_ende: 'gut', probefahrt_mangel: 'schlecht', krise_beginn: 'schlecht', storno: 'schlecht', rettung: 'warnung' };
      if (entsch && WT.Sound) WT.Sound.spiele(TOENE[s.entscheidung.id] || 'ereignis');
      letzteEntscheidung = entsch;
    }
    leiste(s);
    if (frageOffen) { schluessel = 'frage'; html = frageFenster(); }
    else if (einstOffen) { schluessel = 'einst'; html = einstellungenFenster(); }
    else if (hilfeOffen) { schluessel = 'hilfe'; html = hilfeFenster(); }
    else if (eingeklappt && s.entscheidung && s.status === 'laeuft') { html = null; }
    else if (s.status !== 'laeuft') { schluessel = 'ende-' + s.status; html = endeFenster(s); }
    else if (s.entscheidung && s.entscheidung.typ === 'lieferanten') { schluessel = 'liefer-' + s.entscheidung.projekt + JSON.stringify(lieferWahl); html = lieferFenster(s); }
    else if (s.entscheidung) { schluessel = 'ereignis-' + s.entscheidung.id + '-' + s.woche + '-' + s.log.length; html = ereignisFenster(s); }
    else if (s.bericht) { schluessel = 'bericht-' + s.bericht.name + '-' + s.woche; html = berichtFenster(s); }
    if (!s.entscheidung || s.entscheidung.typ !== 'lieferanten') lieferWahl = null;
    if (!html) { el.modal.classList.add('versteckt'); modalSchluessel = null; return; }
    if (schluessel === modalSchluessel) return;
    modalSchluessel = schluessel;
    el['modal-box'].innerHTML = html;
    el.modal.classList.remove('versteckt');
  }

  // Umschalter Schrägansicht | Seitenansicht, in der Seitenansicht dazu Halle 1 | Halle 2
  function hallenwahl(s) {
    var box = document.getElementById('hallenwahl');
    if (!box || !WT.Render.ansicht) return;
    var iso = WT.Render.modus() === 'iso';
    box.classList.remove('versteckt');
    var kamera = document.getElementById('kamera');
    if (kamera) kamera.classList.toggle('versteckt', !iso);
    var html = '<button data-aktion="ansicht" title="Ansicht wechseln (Taste V)">' + (iso ? '🖼 Seitenansicht' : '🧊 Schrägansicht') +
      '<small>' + (iso ? 'Halle im Querschnitt' : 'Werft von oben') + '</small></button>';
    if (!iso && s.docks.length > 1) html += s.docks.map(function (d, i) {
      var p = s.projekte.filter(function (x) { return x.phase === 'dock' && x.dock === i; })[0];
      return '<button data-aktion="halle" data-id="' + i + '" class="' + (WT.Render.ansicht() === i ? 'aktiv' : '') + '">Halle ' + (i + 1) +
        '<small>' + (p ? '„' + esc(p.name) + '"' : 'leer') + '</small></button>';
    }).join('');
    if (box.innerHTML !== html) box.innerHTML = html;
  }

  /* ---------- Werftbild: Hinweis beim Überfahren, Einstellungen beim Klick -- */
  var tipp = null;   // { id, x, y, fest } solange das Fenster zu sehen ist

  function werftMaus() {
    var cv = $('werft'), box = document.createElement('div');
    box.id = 'werft-tipp'; box.className = 'versteckt';
    $('buehne').appendChild(box); el.tipp = box;
    function bereich(ev) {
      if (!WT.RenderIso || WT.Render.modus() !== 'iso') return null;
      var p = WT.Render.punkt(ev);
      return WT.RenderIso.treffer(p.x, p.y);
    }
    var zug = null;   // Ziehen mit gedrückter Maustaste: { x, y, bewegt }
    cv.addEventListener('mousedown', function (ev) { if (ev.button === 0) zug = { x: ev.clientX, y: ev.clientY, bewegt: false }; });
    window.addEventListener('mouseup', function () { if (zug) setTimeout(function () { zug = null; }, 0); });
    cv.addEventListener('mousemove', function (ev) {
      if (zug && (ev.buttons & 1) && iso()) {
        if (zug.bewegt || Math.abs(ev.clientX - zug.x) + Math.abs(ev.clientY - zug.y) > 5) {
          if (!zug.bewegt) tippZeigen(null);
          zug.bewegt = true;
          verschieben(zug.x, zug.y, ev.clientX, ev.clientY);
          zug.x = ev.clientX; zug.y = ev.clientY;
          cv.style.cursor = 'grabbing';
          return;
        }
      }
      var id = bereich(ev);
      cv.style.cursor = id ? 'pointer' : (iso() && WT.RenderIso.kamera.zoom() > 1.01 ? 'grab' : '');
      if (tipp && tipp.fest) return;
      tippZeigen(id ? { id: id, x: ev.clientX, y: ev.clientY, fest: false } : null);
    });
    cv.addEventListener('mouseleave', function () { if (!tipp || !tipp.fest) tippZeigen(null); });
    cv.addEventListener('click', function (ev) {
      if (zug && zug.bewegt) return;   // war Verschieben, kein Klick
      var id = bereich(ev);
      tippZeigen(id ? { id: id, x: ev.clientX, y: ev.clientY, fest: true } : null);
    });
    // Mausrad zoomt an der Mausposition, Doppelklick fährt zum Gebäude
    cv.addEventListener('wheel', function (ev) {
      if (!iso()) return;
      ev.preventDefault();
      var p = WT.Render.punkt(ev);
      WT.RenderIso.kamera.zoomen(ev.deltaY < 0 ? 1.25 : 0.8, p.x, p.y);
      kameraGeaendert();
    }, { passive: false });
    cv.addEventListener('dblclick', function (ev) {
      if (!iso()) return;
      var id = bereich(ev), p = WT.Render.punkt(ev);
      if (id) WT.RenderIso.kamera.fokus(id); else WT.RenderIso.kamera.zoomen(2, p.x, p.y);
      kameraGeaendert();
    });
    // Touch: ein Finger verschiebt (nur vergrößert), zwei Finger zoomen und verschieben
    var finger = null;
    function fingerStand(ev) {
      var t = ev.touches, a = t[0], b = t[1] || t[0];
      return { n: t.length, x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) };
    }
    cv.addEventListener('touchstart', function (ev) { if (iso()) finger = fingerStand(ev); }, { passive: true });
    cv.addEventListener('touchmove', function (ev) {
      if (!finger || !iso()) return;
      var neu = fingerStand(ev);
      if (neu.n !== finger.n) { finger = neu; return; }
      if (neu.n === 1 && WT.RenderIso.kamera.zoom() <= 1.01) return;   // ungezoomt scrollt ein Finger die Seite
      ev.preventDefault();
      if (neu.n === 2 && finger.d > 0) {
        var p = WT.Render.punkt({ clientX: neu.x, clientY: neu.y });
        WT.RenderIso.kamera.zoomen(neu.d / finger.d, p.x, p.y);
      }
      verschieben(finger.x, finger.y, neu.x, neu.y);
      finger = neu;
      tippZeigen(null);
    }, { passive: false });
    cv.addEventListener('touchend', function (ev) { finger = ev.touches.length ? fingerStand(ev) : null; kameraGeaendert(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && tipp) tippZeigen(null); });
    // Knöpfe + / − / Gesamtansicht unten rechts im Werftbild
    var knoepfe = document.createElement('div');
    knoepfe.id = 'kamera';
    knoepfe.innerHTML = '<button data-aktion="zoom" data-wert="rein" title="Vergrößern (Taste +, Mausrad)">+</button>' +
      '<button data-aktion="zoom" data-wert="raus" title="Verkleinern (Taste −)">−</button>' +
      '<button data-aktion="zoom" data-wert="ganz" title="Ganze Werft (Taste 0)">⤢</button>';
    $('buehne').appendChild(knoepfe);
  }
  function iso() { return WT.RenderIso && WT.Render.modus() === 'iso'; }
  // Bildschirmbewegung (CSS-Pixel) in Bildpunkte umrechnen und die Kamera mitnehmen
  function verschieben(x0, y0, x1, y1) {
    var a = WT.Render.punkt({ clientX: x0, clientY: y0 }), b = WT.Render.punkt({ clientX: x1, clientY: y1 });
    WT.RenderIso.kamera.schieben(b.x - a.x, b.y - a.y);
  }
  // Ungezoomt darf ein Finger die Seite scrollen, gezoomt verschiebt er das Bild
  function kameraGeaendert() {
    $('werft').style.touchAction = iso() && WT.RenderIso.kamera.zoom() > 1.01 ? 'none' : 'pan-y';
  }

  function tippZeigen(neu) {
    tipp = neu;
    if (WT.RenderIso) WT.RenderIso.markieren(neu && neu.id);
    var s = WT.Main.stand(), info = neu && WT.Render.modus() === 'iso' && werftInfo(s, neu.id);
    if (!info) { el.tipp.className = 'versteckt'; tipp = null; return; }
    var html = (neu.fest ? '<button class="leise zu" data-aktion="werft-zu" title="Schließen (Esc)">✕</button>' : '') +
      '<b class="titel">' + info.titel + '</b>' + info.text +
      (neu.fest ? (info.knoepfe ? '<div class="knoepfe">' + info.knoepfe + '</div>' : '') : (info.knoepfe ? '<div class="hinweis">Klicken zum Einstellen</div>' : ''));
    if (el.tipp.innerHTML !== html) el.tipp.innerHTML = html;
    el.tipp.className = neu.fest ? 'fest' : '';
    // neben den Mauszeiger, aber innerhalb des Werftbilds
    var b = $('buehne').getBoundingClientRect(), w = el.tipp.offsetWidth, h = el.tipp.offsetHeight;
    var x = neu.x - b.left + 16, y = neu.y - b.top + 16;
    if (x + w > b.width - 6) x = neu.x - b.left - w - 16;
    if (y + h > b.height - 6) y = Math.max(6, b.height - h - 6);
    el.tipp.style.left = Math.max(6, x) + 'px';
    el.tipp.style.top = y + 'px';
  }

  // Fortschritt der aktuellen Bauphase eines Schiffs (0..1)
  function phasenAnteil(p) {
    var ab = D.ablauf.filter(function (a) { return a.id === p.phase; })[0];
    var pakete = ab ? ab.pakete : (p.phase === 'ausruestung' || p.phase === 'nachbesserung' ? L.AUSRUESTUNG : []);
    var ist = 0, soll = 0;
    pakete.forEach(function (k) { ist += p.arbeit[k].ist; soll += p.arbeit[k].soll; });
    return soll ? ist / soll : 1;
  }
  function schiffZeile(s, p) {
    var rest = p.frist - s.woche;
    return '<div>' + D.schiffe[p.typ].name + ' <b>„' + esc(p.name) + '"</b><br><span class="klein">' + esc(D.phasen[p.phase]) +
      (phasenAnteil(p) < 1 ? ' · ' + prozent(phasenAnteil(p)) + ' %' : '') + ' · Frist ' + (rest >= 0 ? 'noch ' + rest + ' Wo.' : Math.abs(rest) + ' Wo. drüber') + '</span></div>';
  }
  // Personal als kleine Tabelle: je Gewerk eine Zeile, Stamm und Leih in festen Spalten
  function personalTabelle(s, gewerke) {
    return '<div class="personal-tabelle"><span></span><span class="klein">Stamm</span><span class="klein">Leih</span>' +
      gewerke.map(function (g) {
        return '<span>' + D.gewerke[g].icon + ' ' + D.gewerke[g].name + '</span>' + zaehler(s, g, 'stamm') + zaehler(s, g, 'leih');
      }).join('') + '</div>';
  }
  function tempoZeile(s, p) { return '<div><div class="klein">Tempo „' + esc(p.name) + '":</div><div class="zeile">' + tempoKnoepfe(s, p) + '</div></div>'; }

  // Was zeigt das Fenster zu einem Bereich? { titel, text, knoepfe }
  function werftInfo(s, id) {
    var teil = id.split(':'), nr = Number(teil[1]);
    function inPhase(liste) { return s.projekte.filter(function (p) { return liste.indexOf(p.phase) >= 0; }); }
    var leute = L.GEWERKE.reduce(function (a, g) { return a + s.personal[g].stamm + s.personal[g].leih; }, 0);
    switch (teil[0]) {
      case 'verwaltung':
        return { titel: '🏢 Verwaltung', text: '<div>Konto <b>' + L.euro(s.geld) + '</b> · Baukredit <b>' + L.euro(s.kredit) + '</b> von ' + L.euro(L.kreditLinie(s)) +
          '</div><div class="klein">Ruf ' + Math.round(s.ruf) + ' · Materialpreis ' + Math.round(s.preisIndex * 100) + ' %</div>',
          knoepfe: '<div class="zeile">' + kreditKnopf(s, 'auf', 'Kredit aufnehmen') + kreditKnopf(s, 'ab', 'Kredit tilgen') + '</div>' };
      case 'kantine':
        return { titel: '🍽️ Kantine', text: '<div>' + leute + ' Leute auf der Werft · Erschöpfung <b>' + Math.round(s.muede || 0) + ' %</b></div>' +
          '<div class="klein">' + ((s.muede || 0) >= 30 ? 'Die Kaffeemaschine läuft heiß. Weniger „Unter Druck“ hilft.' : 'Heute gibt es Labskaus. Die Stimmung ist gut.') + '</div>' };
      case 'sozial':
        return { titel: '🚿 Sozialgebäude', text: '<div>Umkleiden für <b>' + L.maxProGewerk(s) + '</b> Leute je Gewerk.</div>',
          knoepfe: '<div class="angebot ausbau">' + ausbauEintrag(s, 'umkleide') + '</div>' };
      case 'fertigung':
        var f = inPhase(['paneele', 'sektionen', 'bloecke']);
        return { titel: '🏭 Fertigungshalle', text: (f.map(function (p) { return schiffZeile(s, p); }).join('') || '<div>Gerade nichts in Arbeit.</div>') +
          '<div class="klein">Hier entstehen Paneele, Sektionen und Blöcke.</div>',
          knoepfe: personalTabelle(s, ['stahl', 'elektro']) + f.map(function (p) { return tempoZeile(s, p); }).join('') };
      case 'stahllager':
        var offen = [];
        s.projekte.forEach(function (p) { Object.keys(p.material).forEach(function (m) { if (!p.material[m].da) offen.push(D.material[m].name + ' für „' + esc(p.name) + '": ' + kw(p.material[m].ankunft)); }); });
        return { titel: '🧱 Stahllager', text: '<div>Materialpreis <b>' + Math.round(s.preisIndex * 100) + ' %</b></div>' +
          (offen.length ? '<div class="klein">Unterwegs: ' + offen.join(' · ') + '</div>' : '<div class="klein">Keine Lieferung unterwegs.</div>') };
      case 'blocklager':
        return { titel: '📦 Blocklager', text: '<div class="klein">Fertige Blöcke warten hier, bis der Transporter sie zur Dockhalle bringt.</div>' };
      case 'halle':
        var p = s.projekte.filter(function (x) { return x.phase === 'dock' && x.dock === nr; })[0];
        var warte = WT.Render.intern.stapelWarte().filter(function (w) { return w.dock === nr; })[0], wp = warte && L.projekt(s, warte.id);
        return { titel: '⚓ Dockhalle ' + (nr + 1),
          text: p ? schiffZeile(s, p) : (wp ? '<div><b>„' + esc(wp.name) + '"</b> ist fertig und wartet aufs Ausdocken.</div>' : '<div>Leer, bereit für das nächste Schiff.</div>'),
          knoepfe: p ? personalTabelle(s, ['stahl']) + tempoZeile(s, p) : '' };
      case 'bauplatz':
        return { titel: '🏗️ Erweiterungsfläche', text: '<div class="klein">Hier ist Platz für eine zweite, größere Dockhalle.</div>',
          knoepfe: '<div class="angebot ausbau">' + ausbauEintrag(s, 'dockhalle2') + '</div>' };
      case 'pier':
        var am = inPhase(['ausruestung', 'nachbesserung', 'ueberfuehrung']);
        return { titel: '🏗 Ausrüstungspier', text: am.map(function (p) { return schiffZeile(s, p); }).join('') || '<div>Kein Schiff am Pier.</div>',
          knoepfe: personalTabelle(s, L.AUSRUESTUNG) };
      case 'schiff':
        var sp = L.projekt(s, nr);
        if (!sp) return null;
        return { titel: '🚢 ' + D.schiffe[sp.typ].name, text: schiffZeile(s, sp), knoepfe: tempoZeile(s, sp) };
    }
    return null;
  }

  function aktualisieren(s) {
    hallenwahl(s);
    kopf(s);
    projekte(s);
    angebote(s);
    personal(s);
    logbuch(s);
    modal(s);
    if (tipp) tippZeigen(tipp);
  }

  function tempoAnzeigen(tempo, pausiert, grund) {
    document.querySelectorAll('[data-tempo]').forEach(function (b) { b.classList.toggle('aktiv', Number(b.dataset.tempo) === tempo); });
    var s = WT.Main.stand(), entscheidung = !!(s && s.entscheidung);
    var text = entscheidung ? (eingeklappt ? 'Entscheidung offen, unten wieder öffnen' : '') : (grund || '');
    el['pause-hinweis'].classList.toggle('an', pausiert);
    el['pause-hinweis'].classList.toggle('entscheidung', entscheidung || s.status !== 'laeuft');
    if (el['pause-grund'].textContent !== text) el['pause-grund'].textContent = text;
  }

  function einstellungenZeigen() { einstOffen = true; modalSchluessel = null; aktualisieren(WT.Main.stand()); }
  function neustartFragen() { frageOffen = true; modalSchluessel = null; aktualisieren(WT.Main.stand()); }
  function hilfeZeigen() { hilfeOffen = true; modalSchluessel = null; aktualisieren(WT.Main.stand()); }
  function modalOffen() { return !el.modal.classList.contains('versteckt'); }

  WT.UI = { init: init, aktualisieren: aktualisieren, tempoAnzeigen: tempoAnzeigen, hilfeZeigen: hilfeZeigen, neustartFragen: neustartFragen, einstellungenZeigen: einstellungenZeigen, modalOffen: modalOffen };
})(typeof window !== 'undefined' ? window : globalThis);
