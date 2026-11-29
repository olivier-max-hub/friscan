/* Cookapli — quantités en réserve, communes à Friscan (Mes réserves) et à la liste de courses (29/11/2026)
   Une quantité est un objet { qty, unit } ; unit = 'g', 'kg', 'ml', 'cl', 'l', 'p' (pièce) ou une unité libre (boîte, sachet…).
   Conversions avec la densité (d) et le poids d'une pièce (pu) du référentiel ING (data.js). */
var QTE_METRIC = { g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], cl: ['ml', 10], l: ['ml', 1000] };

/* « 250 g », « 2 l », « 6 », « 1 boîte », « 2 boîtes » */
function qteTxt(o) {
  var q = (Math.round(o.qty * 100) / 100).toString().replace('.', ',');
  if (!o.unit || o.unit === 'p') return q;
  var u = o.qty > 1 && !/^(g|kg|l|cl|ml)$/.test(o.unit) ? (o.unit === 'bocal' ? 'bocaux' : o.unit + 's') : o.unit;
  return q + ' ' + u;
}

/* convertit q de l'unité from vers to ; null si impossible (boîte → g…) */
function qteConv(q, from, to, id) {
  from = from || 'p'; to = to || 'p';
  if (from === to) return q;
  var d = (id && typeof ING !== 'undefined' && ING[id]) || {}, dens = d.d || 1, pu = d.pu;
  var base = function (u) { return QTE_METRIC[u] ? QTE_METRIC[u] : u === 'p' ? ['p', 1] : null; };
  var a = base(from), b = base(to);
  if (!a || !b) return null;
  var v = q * a[1];
  if (a[0] !== b[0]) {
    var g = a[0] === 'g' ? v : a[0] === 'ml' ? v * dens : pu ? v * pu : null;
    if (g == null) return null;
    v = b[0] === 'g' ? g : b[0] === 'ml' ? g / dens : pu ? g / pu : null;
    if (v == null) return null;
  }
  return v / b[1];
}

/* ajoute (ou retire si q < 0) une quantité à o ; false si les unités ne se convertissent pas */
function qteAdd(o, q, u, id) {
  if (o.qty == null) { if (q < 0) return false; o.qty = q; o.unit = u; return true; }
  var c = qteConv(q, u, o.unit, id); if (c == null) return false;
  o.qty += c;
  if (QTE_METRIC[o.unit]) {                                    /* garde une unité lisible : 1200 g → 1,2 kg */
    var v = o.qty * QTE_METRIC[o.unit][1];
    o.unit = QTE_METRIC[o.unit][0] === 'g' ? (v >= 1000 ? 'kg' : 'g') : (v >= 1000 ? 'l' : v >= 100 ? 'cl' : 'ml');
    o.qty = v / QTE_METRIC[o.unit][1];
  }
  o.qty = Math.round(o.qty * 1000) / 1000;
  return true;
}

/* quantité écrite (recette, liste de courses, emballage) → [{ q, u }] ou null
   « 200 g », « 200 g de pâtes », « 2 à 3 », « ½ », « 1 noix », « 2 c. à s. », « 2 jaunes + 1 entier », « 6 x 125 g », « 1 L » */
function qteLire(str, id) {
  if (!str) return null;
  var out = [], base = id && typeof ING !== 'undefined' && ING[id] && ING[id].u === 'ml' ? 'ml' : 'g';
  var parts = String(str).replace(/½/g, '1/2').replace(/¼/g, '1/4').replace(/¾/g, '3/4').split('+');
  for (var i = 0; i < parts.length; i++) {
    var s = parts[i].trim().toLowerCase(), mult = 1;
    var m0 = s.match(/^(\d+)\s*[x×]\s*(\d.*)$/);                  /* « 6 x 125 g » */
    if (m0) { mult = +m0[1]; s = m0[2]; }
    var m = s.match(/^(\d+(?:[.,]\d+)?)(?:\s*\/\s*(\d+))?(?:\s*(?:à|-|–)\s*\d+(?:[.,]\d+)?)?\s*(.*)$/);
    if (!m) return null;
    var q = parseFloat(m[1].replace(',', '.')) / (m[2] ? +m[2] : 1) * mult, r = m[3], u = 'p', x;
    if ((x = r.match(/^(kg|g|gr|grammes?|mg|l|litres?|cl|dl|ml)\b/))) {
      u = { gr: 'g', gramme: 'g', grammes: 'g', mg: 'g', dl: 'cl', litre: 'l', litres: 'l' }[x[1]] || x[1];
      if (x[1] === 'mg') q /= 1000; if (x[1] === 'dl') q *= 10;
    }
    else if (/^(c\.?\s*à\s*s|cuill?[eè]?r?e?s?\.?\s*à\s*soupe|cs\b)/.test(r)) { q *= 15; u = base; }
    else if (/^(c\.?\s*à\s*c|cuill?[eè]?r?e?s?\.?\s*à\s*caf|cc\b)/.test(r)) { q *= 5; u = base; }
    else if (/^noix\b/.test(r)) { q *= 10; u = 'g'; }
    else if (/^noisettes?\b/.test(r)) { q *= 5; u = 'g'; }
    else if (/^filets?\b/.test(r)) { q *= 10; u = base; }
    else if (/^poignées?\b/.test(r)) { q *= 30; u = 'g'; }
    else if (/^pincées?\b/.test(r)) { u = 'g'; }
    else if (/^(un )?peu\b/.test(r)) { q *= 5; u = base; }
    else if ((x = r.match(/^(?:petite |grosse )?(tranche|boîte|boite|sachet|pot|brique|gousse|botte|plaquette|paquet|bocal|barquette|tablette)s?\b/))) u = x[1] === 'boite' ? 'boîte' : x[1];
    out.push({ q: q, u: u });
  }
  return out;
}

/* additionne plusieurs quantités écrites (ex. celles de plusieurs recettes) → { qty, unit } ou null.
   Les textes sans quantité lisible (« sel ») sont ignorés. */
function qteSomme(list, id) {
  var o = {};
  (list || []).forEach(function (t) {
    var parts = qteLire(t, id); if (!parts) return;
    parts.forEach(function (p) { if (!qteAdd(o, p.q, p.u, id) && o.qty == null) { o.qty = p.q; o.unit = p.u; } });
  });
  return o.qty == null ? null : o;
}

/* ---------- réserves et recettes ---------- */
/* les réserves enregistrées sur le téléphone (mêmes clés que Friscan) */
function qteReserves() {
  var get = function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  var fr = get('friscan.fridge', []), pl = get('friscan.placard', null), plQ = get('friscan.placardQte', {});
  if (!Array.isArray(fr)) fr = [];
  if (!Array.isArray(pl)) pl = typeof PLACARD_DEFAUT !== 'undefined' ? PLACARD_DEFAUT : [];
  if (!plQ || typeof plQ !== 'object') plQ = {};
  return { fr: fr, pl: pl, plQ: plQ, eq: typeof SUBST !== 'undefined' ? SUBST : {} };
}
/* quantité disponible d'un ingrédient (équivalents compris) → { has, q, u } ;
   q = null si au moins un produit n'a pas de quantité connue (on ne peut pas compter) */
function qteDispo(id, R, u) {
  var ids = [id].concat(R.eq[id] || []), items = R.fr.filter(function (f) { return f.ing && ids.indexOf(f.ing) >= 0; });
  var pls = ids.filter(function (x) { return R.pl.indexOf(x) >= 0 && !items.some(function (f) { return f.ing === x; }); });
  if (!items.length && !pls.length) return { has: false, q: 0, u: u };
  var tot = 0;
  for (var i = 0; i < items.length; i++) {
    if (items[i].qty == null) return { has: true, q: null, u: u };
    var c = qteConv(items[i].qty, items[i].unit, u, items[i].ing); if (c == null) return { has: true, q: null, u: u };
    tot += c;
  }
  for (var j = 0; j < pls.length; j++) {
    var o = R.plQ[pls[j]]; if (!o || o.qty == null) return { has: true, q: null, u: u };
    var c2 = qteConv(o.qty, o.unit, u, pls[j]); if (c2 == null) return { has: true, q: null, u: u };
    tot += c2;
  }
  return { has: true, q: tot, u: u };
}
/* état d'un ingrédient de recette (ligne str, k fois la recette) par rapport aux réserves R :
   'absent' (pas en réserve), 'manque' (pas assez : q / u = ce qu'il manque), 'ok' (assez, ou quantité inconnue) */
function qteEtat(id, str, k, R) {
  var b = qteBesoin(str, id, k);
  var d = qteDispo(id, R, b ? b.u : 'g');
  if (!d.has) return { etat: 'absent', besoin: b };
  if (!b || d.q == null || d.q >= b.q * 0.98) return { etat: 'ok', besoin: b };
  var m = b.q - d.q;
  if (b.u === 'p' || !QTE_METRIC[b.u]) m = Math.ceil(m - 0.05);              /* 0,4 œuf manquant → 1 œuf */
  else m = Math.ceil(m * 100) / 100;
  return { etat: 'manque', q: m, u: b.u, besoin: b };
}

/* « J'ai fait cette recette » hors de Friscan (Livre de recettes) : lignes = [{ id, t }] (ingrédient reconnu, texte de la ligne),
   k = multiplicateur de quantités. Retire seulement ce que la recette utilise, produits qui périment le plus tôt d'abord.
   Renvoie { pris: [noms], gardes: [noms sans quantité connue], annuler: fonction } */
function qteCuisiner(lignes, k) {
  var R = qteReserves(), avant = { f: localStorage.getItem('friscan.fridge'), p: localStorage.getItem('friscan.placard'), q: localStorage.getItem('friscan.placardQte') };
  var vus = {}, pris = [], gardes = [], nom = function (id) { return typeof ING !== 'undefined' && ING[id] ? ING[id].n.toLowerCase() : id; };
  lignes.forEach(function (l) {
    if (!l.id || vus[l.id]) return; vus[l.id] = 1;
    var ids = [l.id].concat(R.eq[l.id] || []);
    var items = R.fr.filter(function (f) { return f.ing && ids.indexOf(f.ing) >= 0; })
      .sort(function (a, b) { return (a.dlc || '9999') < (b.dlc || '9999') ? -1 : (a.dlc || '9999') > (b.dlc || '9999') ? 1 : 0; });
    var pls = ids.filter(function (x) { return R.pl.indexOf(x) >= 0; });
    if (!items.length && !pls.length) return;                                   /* pas en réserve */
    var b = qteBesoin(l.t, l.id, k);
    var avecQ = items.filter(function (f) { return f.qty != null; }), plAvecQ = pls.filter(function (x) { return R.plQ[x] && R.plQ[x].qty != null; });
    if (!b) return;                                                              /* la recette ne donne pas de quantité (« sel ») */
    if (!avecQ.length && !plAvecQ.length) { gardes.push(nom(l.id)); return; }    /* quantité en réserve inconnue */
    for (var i = 0; i < avecQ.length && b.q > 0.0005; i++) { var r = qtePrendre(avecQ[i], b, avecQ[i].ing); if (r) b = r; }
    for (var j = 0; j < plAvecQ.length && b.q > 0.0005; j++) {
      var o = R.plQ[plAvecQ[j]], r2 = qtePrendre(o, b, plAvecQ[j]); if (r2) b = r2;
      if (o.qty <= 0) { delete R.plQ[plAvecQ[j]]; R.pl = R.pl.filter(function (x) { return x !== plAvecQ[j]; }); }
    }
    pris.push(nom(l.id));
  });
  R.fr = R.fr.filter(function (f) { return f.qty == null || f.qty > 0; });
  try {
    localStorage.setItem('friscan.fridge', JSON.stringify(R.fr)); localStorage.setItem('friscan.placard', JSON.stringify(R.pl)); localStorage.setItem('friscan.placardQte', JSON.stringify(R.plQ));
  } catch (e) {}
  return { pris: pris, gardes: gardes, annuler: function () {
    try { ['f', 'p', 'q'].forEach(function (c) { var k2 = { f: 'friscan.fridge', p: 'friscan.placard', q: 'friscan.placardQte' }[c]; if (avant[c] == null) localStorage.removeItem(k2); else localStorage.setItem(k2, avant[c]); }); } catch (e) {}
  } };
}

/* quantité demandée par une ligne de recette pour k fois la recette → { q, u } ou null si illisible */
function qteBesoin(str, id, k) {
  var parts = qteLire(str, id); if (!parts) return null;
  var o = {};
  for (var i = 0; i < parts.length; i++) if (!qteAdd(o, parts[i].q * (k || 1), parts[i].u, id)) return null;
  return o.qty == null ? null : { q: o.qty, u: o.unit };
}
/* prend dans la réserve o au plus la quantité b = { q, u } ; renvoie ce qui manque encore ({ q, u }, q = 0 si tout a été pris)
   ou null si les unités ne se convertissent pas. Ce qui reste dans o n'est jamais retiré. */
function qtePrendre(o, b, id) {
  if (o.qty == null) return null;
  var c = qteConv(b.q, b.u, o.unit, id); if (c == null) return null;
  var pris = Math.min(c, o.qty);
  qteAdd(o, -pris, o.unit, id);
  if (o.qty < 0.0005) o.qty = 0;
  return { q: c > 0 ? b.q * (1 - pris / c) : 0, u: b.u };
}
