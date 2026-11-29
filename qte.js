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
