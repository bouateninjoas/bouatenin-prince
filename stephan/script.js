// ---------- Outils ----------
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n).toLocaleString('fr-FR') + ' FCFA';
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
const CATS = { kits: 'Kits Arduino', habits: 'Habits', electronique: 'Électronique' };
const PAYS = ['Paiement à la livraison'];
const STATUS = {
  'En attente': 'var(--wab);color:var(--wa)',
  'Payée': 'var(--pab);color:var(--pa)',
  'Livrée': 'var(--okb);color:var(--ok)',
  'Annulée': 'var(--soft);color:var(--mut)',
};

// ---------- État ----------
let products = [], orders = [], banner = null, cart = LS.get('sb_cart', []);
let admin = false, customer = null, adminTab = 'dash', msg = '', editingId = null;
const saveCart = () => LS.set('sb_cart', cart);
const byId = (id) => products.find((p) => p.id == id);
const cartCount = () => cart.reduce((a, c) => a + c.q, 0);
const cartTotal = () => cart.reduce((a, c) => { const p = byId(c.id); return a + (p ? p.price * c.q : 0); }, 0);

// ---------- Appels au serveur Flask (app.py) ----------
async function api(path, method = 'GET', body) {
  const r = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let d = null;
  try { d = await r.json(); } catch (e) {}
  if (!r.ok) throw new Error((d && d.error) || 'Erreur serveur');
  return d;
}

async function uploadProductImage() {
  const input = $('#img');
  if (!input || !input.files || !input.files[0]) return editingId ? (byId(editingId)?.image || '') : '';
  const form = new FormData();
  form.append('image', input.files[0]);
  const r = await fetch('/api/upload', { method: 'POST', body: form });
  let d = null;
  try { d = await r.json(); } catch (e) {}
  if (!r.ok) throw new Error((d && d.error) || 'Impossible de téléverser la photo');
  return d.url;
}

async function uploadBannerImage() {
  const input = $('#bimg');
  if (!input || !input.files || !input.files[0]) return banner ? (banner.image || '') : '';
  const form = new FormData();
  form.append('image', input.files[0]);
  const r = await fetch('/api/upload', { method: 'POST', body: form });
  let d = null;
  try { d = await r.json(); } catch (e) {}
  if (!r.ok) throw new Error((d && d.error) || 'Impossible de téléverser la bannière');
  return d.url;
}

// ---------- Morceaux communs ----------
const head = (cur) => '<header><a class="logo" href="#accueil">Steph<span>boutique.</span></a><nav>' +
  [['kits', 'Kits Arduino'], ['habits', 'Habits'], ['electronique', 'Électronique']]
    .map((x) => '<a href="#' + x[0] + '"' + (cur === x[0] ? ' class="on"' : '') + '>' + x[1] + '</a>').join('') +
  '</nav>' + (customer
    ? '<div class="auth-links"><span class="mut">Bonjour, ' + esc(customer.name) + '</span><button class="b sm out" data-act="customer-logout">Déconnexion</button></div>'
    : '<div class="auth-links"><a class="b sm out" href="#connexion">Connexion</a><a class="b sm blue" href="#inscription">Créer un compte</a></div>') +
  '<a class="b" href="#panier">Panier <span style="margin-left:6px;display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--lime);color:#171713">' + cartCount() + '</span></a></header>';
const foot = () => '<footer><strong class="logo">Steph<span>boutique.</span></strong><span>Abidjan, Côte d’Ivoire</span><a href="https://wa.me/2250712577111" target="_blank" rel="noopener">WhatsApp : +225 0712577111</a><span>Livraison partout en Côte d’Ivoire</span></footer>';
const productImage = (p) => p.image
  ? '<img src="' + esc(p.image) + '" alt="' + esc(p.name) + '" style="width:100%;height:100%;object-fit:cover">'
  : '<span>' + esc(p.name.charAt(0)) + '</span>';
const pcard = (p) => '<a class="card" href="#produit-' + p.id + '"><div class="ph" style="height:180px">' + (p.discount ? '<span style="position:absolute;z-index:2;left:10px;top:10px;background:#ef4444;color:#fff;border-radius:999px;padding:7px 10px;font-size:12px">-' + p.discount + '%</span>' : '') + productImage(p) + '</div><strong>' + esc(p.name) + '</strong><span>' + (p.old_price ? '<span class="mut" style="padding:0;text-decoration:line-through;margin-right:8px">' + fmt(p.old_price) + '</span>' : '') + '<strong style="padding:0;color:var(--lnk)">' + fmt(p.price) + '</strong>' + (p.stock <= 0 ? '<span class="mut" style="padding:0"> · Rupture</span>' : '') + '</span></a>';

// ---------- Pages ----------
function vHome() {
  const promoBanner = banner ? '<a ' + (banner.link ? 'href="' + esc(banner.link) + '"' : 'href="#kits"') + ' style="display:flex;align-items:center;min-height:' + (banner.image ? '300px' : '180px') + ';border-radius:28px;margin-bottom:18px;padding:38px;background:' + (banner.image ? 'linear-gradient(90deg,rgba(23,23,19,.92),rgba(23,23,19,.15)),url(' + esc(banner.image) + ') center/cover' : 'linear-gradient(135deg,#605bf6,#171713)') + ';color:#fff"><div><h2 style="font-size:clamp(28px,5vw,52px)">' + esc(banner.title) + '</h2><p style="margin:10px 0 0;opacity:.85;font-size:18px">' + esc(banner.subtitle) + '</p></div></a>' : '';
  return head('') + promoBanner + '<section class="hero"><div style="flex:1 1 340px;display:flex;flex-direction:column;gap:24px"><p style="margin:0;text-transform:uppercase;letter-spacing:.16em;font-size:12px;font-weight:800;color:var(--lime)">Nouvelle sélection</p><h1>Crée. Code.<br>Habille-toi.</h1><p style="margin:0;font-size:18px;line-height:1.6;color:#D1D5DB">Kits Arduino, composants électroniques et habits stylés. Livraison à Abidjan et partout en Côte d’Ivoire.</p><div style="display:flex;flex-wrap:wrap;gap:12px"><a class="b blue" href="#kits">Voir les kits</a><a class="b" style="background:#fff;color:#171713" href="#habits">Voir les habits</a></div></div></section>' +
    '<div class="row" style="margin-bottom:20px"><a class="cat f" href="#kits"><h2>Kits Arduino</h2><span>Cartes, kits, capteurs.</span></a><a class="cat" href="#electronique"><h2>Électronique</h2><span class="mut">Composants et accessoires.</span></a><a class="cat" href="#habits"><h2>Habits</h2><span class="mut">T-shirts, pantalons, tenues.</span></a></div>' +
    '<h2 style="margin:40px 0 20px;font-size:32px">Produits populaires</h2><div class="grid">' + products.slice(0, 4).map(pcard).join('') + '</div>' + foot();
}

function vCat(k) {
  const c = CATS[k], list = products.filter((p) => p.cat === c);
  return head(k) + '<h1 style="font-size:44px">' + c + '</h1><div class="chips">' +
    Object.keys(CATS).map((x) => '<a href="#' + x + '"' + (x === k ? ' class="on"' : '') + '>' + CATS[x] + '</a>').join('') +
    '</div><div class="grid">' + (list.length ? list.map(pcard).join('') : '<p class="mut">Aucun produit pour le moment.</p>') + '</div>' + foot();
}

function vProd(id) {
  const p = byId(id);
  if (!p) return head('') + '<p>Produit introuvable.</p>' + foot();
  return head('') + '<div class="mut" style="margin:8px 0 24px"><a href="#accueil">Accueil</a> / ' + esc(p.cat) + ' / ' + esc(p.name) + '</div><div class="row"><div class="ph" style="flex:1 1 380px;height:440px;border-radius:32px;font-size:80px">' + productImage(p) + '</div><div style="flex:1 1 380px;display:flex;flex-direction:column;gap:20px">' +
    '<span class="tag" style="align-self:flex-start;background:' + (p.stock > 0 ? 'var(--pab);color:var(--pa)' : 'var(--wab);color:var(--wa)') + '">' + (p.stock > 0 ? 'En stock (' + p.stock + ')' : 'Rupture') + '</span><h1 style="font-size:40px">' + esc(p.name) + '</h1><div style="font:700 30px \'Space Grotesk\',sans-serif;color:var(--lnk)">' + (p.old_price ? '<span style="font-size:18px;color:var(--mut);text-decoration:line-through;margin-right:10px">' + fmt(p.old_price) + '</span>' : '') + fmt(p.price) + (p.discount ? '<span style="display:inline-block;margin-left:10px;font-size:13px;background:#ef4444;color:#fff;border-radius:999px;padding:7px 10px">-' + p.discount + '%</span>' : '') + '</div><p class="mut" style="margin:0;line-height:1.6">' + esc(p.desc) + '</p>' +
    '<div style="display:flex;flex-wrap:wrap;gap:12px"><input id="qty" type="number" min="1" value="1" aria-label="Quantité" style="width:100px"><button class="b blue" data-act="add" data-id="' + p.id + '"' + (p.stock <= 0 ? ' disabled' : '') + '>Ajouter au panier</button></div><div id="note" class="mut"></div></div></div>' + foot();
}

function vCart() {
  if (msg) {
    const m = msg; msg = '';
    return head('') + '<div class="panel" style="text-align:center"><h1>Merci !</h1><p>' + esc(m) + '</p><a class="b blue" href="#accueil">Retour à l’accueil</a></div>' + foot();
  }
  const rows = cart.map((c) => {
    const p = byId(c.id);
    return p ? '<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;padding:12px 0;border-top:1px solid var(--line)"><div class="ph" style="width:72px;height:72px;font-size:28px">' + esc(p.name.charAt(0)) + '</div><div style="flex:1 1 160px"><strong>' + esc(p.name) + '</strong><div class="mut">' + fmt(p.price) + ' × ' + c.q + '</div></div><button class="b sm out" data-act="rm" data-id="' + p.id + '">Retirer</button></div>' : '';
  }).join('');
  const delivery = customer
    ? '<div class="panel" style="margin-top:20px"><h2>Livraison</h2><label for="nom">Nom complet</label><input id="nom" type="text" value="' + esc(customer.name) + '" autocomplete="name" required><label for="tel">Téléphone</label><input id="tel" type="tel" autocomplete="tel" required><label for="adr">Commune et quartier</label><input id="adr" type="text" autocomplete="street-address" required></div>'
    : '';
  const payment = customer
    ? '<div class="panel"><h2>Paiement</h2><p class="mut">Le règlement se fait à la réception de la commande. Aucun transfert Mobile Money sur le numéro du site n’est demandé.</p>' + PAYS.map((x, i) => '<label class="pay"><input type="radio" name="pay" value="' + x + '"' + (i === 0 ? ' checked' : '') + '> ' + x + '</label>').join('') + '</div><button class="b blue" style="width:100%;margin-top:16px" data-act="order">Confirmer la commande</button>'
    : '<div class="panel"><h2>Connexion requise</h2><p class="mut">Connecte-toi ou crée un compte pour confirmer ta commande.</p><a class="b blue" href="#connexion">Se connecter</a> <a class="b out" href="#inscription">Créer un compte</a></div>';
  return head('') + '<h1 style="font-size:44px;margin-bottom:24px">Mon panier</h1>' + (cart.length
    ? '<div class="row" style="align-items:flex-start"><div style="flex:1 1 420px"><div class="panel">' + rows + '</div>' + delivery + '</div><aside style="flex:1 1 340px">' + payment + '<div class="tot" style="margin-top:20px"><div style="display:flex;justify-content:space-between;font-size:20px;font-weight:600"><span>Total</span><span>' + fmt(cartTotal()) + '</span></div><div id="err" class="err"></div></div></aside></div>'
    : '<p class="mut">Ton panier est vide.</p>') + foot();
}

function vLogin() {
  if (customer) {
    return head('') + '<div class="panel" style="max-width:520px;margin:40px auto"><h1>Tu es déjà connecté</h1><p class="mut">Bonjour ' + esc(customer.name) + '.</p><a class="b blue" href="#panier">Retour au panier</a></div>' + foot();
  }
  return head('') + '<form class="panel auth-form" style="max-width:520px;margin:40px auto" data-form="customer-login"><h1>Connexion client</h1><p class="mut">Connecte-toi pour confirmer ta commande.</p><label for="login-email">Adresse email</label><input id="login-email" type="email" autocomplete="email" required><label for="login-password">Mot de passe</label><input id="login-password" type="password" autocomplete="current-password" required><button class="b blue" style="width:100%;margin-top:18px">Se connecter</button><div id="err" class="err" role="alert"></div><p class="mut">Pas encore de compte ? <a href="#inscription">Créer un compte</a></p></form>' + foot();
}

function vRegister() {
  if (customer) {
    return head('') + '<div class="panel" style="max-width:520px;margin:40px auto"><h1>Tu as déjà un compte</h1><p class="mut">Bonjour ' + esc(customer.name) + '.</p><a class="b blue" href="#panier">Retour au panier</a></div>' + foot();
  }
  return head('') + '<form class="panel auth-form" style="max-width:520px;margin:40px auto" data-form="customer-register"><h1>Créer un compte</h1><p class="mut">Un compte est nécessaire pour confirmer ta commande.</p><label for="register-name">Nom complet</label><input id="register-name" type="text" autocomplete="name" maxlength="100" required><label for="register-email">Adresse email</label><input id="register-email" type="email" autocomplete="email" maxlength="254" required><label for="register-password">Mot de passe (8 caractères minimum)</label><input id="register-password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required><button class="b blue" style="width:100%;margin-top:18px">Créer mon compte</button><div id="err" class="err" role="alert"></div><p class="mut">Tu as déjà un compte ? <a href="#connexion">Se connecter</a></p></form>' + foot();
}

function vAdmin() {
  if (!admin) {
    return head('admin') + '<div class="panel" style="max-width:420px;margin:40px auto"><h2>Connexion admin</h2><label for="pw">Mot de passe</label><input id="pw" type="password"><button class="b blue" style="width:100%;margin-top:16px" data-act="login">Se connecter</button><div id="err" class="err"></div></div>' + foot();
  }
  const sales = orders.filter((o) => o.status !== 'Annulée').reduce((a, o) => a + o.total, 0);
  const todo = orders.filter((o) => o.status === 'En attente').length;
  const low = products.filter((p) => p.stock <= 3);
  const tabs = '<div class="chips" style="margin-top:0">' + [['dash', 'Tableau de bord'], ['prod', 'Produits'], ['banner', 'Publicité']]
    .map((t) => '<a href="#admin" data-act="tab" data-t="' + t[0] + '"' + (adminTab === t[0] ? ' class="on"' : '') + '>' + t[1] + '</a>').join('') +
    '<a href="#admin" data-act="logout">Déconnexion</a></div>';
  let body;
  if (adminTab === 'dash') {
    body = '<div class="row"><div class="stat d"><small>Ventes</small><b>' + fmt(sales) + '</b></div><div class="stat"><small>Commandes à traiter</small><b>' + todo + '</b></div><div class="stat"><small>Commandes au total</small><b>' + orders.length + '</b></div><div class="stat"><small>Stock faible</small><b>' + low.length + '</b></div></div>' +
      '<div class="panel" style="margin-top:20px"><h2 style="margin-bottom:12px">Commandes</h2><div class="tw"><table><thead><tr><th>N°</th><th>Client</th><th>Paiement</th><th>Montant</th><th>Statut</th></tr></thead><tbody>' +
      (orders.length ? orders.map((o) => '<tr><td>' + o.id + '</td><td>' + esc(o.nom) + '<div class="mut">' + esc(o.tel) + ' · ' + esc(o.adr) + '</div></td><td>' + esc(o.pay) + '</td><td>' + fmt(o.total) + '</td><td><select aria-label="Statut" data-act="status" data-id="' + o.id + '">' + Object.keys(STATUS).map((s) => '<option' + (s === o.status ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></td></tr>').join('') : '<tr><td colspan="5" class="mut">Aucune commande pour le moment.</td></tr>') +
      '</tbody></table></div></div><div class="panel" style="margin-top:20px"><h2 style="margin-bottom:12px">Alertes de stock</h2>' +
      (low.length ? low.map((p) => '<div style="padding:8px 0;border-top:1px solid var(--line)">' + esc(p.name) + ' : ' + p.stock + ' restant(s)</div>').join('') : '<span class="mut">Rien à signaler.</span>') + '</div>';
  } else if (adminTab === 'banner') {
    body = '<div class="row" style="align-items:flex-start"><div class="panel" style="flex:1 1 420px"><h2>Bannière publicitaire</h2><label for="bt">Titre</label><input id="bt" type="text" placeholder="Exemple : Grandes promotions de Noël"><label for="bs">Texte promotionnel</label><input id="bs" type="text" placeholder="Jusqu’à -30% sur une sélection"><label for="bl">Lien au clic</label><input id="bl" type="text" placeholder="#kits ou https://..."><label for="bimg">Image de fond</label><input id="bimg" type="file" accept="image/png,image/jpeg,image/webp"><div id="banner-preview" style="height:220px;border:1px solid var(--line);border-radius:16px;margin-top:10px;overflow:hidden;background:linear-gradient(135deg,#605bf6,#171713);display:grid;place-items:center;color:#fff">Aucune image</div><button class="b blue" style="width:100%;margin-top:16px" data-act="savebanner">Publier la bannière</button><button class="b out" style="width:100%;margin-top:8px" data-act="removebanner">Masquer la bannière</button><div id="err" class="err"></div></div><div class="panel" style="flex:1 1 420px"><h2>Prévisualisation</h2><p class="mut">La bannière apparaît en haut de la page d’accueil.</p></div></div>';
  } else {
    body = '<div class="row" style="align-items:flex-start"><div class="panel" style="flex:1 1 320px"><h2 id="product-form-title">' + (editingId ? 'Modifier le produit' : 'Ajouter un produit') + '</h2><label for="n">Nom</label><input id="n" type="text"><label for="d">Description</label><textarea id="d"></textarea><label for="p">Prix normal (FCFA)</label><input id="p" type="number" min="0"><label for="pp">Prix promotionnel (FCFA)</label><input id="pp" type="number" min="0" placeholder="0 = pas de réduction"><label for="s">Stock</label><input id="s" type="number" min="0"><label for="c">Catégorie</label><select id="c">' +
      Object.keys(CATS).map((k) => '<option>' + CATS[k] + '</option>').join('') + '</select><label for="img">Photo du produit</label><input id="img" type="file" accept="image/png,image/jpeg,image/webp,image/gif"><div id="image-preview" style="height:180px;border:1px solid var(--line);border-radius:16px;margin-top:10px;overflow:hidden;background:var(--soft);display:grid;place-items:center;color:var(--mut)">Aucune photo sélectionnée</div><button class="b blue" style="width:100%;margin-top:16px" data-act="' + (editingId ? 'savep' : 'addp') + '">' + (editingId ? 'Mettre à jour' : 'Enregistrer le produit') + '</button>' + (editingId ? '<button class="b out" style="width:100%;margin-top:8px" data-act="cancel-edit">Annuler la modification</button>' : '') + '<div id="err" class="err"></div></div>' +
      '<div class="panel" style="flex:2 1 420px"><h2 style="margin-bottom:12px">Produits</h2><div class="tw"><table><thead><tr><th>Produit</th><th>Prix</th><th>Stock</th><th>Actions</th></tr></thead><tbody>' +
      (products.length ? products.map((p) => '<tr><td>' + esc(p.name) + '<div class="mut">' + esc(p.cat) + '</div></td><td>' + fmt(p.price) + '</td><td><input type="number" min="0" value="' + p.stock + '" aria-label="Stock" data-act="stock" data-id="' + p.id + '" style="width:90px;height:40px"></td><td><div style="display:flex;gap:6px"><button class="b sm out" data-act="editp" data-id="' + p.id + '">Modifier</button><button class="b sm red" data-act="delp" data-id="' + p.id + '">Supprimer</button></div></td></tr>').join('') : '<tr><td colspan="4" class="mut">Aucun produit. Ajoute le premier depuis le formulaire.</td></tr>') +
      '</tbody></table></div></div></div>';
  }
  return head('admin') + '<h1 style="font-size:40px;margin-bottom:16px">Admin</h1>' + tabs + body + foot();
}

// ---------- Navigation ----------
async function route() {
  const h = location.hash.replace('#', '') || 'accueil';
  try {
    products = await api('/products');
    banner = await api('/banner');
    const account = await api('/me');
    admin = account.admin;
    customer = account.customer;
    if (h === 'admin') {
      orders = admin ? await api('/orders') : [];
    }
  } catch (e) {
    $('#app').innerHTML = '<p>Impossible de joindre le serveur. Lance <code>python app.py</code>.</p>';
    return;
  }
  let html;
  if (CATS[h]) html = vCat(h);
  else if (h.startsWith('produit-')) html = vProd(h.slice(8));
  else if (h === 'panier') html = vCart();
  else if (h === 'connexion') html = vLogin();
  else if (h === 'inscription') html = vRegister();
  else if (h === 'admin') html = vAdmin();
  else html = vHome();
  $('#app').innerHTML = html;
  if (admin && adminTab === 'prod' && editingId) {
    const p = byId(editingId);
    if (p) {
      $('#n').value = p.name;
      $('#d').value = p.desc;
      $('#p').value = p.price;
      $('#s').value = p.stock;
      $('#c').value = p.cat;
      $('#pp').value = p.promo_price || '';
      if (p.image) {
        $('#image-preview').innerHTML = '<img src="' + esc(p.image) + '" alt="' + esc(p.name) + '" style="width:100%;height:100%;object-fit:cover">';
      }
    }
  }
  if (admin && adminTab === 'banner' && banner) {
    if ($('#bt')) $('#bt').value = banner.title || '';
    if ($('#bs')) $('#bs').value = banner.subtitle || '';
    if ($('#bl')) $('#bl').value = banner.link || '';
    if ($('#banner-preview') && banner.image) {
      $('#banner-preview').innerHTML = '<img src="' + esc(banner.image) + '" alt="Bannière" style="width:100%;height:100%;object-fit:cover">';
    }
  }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

// ---------- Actions ----------
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const a = t.dataset.act, id = t.dataset.id;
  const err = (m) => { const x = $('#err'); if (x) x.textContent = m; };
  try {
    if (a === 'add') {
      const q = Math.max(1, parseInt($('#qty').value) || 1);
      const c = cart.find((x) => x.id == id);
      if (c) c.q += q; else cart.push({ id: +id, q });
      saveCart();
      $('#note').textContent = 'Ajouté au panier.';
      document.querySelector('header .b').textContent = 'Panier (' + cartCount() + ')';
    } else if (a === 'rm') {
      cart = cart.filter((x) => x.id != id); saveCart(); route();
    } else if (a === 'order') {
      const nom = $('#nom').value.trim(), tel = $('#tel').value.trim(), adr = $('#adr').value.trim();
      const pay = document.querySelector('input[name=pay]:checked').value;
      await api('/orders', 'POST', { nom, tel, adr, pay, items: cart });
      cart = []; saveCart();
      msg = 'Commande enregistrée. Le paiement se fera à la livraison. Nous te contacterons pour confirmer la livraison.';
      route();
    } else if (a === 'login') {
      await api('/login', 'POST', { password: $('#pw').value }); route();
    } else if (a === 'logout') {
      await api('/logout', 'POST'); route();
    } else if (a === 'customer-logout') {
      await api('/logout', 'POST'); customer = null; route();
    } else if (a === 'tab') {
      e.preventDefault(); adminTab = t.dataset.t; route();
    } else if (a === 'addp') {
      const image = await uploadProductImage();
      await api('/products', 'POST', { name: $('#n').value, desc: $('#d').value, price: $('#p').value, promo_price: $('#pp').value, old_price: $('#p').value, stock: $('#s').value, cat: $('#c').value, image });
      route();
    } else if (a === 'editp') {
      editingId = +id; route();
    } else if (a === 'cancel-edit') {
      editingId = null; route();
    } else if (a === 'savep') {
      const image = await uploadProductImage();
      await api('/products/' + editingId, 'PATCH', { name: $('#n').value, desc: $('#d').value, price: $('#p').value, promo_price: $('#pp').value, old_price: $('#p').value, stock: $('#s').value, cat: $('#c').value, image });
      editingId = null; route();
    } else if (a === 'savebanner') {
      const image = await uploadBannerImage();
      await api('/banner', 'POST', { title: $('#bt').value, subtitle: $('#bs').value, link: $('#bl').value, image });
      route();
    } else if (a === 'removebanner') {
      await api('/banner', 'DELETE');
      banner = null;
      route();
    } else if (a === 'delp') {
      await api('/products/' + id, 'DELETE'); route();
    }
  } catch (ex) { err(ex.message); }
});

document.addEventListener('submit', async (e) => {
  const form = e.target;
  if (!form.matches('form[data-form]')) return;
  e.preventDefault();
  const errorNode = form.querySelector('#err');
  try {
    if (form.dataset.form === 'customer-register') {
      await api('/register', 'POST', {
        name: $('#register-name').value.trim(),
        email: $('#register-email').value.trim(),
        password: $('#register-password').value,
      });
    } else if (form.dataset.form === 'customer-login') {
      await api('/customer/login', 'POST', {
        email: $('#login-email').value.trim(),
        password: $('#login-password').value,
      });
    } else {
      return;
    }
    location.hash = '#panier';
  } catch (ex) {
    if (errorNode) errorNode.textContent = ex.message;
  }
});

document.addEventListener('change', async (e) => {
  const t = e.target, a = t.dataset.act, id = t.dataset.id;
  if (t.id === 'img' && t.files && t.files[0]) {
    const preview = $('#image-preview');
    if (preview) {
      preview.innerHTML = '<img src="' + URL.createObjectURL(t.files[0]) + '" alt="Prévisualisation" style="width:100%;height:100%;object-fit:cover">';
    }
  }
  if (t.id === 'bimg' && t.files && t.files[0]) {
    const preview = $('#banner-preview');
    if (preview) {
      preview.innerHTML = '<img src="' + URL.createObjectURL(t.files[0]) + '" alt="Prévisualisation bannière" style="width:100%;height:100%;object-fit:cover">';
    }
  }
  try {
    if (a === 'status') { await api('/orders/' + id, 'PATCH', { status: t.value }); route(); }
    else if (a === 'stock') { await api('/products/' + id, 'PATCH', { stock: t.value }); }
  } catch (ex) { alert(ex.message); }
});

route();