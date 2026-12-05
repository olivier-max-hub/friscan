/* Cookapli — ajouter ou retirer des produits des réserves à la voix (29/11/2026)
   « ajoute 250 g de beurre », « j'ai acheté 2 litres de lait et 6 œufs », « il n'y a plus de farine »…
   Reconnaissance vocale du navigateur (Chrome, Safari), puis une fenêtre de confirmation avant tout changement.
   Utilisé par Friscan (Mes réserves) et par l'accueil Cookapli (pages de profil).
   Il faut data.js (ING) et qte.js. La page peut fournir window.VOIX_HOTE = { lire, ecrire, toast, track, guessIng } ;
   sinon les réserves sont lues et écrites directement dans le stockage du téléphone (mêmes clés que Friscan).
   Tout bouton portant l'attribut data-voix ouvre l'écoute. */
(function () {
  'use strict';
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR || typeof ING === 'undefined') return;  /* Firefox : pas de reconnaissance vocale, les boutons restent cachés */
  document.documentElement.classList.add('voix-ok');

  /* ---------- la page hôte ---------- */
  const norm = s => ' ' + String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function guessDefaut(name) {
    const txt = norm(name); let best = null, bi = 1e9, bl = 0;
    for (const [id, d] of Object.entries(ING)) { if (d.old) continue; for (const k of d.k) { const pat = ' ' + norm(k).trim() + (k.endsWith(' ') ? ' ' : ''); const i = txt.indexOf(pat); if (i >= 0 && (i < bi || (i === bi && pat.length > bl))) { best = id; bi = i; bl = pat.length; } } }
    return best;
  }
  const H = Object.assign({
    lire: () => { const R = qteReserves(); return { fr: R.fr, pl: R.pl, plQ: R.plQ }; },
    ecrire: S => { try { localStorage.setItem('friscan.fridge', JSON.stringify(S.fr)); localStorage.setItem('friscan.placard', JSON.stringify(S.pl)); localStorage.setItem('friscan.placardQte', JSON.stringify(S.plQ)); } catch (e) {} },
    toast: m => { try { window.toast ? window.toast(m) : alert(m); } catch (e) {} },
    track: () => {},
    guessIng: guessDefaut,
  }, window.VOIX_HOTE || {});
  const guessIng = n => H.guessIng(n), toast = (m, u) => H.toast(m, u), track = (a, b) => { try { H.track(a, b); } catch (e) {} };

  /* ---------- la fenêtre (créée ici si la page ne l'a pas déjà) ---------- */
  let sheet = document.getElementById('vsheet');
  if (!sheet) {
    const st = document.createElement('style');
    st.textContent = `#vsheet{position:fixed;inset:0;z-index:1000;background:rgba(10,40,45,.45);display:flex;align-items:flex-end;justify-content:center;font-family:inherit}
#vsheet[hidden]{display:none}body.vopen{overflow:hidden}
#vsheet .vbox{width:100%;max-width:720px;max-height:88vh;overflow:auto;background:#fff;color:#1f2a24;border-radius:20px 20px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom,0px));box-shadow:0 -6px 24px rgba(0,0,0,.2);text-align:center}
#vsheet .vhead{margin:4px 0 6px;font-size:1.6rem;font-weight:700;line-height:1.1;color:#0b4f59}
#vsheet .vheard{margin:0 0 10px;font-weight:700;font-size:1.1rem;color:#0f6b78;min-height:1.5em}
#vsheet .vmic{width:76px;height:76px;border-radius:50%;border:0;background:#f08a24;color:#fff;font-size:2rem;cursor:pointer;margin:6px auto 10px;display:block}
#vsheet .vmic.on{background:#c2553a;animation:vpulse 1.2s infinite}
@keyframes vpulse{0%{box-shadow:0 0 0 0 rgba(194,85,58,.5)}70%{box-shadow:0 0 0 18px rgba(194,85,58,0)}100%{box-shadow:0 0 0 0 rgba(194,85,58,0)}}
#vsheet .vacts{text-align:left}
#vsheet .vact{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:6px 8px;padding:9px 0;border-top:1px solid #d3e6ea}
#vsheet .vact:first-child{border-top:0}
#vsheet .vact b{font-size:1.15rem;min-width:0}#vsheet .vact b small{display:block;font-size:.85rem}
#vsheet .vact .x{grid-column:3;grid-row:1;width:32px;height:32px;border-radius:50%;border:1px solid #d3e6ea;background:#eef8fb;cursor:pointer;font-size:1.1rem}
#vsheet .vact select,#vsheet .vact .vwhere{grid-column:2;justify-self:start}
#vsheet .vact select{padding:5px 8px;border:1px solid #d3e6ea;border-radius:10px;background:#fff;font:inherit}
#vsheet .vwhere{font-weight:700;font-size:.95rem}
#vsheet .vtag{font-size:.85rem;font-weight:700;padding:2px 9px;border-radius:99px;color:#fff;background:#2f8f4e}#vsheet .vtag.rem{background:#c2553a}
#vsheet .vrow{display:flex;gap:8px;margin-top:12px}
#vsheet .vrow button{flex:1;min-width:0;white-space:nowrap;padding:12px 8px;font:inherit;font-size:1.1rem;font-weight:700;border:0;border-radius:99px;cursor:pointer;background:#0f6b78;color:#fff}
#vsheet .vrow .vno,#vsheet .vrow .vagain{background:#e9f1f2;color:#0b4f59}#vsheet [hidden]{display:none}`;
    document.head.appendChild(st);
    sheet = document.createElement('div'); sheet.className = 'vsheet'; sheet.id = 'vsheet'; sheet.hidden = true;
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'vhead');
    sheet.innerHTML = `<div class="vbox"><button type="button" class="vmic" aria-label="Parler ou arrêter l’écoute">🎤</button><p class="vhead" id="vhead">Je t’écoute…</p><p class="vheard"></p><div class="vacts"></div>
      <div class="vrow"><button type="button" class="btn vno">Annuler</button><button type="button" class="btn vagain" hidden>Redire</button><button type="button" class="btn vok" hidden>✓ Valider</button></div></div>`;
    document.body.appendChild(sheet);
  }
  /* bouton de Friscan (déjà dans la page) */
  const micb = document.getElementById('micb');
  if (micb) { micb.hidden = false; micb.setAttribute('data-voix', ''); const hf = document.getElementById('hdrFrigo'); if (hf) hf.classList.add('hasmic'); }

  /* ---------- comprendre la phrase ---------- */
  const NUM = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15, vingt: 20, trente: 30, quarante: 40, cinquante: 50, cent: 100, demi: 0.5, demie: 0.5 };
  const UNITS = [
    [/^(kg|kilo|kilos|kilogrammes?)$/, 'kg'], [/^(g|gr|grammes?)$/, 'g'],
    [/^(l|litres?)$/, 'l'], [/^(cl|centilitres?)$/, 'cl'], [/^(ml|millilitres?)$/, 'ml'],
    [/^paquets?$/, 'paquet'], [/^bo[iî]tes?$/, 'boîte'], [/^briques?$/, 'brique'], [/^plaquettes?$/, 'plaquette'],
    [/^sachets?$/, 'sachet'], [/^pots?$/, 'pot'], [/^bouteilles?$/, 'bouteille'], [/^tranches?$/, 'tranche'],
    [/^(bocaux|bocal)$/, 'bocal'], [/^barquettes?$/, 'barquette'], [/^tablettes?$/, 'tablette'], [/^gousses?$/, 'gousse'], [/^bottes?$/, 'botte'],
  ];
  const ADD = /^(?:ajoute[sz]?|rajoute[sz]?|mets|met|mettez|range[sz]?|note[sz]?|j'ai (?:re)?achet[ée]s?|j'ai pris|on a (?:re)?achet[ée]|il y a|y a)(?=\s|$)/;
  const REMOVE = /^(?:enl[èe]ve[sz]?|retire[sz]?|supprime[sz]?|efface[sz]?|j'ai (?:utilis[ée]|fini|termin[ée])|on a (?:utilis[ée]|fini)|il n'y a plus|il y a plus|y a plus|y'a plus|plus)(?=\s|$)/;
  const PLACE_WORDS = 'frigo|frigidaire|réfrigérateur|refrigerateur|congélateur|congelateur|congélo|congelo|congel|placards?|épicerie|garde-manger|cellier';
  const numOf = w => /^\d+(?:[.,]\d+)?$/.test(w) ? parseFloat(w.replace(',', '.')) : NUM[w];
  const unitOf = w => { for (const [rx, u] of UNITS) if (rx.test(w)) return u; return null; };

  function parse(text) {
    let t = ' ' + text.toLowerCase().replace(/[’`]/g, "'").replace(/[.!?;:]+/g, ' ').replace(/\s+/g, ' ') + ' ';
    t = t.replace(/\b(s'il te pla[iî]t|s'il vous pla[iî]t|merci|stp|svp|cookapli)\b/g, ' ');
    t = t.replace(/(\d)\s*(kg|g|gr|l|cl|ml)(?=\s)/g, '$1 $2');                                   /* « 250g » → « 250 g » */
    t = t.replace(/\bune? demi[- ]douzaine (?:d'|de )?/g, '6 ').replace(/\bune? douzaine (?:d'|de )?/g, '12 ');
    t = t.replace(/\bun (kilo|litre) et demi\b/g, '1.5 $1').replace(/\bun demi[- ](litre|kilo)\b/g, '0.5 $1');
    t = t.replace(/\s(?:à|a|dans|de|aux?|en) (?:mes|les|nos|ma|la) (?:réserves?|reserves?|stocks?|provisions)(?=\s)/g, ' ');
    /* endroit dit dans la phrase : placard, ou frigo / congélateur (= la liste des réserves) */
    let placeAll = null;
    const pm = t.match(new RegExp('(' + PLACE_WORDS + ')'));
    if (pm) placeAll = /placard|épicerie|garde|cellier/.test(pm[1]) ? 'placard' : 'frigo';
    t = t.replace(new RegExp('(?:\\b(?:au|à|a|dans|en|sur|aux|du)\\s+)?(?:(?:le|la|les|mon|ma|mes)\\s+)?(?:' + PLACE_WORDS + ')', 'g'), ' ');

    const out = []; let op = null;
    /* séparateurs dits (« et », virgule…) ou un nouveau verbe au milieu de la phrase */
    const segs = t.split(/\s*(?:,|\bet\b|\bpuis\b|\bainsi que\b)\s*|\s+(?=(?:ajoute|rajoute|enl[èe]ve|retire|supprime|mets)(?:\s|$))/);
    for (let s of segs.map(x => (x || '').trim()).filter(Boolean)) {
      let m;
      if ((m = s.match(REMOVE))) { op = 'remove'; s = s.slice(m[0].length).trim(); }
      else if ((m = s.match(ADD))) { op = 'add'; s = s.slice(m[0].length).trim(); }
      s = s.replace(/^(?:moi|nous|aussi|encore)\s+/, '');
      for (const piece of splitItems(s)) item(piece);
    }
    return out;

    function item(s) {
      const w = s.split(' ').filter(Boolean);
      let qty = null, unit = null, i = 0;
      if (w[i] && numOf(w[i]) !== undefined && w[i + 1]) { qty = numOf(w[i]); i++; }
      if (w[i] && unitOf(w[i]) && w[i + 1]) { unit = unitOf(w[i]); i++; if (qty === null) qty = 1; }
      let name = w.slice(i).join(' ');
      for (let k = 0; k < 2; k++) name = name.replace(/^(?:de la |de l'|du |des |de |d'|le |la |les |l')/, '');
      name = name.trim();
      if (!name) return;
      if (qty === 1 && !unit && /^une?$/.test(w[0])) qty = null;          /* « un poulet » : article, pas une quantité */
      if (qty !== null && !unit) unit = 'p';
      const id = guessIng(name, []);
      if (!op && !id) return;                                              /* ni verbe ni produit connu : bruit ou phrase hors sujet */
      const canPl = !!(id && ING[id].p);
      let place = placeAll || (canPl ? 'placard' : 'frigo');
      if (!canPl) place = 'frigo';                                          /* le placard ne contient que les produits de base */
      out.push({ op: op || 'add', qty, unit, typed: name, id, place });
    }
  }

  /* ---------- plusieurs produits dits sans « et » ----------
     « 250 g de beurre 6 œufs 2 litres de lait » : une quantité ou un article (du, des, de la, un, une)
     après un nom de produit commence un nouveau produit.
     « beurre lait farine œufs » : découpage par les noms d'ingrédients connus, si chaque mot en fait partie. */
  const ART = /^(?:de|du|des|la|le|les|l'|d')$/;
  const isName = w => numOf(w) === undefined && !unitOf(w) && !ART.test(w);
  function splitItems(s) {
    const words = s.split(' ').filter(Boolean), parts = [];
    let cur = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i], next = words[i + 1] || '';
      const starts = numOf(w) !== undefined || /^(?:du|des)$/.test(w) || (w === 'de' && (next === 'la' || /^l'/.test(next)));
      if (starts && cur.some(isName)) { parts.push(cur.join(' ')); cur = []; }
      cur.push(w);
    }
    if (cur.length) parts.push(cur.join(' '));
    return parts.flatMap(splitByNames);
  }
  /* noms et mots-clés des ingrédients, sans accents ni pluriel */
  const sing = s => s.split(' ').map(w => w.length > 3 ? w.replace(/[sx]$/, '') : w).join(' ');
  let KW = null;
  function keywords() {
    if (KW) return KW;
    KW = new Set();
    for (const d of Object.values(ING)) { if (d.old) continue; for (const k of [d.n, ...d.k]) { const n = sing(norm(k).trim()); if (n) KW.add(n); } }
    return KW;
  }
  function splitByNames(p) {
    const first = p.split(' ')[0];
    if (numOf(first) !== undefined && !/^une?$/.test(first)) return [p];   /* « 2 l de lait » : un seul produit */
    const head = p.match(/^(?:de la |de l'|du |des |de |d'|le |la |les |l'|une? )?/)[0];
    const words = p.slice(head.length).split(' ').filter(Boolean);
    if (words.length < 2) return [p];
    const kw = keywords(), found = [];
    for (let i = 0; i < words.length;) {
      let j = words.length;
      while (j > i && !kw.has(sing(norm(words.slice(i, j).join(' ')).trim()))) j--;
      if (j === i) return [p];                                              /* un mot inconnu (« beurre doux ») : on garde tel quel */
      found.push(words.slice(i, j).join(' ')); i = j;
    }
    return found.length > 1 ? [head + found[0], ...found.slice(1)] : [p];
  }
  window.friscanVoix = { parse };

  /* ---------- textes ---------- */
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  /* 30/11 : pour ces ingrédients, on garde le nom dit (« tomates pelées », « coulis »…) ; ils comptent quand même comme l'ingrédient pour les recettes */
  /* 05/12/2026 : on garde le nom dit pour les produits qui ont plusieurs sortes (crème fraîche / liquide, lait entier / demi-écrémé, lait d'amande…) */
  const GARDE_NOM = { sauce_tomate: 1, creme: 1, lait: 1, lait_vegetal: 1, lait_coco: 1, yaourt: 1, fromage: 1, fromage_rape: 1, fromage_frais: 1 };
  const label = a => !a.id ? cap(a.typed) : GARDE_NOM[a.id] && a.typed ? cap(a.typed) : ING[a.id].n;
  const qTxt = (q, u) => window.qteTxt({ qty: q, unit: u });
  const what = (q, u, n) => { n = n.toLowerCase(); if (q == null) return n; const t = qTxt(q, u); return u === 'p' ? t + ' ' + (q <= 1 ? n.replace(/s$/, '') : n) : t + (/^[aeiouyhéèêœ]/.test(n) ? " d'" : ' de ') + n; };

  /* ---------- fenêtre ---------- */
  const $v = s => sheet.querySelector(s);
  let rec = null, listening = false, pending = [], heard = '';
  function open() { sheet.hidden = false; document.body.classList.add('vopen'); }
  function close() { try { rec && rec.abort(); } catch (e) {} listening = false; sheet.hidden = true; document.body.classList.remove('vopen'); pending = []; }
  function showListen() {
    $v('.vhead').textContent = 'Je t’écoute…';
    $v('.vheard').textContent = 'Dis par exemple : « ajoute 250 g de beurre et 6 œufs »';
    $v('.vacts').innerHTML = ''; $v('.vok').hidden = true; $v('.vagain').hidden = true;
    $v('.vmic').classList.add('on');
  }
  function showConfirm() {
    $v('.vmic').classList.remove('on');
    $v('.vheard').textContent = heard ? '« ' + heard + ' »' : '';
    $v('.vagain').hidden = false;
    if (!pending.length) {
      $v('.vhead').textContent = heard ? 'Je n’ai pas compris' : 'Je n’ai rien entendu';
      $v('.vacts').innerHTML = '<p class="note">Essaie « ajoute 250 g de beurre » ou « il n’y a plus de lait ».</p>';
      $v('.vok').hidden = true; return;
    }
    $v('.vhead').textContent = 'Je fais ça ?';
    $v('.vacts').innerHTML = pending.map((a, i) => {
      const canPl = a.id && ING[a.id].p, q = a.qty != null ? qTxt(a.qty, a.unit) : '';
      const where = a.op !== 'add' ? '' : canPl
        ? `<select data-vi="${i}" aria-label="Où ranger ${esc(label(a))}"><option value="frigo"${a.place === 'frigo' ? ' selected' : ''}>Réserves</option><option value="placard"${a.place === 'placard' ? ' selected' : ''}>Réserves de base</option></select>`
        : '<span class="vwhere">Réserves</span>';
      return `<div class="vact"><span class="vtag${a.op === 'add' ? '' : ' rem'}">${a.op === 'add' ? 'Ajouter' : 'Retirer'}</span>
        <b>${a.id ? ING[a.id].e + ' ' : '🛒 '}${esc((q ? q + ' · ' : '') + label(a))}${a.id ? '' : '<small>produit non reconnu, gardé tel quel</small>'}</b>
        ${where}<button type="button" class="x" data-vdel="${i}" aria-label="Retirer cette ligne">×</button></div>`;
    }).join('');
    $v('.vok').hidden = false;
  }
  function listen() {
    try { speechSynthesis.cancel(); } catch (e) {}
    heard = ''; pending = []; open(); showListen();
    rec = new SR(); rec.lang = 'fr-FR'; rec.interimResults = true; rec.maxAlternatives = 1;
    rec.onresult = e => {
      heard = Array.from(e.results).map(r => r[0].transcript).join('');
      $v('.vheard').textContent = '« ' + heard + ' »';
    };
    rec.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { close(); toast('Micro refusé : autorise-le dans les réglages du navigateur.'); }
    };
    rec.onend = () => { if (!listening) return; listening = false; pending = parse(heard); showConfirm(); };
    try { rec.start(); listening = true; } catch (e) { close(); toast('Micro indisponible sur cet appareil.'); }
  }

  /* ---------- appliquer ---------- */
  const same = a => o => a.id && !GARDE_NOM[a.id] ? o.ing === a.id : norm(o.name) === norm(label(a));
  /* ajoute la quantité dite à o ({ qty, unit }) ; unités impossibles à convertir (g / boîte) : on garde la nouvelle */
  function plus(o, a, name, where) {
    if (a.qty == null) return o.qty != null ? `${name.toLowerCase()} déjà ${where}` : `${name} ${where}`;
    if (qteAdd(o, a.qty, a.unit, a.id)) return o.qty === a.qty && o.unit === a.unit ? `${what(a.qty, a.unit, name)} ${where}` : `${what(a.qty, a.unit, name)} en plus, ${qTxt(o.qty, o.unit)} en tout`;
    o.qty = a.qty; o.unit = a.unit; return `${name.toLowerCase()} : ${qTxt(a.qty, a.unit)}`;
  }
  /* retire la quantité dite ; renvoie [texte, épuisé ?] */
  function moins(o, a, name) {
    if (a.qty == null || o.qty == null || !qteAdd(o, -a.qty, a.unit, a.id)) return [`${name.toLowerCase()} retiré`, true];
    if (o.qty <= 0.0001) return [`${name.toLowerCase()} terminé`, true];
    return [`il reste ${what(o.qty, o.unit, name)}`, false];
  }

  function apply() {
    const S0 = H.lire(), before = JSON.parse(JSON.stringify(S0)), said = [];
    let fridge = JSON.parse(JSON.stringify(S0.fr)), placard = S0.pl.slice(); const plQte = JSON.parse(JSON.stringify(S0.plQ));
    for (const a of pending) {
      /* « il n'y a plus de sauce tomate » retire aussi les « tomates pelées » : même ingrédient */
      const name = label(a), f = fridge.find(same(a)) || (a.op !== 'add' && a.id ? fridge.find(o => o.ing === a.id) : undefined);
      if (a.op === 'add') {
        if (f) said.push(plus(f, a, name, 'dans tes réserves'));                           /* déjà dans la liste : on complète ce produit */
        else if (a.place === 'placard') {
          if (!placard.includes(a.id)) placard = [...placard, a.id];
          const o = plQte[a.id] || {};
          said.push(plus(o, a, name, 'dans tes réserves de base'));
          if (o.qty != null) plQte[a.id] = o;
        } else {
          const o = { uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, ing: a.id || null, other: !a.id, added: Date.now() };
          if (a.qty != null) { o.qty = a.qty; o.unit = a.unit; }
          fridge.unshift(o); said.push(`${what(a.qty, a.unit, name)} ajouté`);
        }
      } else if (f) {
        const [t, gone] = moins(f, a, name); said.push(t);
        if (gone) fridge = fridge.filter(o => o !== f);
      } else if (a.id && placard.includes(a.id)) {
        const o = plQte[a.id] || {}, [t, gone] = moins(o, a, name); said.push(t);
        if (gone) { placard = placard.filter(x => x !== a.id); delete plQte[a.id]; } else plQte[a.id] = o;
      } else said.push(`pas de ${name.toLowerCase()} dans tes réserves`);
    }
    const n = pending.length;
    H.ecrire({ fr: fridge, pl: placard, plQ: plQte }); close();
    const msg = cap(said.join(', '));
    toast('🎤 ' + msg, () => H.ecrire(before));
    speak('C’est noté. ' + msg);
    track('friscan-voix', n + (n > 1 ? ' actions' : ' action'));
  }
  function speak(m) {
    try {
      const u = new SpeechSynthesisUtterance(m.replace(/(\d) g\b/g, '$1 grammes').replace(/(\d) kg\b/g, '$1 kilos').replace(/(\d) l\b/g, '$1 litres').replace(/(\d) cl\b/g, '$1 centilitres').replace(/(\d) ml\b/g, '$1 millilitres'));
      u.lang = 'fr-FR'; speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) {}
  }

  /* ---------- événements ---------- */
  /* tous les boutons micro de la page, y compris ceux ajoutés plus tard (pages de profil copiées) */
  document.addEventListener('click', e => { const b = e.target.closest('[data-voix]'); if (b) { e.preventDefault(); listen(); } });
  $v('.vmic').addEventListener('click', () => { if (listening) { try { rec.stop(); } catch (e) {} } else listen(); });
  $v('.vagain').addEventListener('click', listen);
  $v('.vno').addEventListener('click', close);
  $v('.vok').addEventListener('click', apply);
  sheet.addEventListener('click', e => {
    if (e.target === sheet) { close(); return; }
    const d = e.target.closest('[data-vdel]');
    if (d) { pending.splice(+d.dataset.vdel, 1); showConfirm(); }
  });
  sheet.addEventListener('change', e => { const i = e.target.dataset.vi; if (i !== undefined) pending[i].place = e.target.value; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) close(); });
})();
