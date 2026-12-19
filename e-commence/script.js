/* ===== CONFIG : à modifier par le propriétaire ===== */
var CFG={adminEmail:'bouateninjoas@gmail.com',supportEmail:'bouateninjoas@gmail.com',adminPass:'dibango@01',commission:5};
/* ================================================== */
var CATS=['Téléphones & Accessoires','Informatique & Tech','Maison & Déco','Mode & Beauté','Sport & Loisirs','Électronique','Jouets & Jeux','Santé & Bien-être','Automobile','Autres'];
var D={users:[],products:[],orders:[],cart:[],banners:[],staff:[],supportTickets:[],sess:null,seq:1};
var UI={cat:'',q:'',vt:'dash',at:'dash',img:'',ban:'',vid:''};
var SL={i:0,t:null};
try{var s=localStorage.getItem('marketci');if(s)D=Object.assign(D,JSON.parse(s))}catch(e){}
function save(){try{localStorage.setItem('marketci',JSON.stringify(D))}catch(e){toast('Stockage plein : image trop lourde ?')}}
function esc(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function fc(n){return Number(n).toLocaleString('fr-FR')+' FCFA'}
function $(i){return document.getElementById(i)}
function v(i){var e=$(i);return e?e.value.trim():''}
function toast(m){var t=$('toast');t.textContent=m;t.style.display='block';setTimeout(function(){t.style.display='none'},2500)}
function uid(){return D.seq++}
function go(h){if(location.hash.slice(1)===h)render();else location.hash=h}
function me(){var s=D.sess;if(!s)return null;if(s.role==='admin'){if(s.owner)return{role:'admin',name:'Propriétaire',owner:true};var st=D.staff.find(function(x){return x.id===s.id&&x.active});return st?{role:'admin',name:st.name,perms:st.perms}:null}return D.users.find(function(u){return u.id===s.id})||null}
function can(k){var u=me();return !!u&&u.role==='admin'&&(!!u.owner||(u.perms||[]).indexOf(k)>-1)}
function hash(t){var b=new TextEncoder().encode('mci:'+t);return crypto.subtle.digest('SHA-256',b).then(function(h){return Array.from(new Uint8Array(h)).map(function(x){return x.toString(16).padStart(2,'0')}).join('')})}
function err(m){var e=$('err');if(e)e.textContent=m;return false}
function normalizePhone(phone){
 var digits=String(phone||'').replace(/\D/g,'');
 return digits.length===13&&digits.indexOf('225')===0?digits.slice(3):digits;
}

/* ===== Header ===== */
function header(){
 var u=me(),r='';
 if(!u)r='<button class="btn out sm" onclick="go(\'login\')">Connexion</button><button class="btn sm" onclick="go(\'signup\')">S’inscrire</button><button class="btn out sm" onclick="go(\'seller-signup\')">Devenir vendeur</button>';
 else{
  if(u.role==='client')r+='<span style="cursor:pointer" onclick="go(\'cart\')">🛒<b class="badge">'+D.cart.reduce(function(a,c){return a+c.q},0)+'</b></span><a onclick="go(\'my-orders\')">Mes commandes</a>';
  if(u.role==='vendor')r+='<button class="btn sm" onclick="go(\'vendor\')">Mon espace vendeur</button>';
  if(u.role==='admin')r+='<button class="btn sm" onclick="go(\'admin\')">Espace admin</button>';
  r+='<span>👤 '+esc(u.name)+'</span><button class="btn out sm" onclick="logout()">Déconnexion</button>';
 }
 r+='<button class="btn out sm" onclick="installMCIApp()">Installer l’application</button>';
 var mark='<span class="logo-mark" aria-hidden="true"><svg viewBox="0 0 48 48" role="img"><path class="bag" d="M11 16h26l-2.2 23H13.2L11 16Z"/><path class="handle" d="M18 17v-3.5C18 9.5 20.7 7 24 7s6 2.5 6 6.5V17"/><path class="m" d="M16.5 32.5V22l7.5 7 7.5-7v10.5"/></svg></span>';
 $('hd').innerHTML='<div class="logo" onclick="go(\'home\')" aria-label="Accueil MarketCI">'+mark+'<span class="brand-name">Market<span>CI</span></span></div><div class="search"><input id="sq" type="search" placeholder="Rechercher un produit..." value="'+esc(UI.q)+'" aria-label="Rechercher un produit" onkeydown="if(event.key===\'Enter\')search()"><button class="btn" onclick="search()">Rechercher</button></div><div class="hd-r">'+r+'</div>';
}
function search(){UI.q=v('sq');go('home');render()}

/* ===== Pages ===== */
function activeProducts(){return D.products.filter(function(p){var o=D.users.find(function(u){return u.id===p.vid});return o&&o.active&&p.stock>0})}
function pcard(p){
 var old=p.old>p.price?'<span class="tag">-'+Math.round(100-p.price*100/p.old)+'%</span>':'';
 return '<div class="card">'+old+'<div class="pimg" onclick="go(\'product-'+p.id+'\')">'+(p.img?'<img src="'+p.img+'" alt="">':'📦')+'</div><b class="product-title" onclick="go(\'product-'+p.id+'\')">'+esc(p.name)+'</b><small>'+esc(p.shop)+'</small><span class="price">'+fc(p.price)+'</span><button class="btn" onclick="addCart('+p.id+')">Ajouter au panier</button></div>';
}
function pHome(){
 var l=activeProducts().filter(function(p){return(!UI.cat||p.cat===UI.cat)&&(!UI.q||p.name.toLowerCase().indexOf(UI.q.toLowerCase())>-1)});
 var holiday=today()>='2026-12-01'&&today()<'2027-01-01';
 var christmas='<section class="christmas-hero" aria-label="Vœux de Noël de MarketCI"><img class="christmas-photo" src="assets/noel-marketci.jpg" alt="Une famille réunie pour célébrer Noël"><div class="christmas-shade"></div><div class="christmas-copy"><span class="christmas-kicker">MarketCI vous souhaite</span><h1>Joyeux<br>Noël&nbsp;!</h1><p>Que la magie des fêtes remplisse votre maison de joie, de partage et de beaux souvenirs.</p><button class="christmas-cta" onclick="document.getElementById(\'products-list\').scrollIntoView({behavior:\'smooth\'})">Découvrir la boutique <span aria-hidden="true">→</span></button></div><span class="christmas-sparkle sparkle-one" aria-hidden="true">✦</span><span class="christmas-sparkle sparkle-two" aria-hidden="true">✧</span><span class="christmas-greeting" aria-hidden="true">Belles fêtes ✦</span></section>';
 return '<div class="home"><aside class="side"><h4>☰ Toutes les catégories</h4><a class="'+(UI.cat?'':'on')+'" onclick="setCat(\'\')">Tous les articles</a>'+CATS.map(function(c,i){return'<a class="'+(UI.cat===c?'on':'')+'" onclick="setCat('+i+')">'+esc(c)+'</a>'}).join('')+'</aside><div>'+
 (holiday?christmas:(activeBanners().length?slider():'<div class="hero"><h1>MarketCI</h1><h2>La marketplace de Côte d’Ivoire pour tous !</h2><ul><li>Achetez en toute confiance</li><li>Vendez facilement</li><li>Livrez partout en Côte d’Ivoire</li></ul><button class="btn" onclick="go(\'seller-signup\')">Devenir vendeur</button></div>'))+
 '<h3 id="products-list">'+(UI.cat?esc(UI.cat):'Articles disponibles')+'</h3>'+
 (l.length?'<div class="grid">'+l.map(pcard).join('')+'</div>':'<div class="empty">Aucun article pour le moment.<br>Les vendeurs publient leurs produits ici dès qu’ils ont ouvert leur boutique.</div>')+'</div></div>';
}
function setCat(i){UI.cat=i===''?'':CATS[i];render()}
function pProduct(id){
 var p=D.products.find(function(x){return x.id===id});if(!p)return'<div class="empty">Article introuvable.</div>';
 var available=activeProducts().filter(function(x){return x.id!==p.id});
 var related=available.filter(function(x){return x.cat===p.cat}).concat(available.filter(function(x){return x.cat!==p.cat})).slice(0,4);
 return '<div class="detail"><div class="pimg">'+(p.img?'<img src="'+p.img+'" alt="">':'📦')+'</div><div><h2 style="margin:0">'+esc(p.name)+'</h2><p style="color:var(--mut);margin:4px 0">Vendu par '+esc(p.shop)+' · '+esc(p.cat)+'</p><span class="price" style="font-size:26px">'+fc(p.price)+'</span>'+(p.old>p.price?'<s style="color:var(--mut)">'+fc(p.old)+'</s>':'')+(p.size?'<p><b>Tailles disponibles :</b> '+esc(p.size)+'</p>':'')+(p.color?'<p><b>Couleurs disponibles :</b> '+esc(p.color)+'</p>':'')+'<p><span class="st l">✔ '+p.stock+' en stock</span></p><p>'+esc(p.desc)+'</p><button class="btn" onclick="addCart('+p.id+')">🛒 Ajouter au panier</button></div></div>'+(related.length?'<section class="recommendations"><h3>Articles recommandés</h3><div class="grid">'+related.map(pcard).join('')+'</div></section>':'');
}
function authForm(t){return '<div class="box narrow"><h2 style="margin-top:0">'+t+'</h2><div class="f"><div class="full"><label>Email</label><input id="em" type="email"></div><div class="full"><label>Mot de passe</label><input id="pw" type="password"></div></div><p class="err" id="err"></p><button class="btn" onclick="login()">Se connecter</button> <a onclick="go(\'signup\')" style="color:var(--o)">Créer un compte client</a></div>'}
function pLogin(){return authForm('Connexion')}
function pSignup(){
 return '<div class="box narrow"><h2 style="margin-top:0">Créer un compte client</h2><p style="color:var(--mut)">Un compte est nécessaire pour acheter des articles.</p><div class="f"><div class="full"><label>Nom complet *</label><input id="nm"></div><div><label>Téléphone *</label><input id="ph"></div><div><label>Email *</label><input id="em" type="email"></div><div class="full"><label>Mot de passe (6 caractères min.) *</label><input id="pw" type="password"></div></div><p class="err" id="err"></p><button class="btn" onclick="register(\'client\')">S’inscrire</button> <a onclick="go(\'login\')" style="color:var(--o)">J’ai déjà un compte</a></div>';
}
function pSellerSignup(){
 return '<div class="box"><h2 style="margin-top:0">Vendez sur MarketCI</h2><p>Ouvrez votre boutique gratuitement et vendez partout en Côte d’Ivoire. Voici comment ça marche :</p><div class="how"><div><b>1</b>Remplissez le formulaire ci-dessous pour créer votre boutique.</div><div><b>2</b>Connectez-vous : vous arrivez directement dans votre Espace vendeur.</div><div><b>3</b>Ajoutez vos articles : nom, photo, prix, stock et description.</div><div><b>4</b>Recevez les commandes, préparez-les, marquez-les expédiées puis livrées.</div></div><p style="color:var(--mut)">MarketCI prélève une commission de <b>'+CFG.commission+' %</b> sur chaque vente livrée. Vous gérez la livraison de vos commandes.</p></div>'+
 '<div class="box narrow" style="max-width:640px"><h3 style="margin-top:0">Formulaire d’inscription vendeur</h3><p style="color:var(--mut)">Un même numéro ne peut être utilisé que pour un seul compte vendeur.</p><div class="f"><div><label>Nom du responsable *</label><input id="nm"></div><div><label>Nom de la boutique *</label><input id="shop"></div><div><label>Téléphone *</label><input id="ph" type="tel" autocomplete="tel"></div><div><label>Email *</label><input id="em" type="email"></div><div><label>Ville *</label><input id="city" placeholder="Abidjan"></div><div><label>Commune / Quartier *</label><input id="com" placeholder="Cocody, Angré"></div><div class="full"><label for="cat">Genre de produits vendus *</label><select id="cat" onchange="toggleSellerCategory()">'+CATS.map(function(c){return'<option>'+esc(c)+'</option>'}).join('')+'</select></div><div class="full" id="catOtherField" hidden><label for="catOther">Précisez ce que vous souhaitez vendre *</label><input id="catOther" maxlength="120" placeholder="Ex. produits artisanaux, fournitures scolaires"></div><div class="full"><label>Mot de passe (6 caractères min.) *</label><input id="pw" type="password"></div><div class="full"><label><input type="checkbox" id="ok"> J’ai compris le fonctionnement et j’accepte la commission de '+CFG.commission+' % ainsi que les conditions de vente.</label></div></div><p class="err" id="err"></p><button class="btn" onclick="register(\'vendor\')">Créer ma boutique</button></div>';
}
function toggleSellerCategory(){
 var field=$('catOtherField');
 if(field)field.hidden=v('cat')!=='Autres';
}

function pSupport(){
 var u=me();
 var name=u?esc(u.name):'';
 var email=u&&u.email?esc(u.email):'';
 return '<div class="support-page"><div class="support-hero"><p class="support-kicker">Service client MarketCI</p><h1>Besoin d’aide ?</h1><p>Signalez un problème avec une commande, un compte, un vendeur ou un paiement.</p></div><div class="support-layout"><div class="box support-form"><h2 style="margin-top:0">Contacter l’assistance</h2><p style="color:var(--mut)">Votre demande sera enregistrée sur cet appareil. Pour nous la transmettre aussi par e-mail, envoyez le message dans votre application e-mail après son ouverture.</p><div class="f"><div><label>Votre nom *</label><input id="support-name" autocomplete="name" value="'+name+'"></div><div><label>Votre adresse e-mail *</label><input id="support-email" type="email" autocomplete="email" value="'+email+'"></div><div class="full"><label>Sujet *</label><select id="support-topic"><option>Problème de commande</option><option>Problème de livraison</option><option>Compte ou connexion</option><option>Question sur un vendeur</option><option>Paiement</option><option>Autre problème</option></select></div><div class="full"><label>Votre message *</label><textarea id="support-message" rows="6" maxlength="3000" placeholder="Décrivez le problème et indiquez votre numéro de commande si possible."></textarea></div></div><p class="err" id="support-error"></p><button class="btn" onclick="sendSupport()">Enregistrer et ouvrir l’e-mail <span aria-hidden="true">→</span></button></div><aside class="box support-direct"><h3>Autres moyens de contact</h3><p><b>E-mail</b><br><a href="mailto:'+CFG.supportEmail+'">'+CFG.supportEmail+'</a></p><p><b>Délai de réponse</b><br>Nous répondons dès que possible.</p><p><b>Avant de contacter</b><br>Gardez votre numéro de commande pour accélérer le traitement.</p></aside></div></div>';
}

function sendSupport(){
 var name=v('support-name'),email=v('support-email'),topic=v('support-topic'),message=v('support-message');
 var errorEl=$('support-error');
 if(!name||!email||!topic||!message){errorEl.textContent='Veuillez remplir tous les champs obligatoires.';return}
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){errorEl.textContent='Veuillez saisir une adresse e-mail valide.';return}
 var u=me();
 var ticket={id:uid(),name:name,email:email,senderType:u?(u.role==='vendor'?'Vendeur':'Client'):'Visiteur',topic:topic,message:message,date:new Date().toISOString(),status:'Nouveau'};
 D.supportTickets.unshift(ticket);save();
 var subject='[MarketCI] '+topic+' - '+name;
 var body='Nom : '+name+'\nE-mail : '+email+'\nSujet : '+topic+'\n\nMessage :\n'+message;
 errorEl.textContent='Demande enregistrée sur cet appareil. Envoyez aussi l’e-mail pour nous la transmettre.';
 window.location.href='mailto:'+CFG.supportEmail+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
}

function toggleSupportTicket(id){
 var ticket=D.supportTickets.find(function(x){return x.id===id});
 if(!ticket)return;
 ticket.status=ticket.status==='Traité'?'Nouveau':'Traité';
 save();render();
}
function deleteSupportTicket(id){
 if(!confirm('Supprimer cette demande de la boîte de réception ?'))return;
 D.supportTickets=D.supportTickets.filter(function(x){return x.id!==id});
 save();render();
}

/* ===== Auth ===== */
function register(role){
 var d={nm:v('nm'),em:v('em').toLowerCase(),ph:v('ph'),pw:v('pw')};
 if(!d.nm||!d.em||!d.ph)return err('Remplissez tous les champs obligatoires.');
 if(d.pw.length<6)return err('Mot de passe trop court (6 caractères min.).');
 if(D.users.some(function(u){return u.email===d.em})||d.em===CFG.adminEmail.toLowerCase())return err('Cet email est déjà utilisé.');
 if(role==='vendor'&&D.users.some(function(u){return u.role==='vendor'&&normalizePhone(u.phone)===normalizePhone(d.ph)}))return err('Ce numéro est déjà associé à un compte vendeur.');
 var extra={};
 if(role==='vendor'){extra={shop:v('shop'),city:v('city'),com:v('com'),cat:v('cat'),catDetail:v('catOther')};
  if(!extra.shop||!extra.city||!extra.com)return err('Remplissez tous les champs obligatoires.');
  if(extra.cat==='Autres'&&!extra.catDetail)return err('Précisez ce que vous souhaitez vendre.');
  if(!$('ok').checked)return err('Vous devez accepter les conditions.');}
 hash(d.pw).then(function(h){
  if(role==='vendor'&&D.users.some(function(u){return u.role==='vendor'&&normalizePhone(u.phone)===normalizePhone(d.ph)}))return err('Ce numéro est déjà associé à un compte vendeur.');
  var u=Object.assign({id:uid(),role:role,name:d.nm,email:d.em,phone:d.ph,pass:h,active:true,date:new Date().toISOString()},extra);
  D.users.push(u);D.sess={role:role,id:u.id};save();toast('Compte créé !');go(role==='vendor'?'vendor':'home');
 });
}
function login(){
 var em=v('em').toLowerCase(),pw=v('pw');
 if(!em||!pw)return err('Entrez votre email et mot de passe.');
 hash(pw).then(function(h){
  var u=D.users.find(function(x){return x.email===em&&x.pass===h});
  if(!u)return err('Email ou mot de passe incorrect.');
  if(!u.active)return err('Ce compte est suspendu. Contactez MarketCI.');
  D.sess={role:u.role,id:u.id};save();go(u.role==='vendor'?'vendor':'home');
 });
}
function adminLogin(){
 var em=v('em').toLowerCase(),pw=v('pw');
 if(em===CFG.adminEmail.toLowerCase()&&pw===CFG.adminPass){D.sess={role:'admin',owner:true};save();go('admin');return}
 hash(pw).then(function(h){
  var st=D.staff.find(function(x){return x.email===em&&x.pass===h});
  if(!st)return err('Identifiants administrateur incorrects.');
  if(!st.active)return err('Ce compte est suspendu.');
  D.sess={role:'admin',id:st.id};save();go('admin');
 });
}
function logout(){D.sess=null;D.cart=[];save();go('home')}

/* ===== Panier / commandes ===== */
function addCart(id){
 var u=me();if(!u||u.role!=='client'){toast('Connectez-vous avec un compte client pour acheter.');go('login');return}
 var p=D.products.find(function(x){return x.id===id}),c=D.cart.find(function(x){return x.id===id});
 if(c){if(c.q<p.stock)c.q++}else D.cart.push({id:id,q:1});
 save();header();toast('Ajouté au panier');
}
function chg(id,d){var c=D.cart.find(function(x){return x.id===id}),p=D.products.find(function(x){return x.id===id});c.q+=d;if(c.q<1)D.cart=D.cart.filter(function(x){return x.id!==id});else if(c.q>p.stock)c.q=p.stock;save();render()}
function cartTotal(){return D.cart.reduce(function(a,c){var p=D.products.find(function(x){return x.id===c.id});return a+(p?p.price*c.q:0)},0)}
function pCart(){
 var u=me();if(!u||u.role!=='client')return authForm('Connectez-vous pour voir votre panier');
 if(!D.cart.length)return'<div class="empty">Votre panier est vide.</div>';
 var rows=D.cart.map(function(c){var p=D.products.find(function(x){return x.id===c.id});return'<div class="row"><span>'+esc(p.name)+' <small style="color:var(--mut)">('+esc(p.shop)+')</small></span><span><button class="btn out sm" onclick="chg('+c.id+',-1)">−</button> '+c.q+' <button class="btn out sm" onclick="chg('+c.id+',1)">+</button> &nbsp; '+fc(p.price*c.q)+'</span></div>'}).join('');
 return'<div class="dash" style="grid-template-columns:2fr 1fr"><div class="box"><h3 style="margin-top:0">🚚 Adresse de livraison (Côte d’Ivoire uniquement)</h3><div class="f"><div><label>Nom complet *</label><input id="a1" value="'+esc(u.name)+'"></div><div><label>Téléphone *</label><input id="a2" value="'+esc(u.phone)+'"></div><div><label>Ville *</label><input id="a3" placeholder="Abidjan"></div><div><label>Commune / Quartier *</label><input id="a4" placeholder="Cocody, Angré"></div><div class="full"><label>Adresse précise *</label><input id="a5"></div><div class="full"><label>Instructions (optionnel)</label><textarea id="a6" rows="2"></textarea></div></div></div><div class="box"><h4 style="margin-top:0">Résumé de la commande</h4>'+rows+'<div class="row"><span>Frais de livraison</span><span>2 000 FCFA</span></div><div class="row"><b>Total à payer</b><b class="price" style="margin:0">'+fc(cartTotal()+2000)+'</b></div><p class="err" id="err"></p><button class="btn" style="width:100%" onclick="order()">Confirmer la commande</button><small style="color:var(--mut)">Paiement à la livraison.</small></div></div>';
}
function order(){
 var a={n:v('a1'),p:v('a2'),v:v('a3'),q:v('a4'),a:v('a5'),i:v('a6')};
 if(!a.n||!a.p||!a.v||!a.q||!a.a)return err('Remplissez l’adresse de livraison.');
 var items=D.cart.map(function(c){var p=D.products.find(function(x){return x.id===c.id});p.stock-=c.q;return{pid:p.id,vid:p.vid,name:p.name,price:p.price,q:c.q,status:'En préparation'}});
 D.orders.push({id:uid(),cid:D.sess.id,cname:a.n,addr:a,items:items,ship:2000,date:new Date().toISOString()});
 D.cart=[];save();toast('Commande envoyée !');go('my-orders');
}
function pMyOrders(){
 var u=me();if(!u||u.role!=='client')return authForm('Connexion');
 var l=D.orders.filter(function(o){return o.cid===u.id}).reverse();
 if(!l.length)return'<div class="empty">Vous n’avez pas encore de commande.</div>';
 return'<h2>Mes commandes</h2><div class="scroll"><table><tr><th>N°</th><th>Article</th><th>Qté</th><th>Total</th><th>Statut</th></tr>'+l.map(function(o){return o.items.map(function(i){return'<tr><td>#'+o.id+'</td><td>'+esc(i.name)+'</td><td>'+i.q+'</td><td>'+fc(i.price*i.q)+'</td><td><span class="st '+stc(i.status)+'">'+i.status+'</span></td></tr>'}).join('')}).join('')+'</table></div>';
}
function stc(s){return s==='Livrée'?'l':s==='Expédiée'?'e':''}

/* ===== Espace vendeur ===== */
function pVendor(){
 var u=me();if(!u||u.role!=='vendor')return authForm('Connexion vendeur');
 var t=UI.vt,mp=D.products.filter(function(p){return p.vid===u.id}),mi=[];
 D.orders.forEach(function(o){o.items.forEach(function(i,k){if(i.vid===u.id)mi.push({o:o,i:i,k:k})})});
 var ca=mi.filter(function(x){return x.i.status==='Livrée'}).reduce(function(a,x){return a+x.i.price*x.i.q},0);
 var menu=[['dash','Tableau de bord'],['prods','Mes produits'],['orders','Mes commandes']].map(function(m){return'<a class="'+(t===m[0]?'on':'')+'" onclick="UI.vt=\''+m[0]+'\';render()">'+m[1]+'</a>'}).join('');
 var c='';
 if(t==='dash')c='<h2 style="margin-top:0">Bienvenue, '+esc(u.shop)+'</h2><div class="kpis"><div>📦<b>'+mp.length+'</b>Produits</div><div>🛒<b>'+mi.length+'</b>Commandes</div><div>💰<b>'+fc(ca)+'</b>Ventes livrées</div><div>🏷️<b>'+fc(Math.round(ca*CFG.commission/100))+'</b>Commission ('+CFG.commission+'%)</div></div>'+
  '<div class="box"><b>Pour bien démarrer</b><div class="how"><div><b>1</b>Allez dans « Mes produits » et ajoutez votre premier article.</div><div><b>2</b>Les clients le voient sur l’accueil et commandent.</div><div><b>3</b>Dans « Mes commandes », suivez chaque livraison.</div></div></div>';
 if(t==='prods')c='<div class="box"><h3 style="margin-top:0">Ajouter un article</h3><div class="f"><div class="full"><label>Nom de l’article *</label><input id="pn"></div><div><label>Catégorie *</label><select id="pc">'+CATS.map(function(x){return'<option>'+esc(x)+'</option>'}).join('')+'</select></div><div><label>Stock *</label><input id="ps" type="number" min="1" value="1"></div><div><label>Prix (FCFA) *</label><input id="pp" type="number" min="1"></div><div><label>Ancien prix (optionnel)</label><input id="po" type="number" min="0"></div><div><label>Tailles disponibles (optionnel)</label><input id="pSize" maxlength="120" placeholder="Ex. S, M, L ou 42"></div><div><label>Couleurs disponibles (optionnel)</label><input id="pColor" maxlength="120" placeholder="Ex. Noir, blanc, rouge"></div><div class="full"><label>Description</label><textarea id="pd" rows="3"></textarea></div><div class="full"><label>Photo</label><input type="file" accept="image/*" onchange="pickImg(this)"></div></div><p class="err" id="err"></p><button class="btn" onclick="addProduct()">Publier l’article</button></div>'+
  (mp.length?'<div class="grid">'+mp.map(function(p){return'<div class="card"><div class="pimg">'+(p.img?'<img src="'+p.img+'" alt="">':'📦')+'</div><b>'+esc(p.name)+'</b>'+(p.size?'<small>Tailles : '+esc(p.size)+'</small>':'')+(p.color?'<small>Couleurs : '+esc(p.color)+'</small>':'')+'<small>Stock : '+p.stock+'</small><span class="price">'+fc(p.price)+'</span><button class="btn red sm" onclick="delProduct('+p.id+')">Supprimer</button></div>'}).join('')+'</div>':'<div class="empty">Vous n’avez pas encore d’article.</div>');
 if(t==='orders')c='<h2 style="margin-top:0">Gestion des livraisons</h2>'+(mi.length?'<div class="scroll"><table><tr><th>Commande</th><th>Produit</th><th>Client</th><th>Adresse</th><th>Statut</th><th>Action</th></tr>'+mi.reverse().map(function(x){var s=x.i.status,nx=s==='En préparation'?'Expédiée':s==='Expédiée'?'Livrée':'';return'<tr><td>#'+x.o.id+'</td><td>'+esc(x.i.name)+' ×'+x.i.q+'</td><td>'+esc(x.o.addr.n)+'<br><small>'+esc(x.o.addr.p)+'</small></td><td>'+esc(x.o.addr.v)+', '+esc(x.o.addr.q)+'<br><small>'+esc(x.o.addr.a)+'</small></td><td><span class="st '+stc(s)+'">'+s+'</span></td><td>'+(nx?'<button class="btn out sm" onclick="setSt('+x.o.id+','+x.k+',\''+nx+'\')">Marquer '+nx.toLowerCase()+'</button>':'—')+'</td></tr>'}).join('')+'</table></div>':'<div class="empty">Aucune commande pour le moment.</div>');
 return'<div class="dash"><div class="menu"><h4>🛍️ Espace Vendeur</h4>'+menu+'</div><div>'+c+'</div></div>';
}
function pickImg(inp){
 var f=inp.files[0];if(!f)return;var r=new FileReader();
 r.onload=function(){var im=new Image();im.onload=function(){var s=Math.min(1,400/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*s;c.height=im.height*s;c.getContext('2d').drawImage(im,0,0,c.width,c.height);UI.img=c.toDataURL('image/jpeg',.7)};im.src=r.result};
 r.readAsDataURL(f);
}
function addProduct(){
 var u=me(),n=v('pn'),p=+v('pp'),s=+v('ps');
 if(!n||!(p>0)||!(s>0))return err('Nom, prix et stock sont obligatoires.');
 D.products.push({id:uid(),vid:u.id,shop:u.shop,name:n,cat:v('pc'),price:p,old:+v('po')||0,stock:s,desc:v('pd'),size:v('pSize'),color:v('pColor'),img:UI.img});
 UI.img='';save();toast('Article publié !');render();
}
function delProduct(id){if(D.sess&&D.sess.role==='admin'&&!can('prods'))return;if(confirm('Supprimer cet article ?')){D.products=D.products.filter(function(p){return p.id!==id});save();render()}}
function setSt(oid,k,s){D.orders.find(function(o){return o.id===oid}).items[k].status=s;save();render()}

/* ===== Espace admin (propriétaire) ===== */
function pAdmin(){
 var u=me();
 if(!u||u.role!=='admin')return'<div class="box narrow"><h2 style="margin-top:0">🛡️ Espace administrateur</h2><div class="f"><div class="full"><label>Email</label><input id="em"></div><div class="full"><label>Mot de passe</label><input id="pw" type="password"></div></div><p class="err" id="err"></p><button class="btn" onclick="adminLogin()">Entrer</button></div>';
 var t=UI.at,V=D.users.filter(function(x){return x.role==='vendor'}),C=D.users.filter(function(x){return x.role==='client'});
 var items=[];D.orders.forEach(function(o){o.items.forEach(function(i){items.push(i)})});
 var ca=items.filter(function(i){return i.status==='Livrée'}).reduce(function(a,i){return a+i.price*i.q},0);
 var okT=function(k){return k==='dash'||(k==='team'?!!u.owner:can(k))};if(!okT(t))t='dash';var menu=[['dash','Tableau de bord'],['vendors','Vendeurs'],['clients','Clients'],['prods','Produits'],['orders','Commandes'],['support','Assistance'],['ads','Publicités'],['team','Équipe']].filter(function(m){return okT(m[0])}).map(function(m){return'<a class="'+(t===m[0]?'on':'')+'" onclick="UI.at=\''+m[0]+'\';render()">'+m[1]+'</a>'}).join('');
 function ur(x){return'<tr><td>'+esc(x.name)+(x.shop?'<br><small>'+esc(x.shop)+' – '+esc(x.city)+'</small>':'')+'</td><td>'+esc(x.email)+'<br><small>'+esc(x.phone)+'</small></td><td><span class="st '+(x.active?'l':'')+'">'+(x.active?'Actif':'Suspendu')+'</span></td><td><button class="btn out sm" onclick="toggleU('+x.id+')">'+(x.active?'Suspendre':'Réactiver')+'</button></td></tr>'}
 var c='';
 if(t==='dash')c='<h2 style="margin-top:0">Tableau de bord</h2><div class="kpis"><div>👥<b>'+C.length+'</b>Clients</div><div>🏪<b>'+V.length+'</b>Vendeurs</div><div>🛒<b>'+D.orders.length+'</b>Commandes</div><div>💰<b>'+fc(ca)+'</b>Ventes livrées</div>'+(u.owner?'<div>🏷️<b>'+fc(Math.round(ca*CFG.commission/100))+'</b>Vos commissions</div>':'')+'</div>';
 if(t==='vendors')c='<h2 style="margin-top:0">Vendeurs</h2><div class="scroll"><table><tr><th>Vendeur</th><th>Contact</th><th>Statut</th><th>Action</th></tr>'+(V.map(ur).join('')||'<tr><td colspan="4">Aucun vendeur inscrit.</td></tr>')+'</table></div>';
 if(t==='clients')c='<h2 style="margin-top:0">Clients</h2><div class="scroll"><table><tr><th>Client</th><th>Contact</th><th>Statut</th><th>Action</th></tr>'+(C.map(ur).join('')||'<tr><td colspan="4">Aucun client inscrit.</td></tr>')+'</table></div>';
 if(t==='prods')c='<h2 style="margin-top:0">Produits</h2><div class="scroll"><table><tr><th>Article</th><th>Boutique</th><th>Prix</th><th>Stock</th><th></th></tr>'+(D.products.map(function(p){return'<tr><td>'+esc(p.name)+'</td><td>'+esc(p.shop)+'</td><td>'+fc(p.price)+'</td><td>'+p.stock+'</td><td><button class="btn red sm" onclick="delProduct('+p.id+')">Supprimer</button></td></tr>'}).join('')||'<tr><td colspan="5">Aucun produit.</td></tr>')+'</table></div>';
 if(t==='orders')c='<h2 style="margin-top:0">Commandes</h2><div class="scroll"><table><tr><th>N°</th><th>Client</th><th>Articles</th><th>Total</th><th>Statut</th></tr>'+(D.orders.map(function(o){return'<tr><td>#'+o.id+'</td><td>'+esc(o.cname)+'<br><small>'+esc(o.addr.v)+', '+esc(o.addr.q)+'</small></td><td>'+o.items.map(function(i){return esc(i.name)+' ×'+i.q}).join('<br>')+'</td><td>'+fc(o.items.reduce(function(a,i){return a+i.price*i.q},0)+o.ship)+'</td><td>'+o.items.map(function(i){return'<span class="st '+stc(i.status)+'">'+i.status+'</span>'}).join(' ')+'</td></tr>'}).join('')||'<tr><td colspan="5">Aucune commande.</td></tr>')+'</table></div>';
 if(t==='support')c='<h2 style="margin-top:0">Boîte de réception — assistance</h2><p style="color:var(--mut)">Les demandes enregistrées sur cet appareil apparaissent ici. Répondez aux clients par e-mail.</p><div class="scroll"><table><tr><th>Reçu le</th><th>Expéditeur</th><th>Sujet et message</th><th>Statut</th><th>Actions</th></tr>'+(D.supportTickets.map(function(x){return'<tr><td>'+esc(new Date(x.date).toLocaleString('fr-FR'))+'</td><td>'+esc(x.senderType||'Client')+'<br><b>'+esc(x.name)+'</b><br><a href="mailto:'+encodeURIComponent(x.email)+'">'+esc(x.email)+'</a></td><td><b>'+esc(x.topic)+'</b><p style="white-space:pre-wrap;margin:6px 0">'+esc(x.message)+'</p></td><td><span class="st '+(x.status==='Traité'?'l':'')+'">'+esc(x.status||'Nouveau')+'</span></td><td><a class="btn out sm" href="mailto:'+encodeURIComponent(x.email)+'?subject='+encodeURIComponent('Re: [MarketCI] '+x.topic)+'">Répondre</a><br><button class="btn out sm" style="margin-top:6px" onclick="toggleSupportTicket('+x.id+')">'+(x.status==='Traité'?'Rouvrir':'Marquer traité')+'</button><br><button class="btn red sm" style="margin-top:6px" onclick="deleteSupportTicket('+x.id+')">Supprimer</button></td></tr>'}).join('')||'<tr><td colspan="5">Aucune demande reçue pour le moment.</td></tr>')+'</table></div>';

 if(t==='ads')c='<h2 style="margin-top:0">Publicités (bannière d’accueil)</h2><div class="box"><p style="margin-top:0;color:var(--mut)">Ajoutez des images publicitaires : elles remplacent la bannière orange et défilent automatiquement sur l’accueil. Supprimez-les toutes pour revenir à la bannière d’origine.</p><div class="f"><div class="full"><label>Image (format conseillé : 1200 × 400 px) *</label><input type="file" accept="image/*" onchange="pickBanner(this)"></div><div class="full"><label>OU une vidéo : choisissez un fichier mp4 (3 Mo max)</label><input type="file" accept="video/mp4,video/webm" onchange="pickVideo(this)"></div><div class="full"><label>OU le nom/lien d’une vidéo déjà dans votre dossier (ex : video-livraison.mp4)</label><input id="bv" placeholder="video-livraison.mp4"></div><div><label>Titre (optionnel)</label><input id="bt"></div><div><label>Lien au clic (optionnel)</label><input id="bl" placeholder="https://..."></div><div><label>Début d’affichage (optionnel)</label><input id="bs" type="date"></div><div><label>Fin d’affichage (optionnel)</label><input id="be" type="date"></div></div><p class="err" id="err"></p><button class="btn" onclick="addBanner()">Publier la publicité</button></div>'+(D.banners.length?D.banners.map(function(b){return'<div class="box">'+(b.video?'<video src="'+esc(b.video)+'" controls muted style="width:100%;max-height:260px;border-radius:8px"></video>':'<img src="'+b.img+'" alt="" style="width:100%;border-radius:8px">')+'<div class="row"><span>'+esc(b.title||'Sans titre')+(b.link?' <small style="color:var(--mut)">→ '+esc(b.link)+'</small>':'')+' <span class="st '+(bstat(b)==='En ligne'?'l':'')+'">'+bstat(b)+'</span>'+(b.start||b.end?' <small style="color:var(--mut)">'+(b.start||'…')+' → '+(b.end||'…')+'</small>':'')+'</span><button class="btn red sm" onclick="delBanner('+b.id+')">Supprimer</button></div></div>'}).join(''):'<div class="empty">Aucune publicité pour le moment.</div>');

 if(t==='team'){var PL={vendors:'Vendeurs',clients:'Clients',prods:'Produits',orders:'Commandes',support:'Assistance',ads:'Publicités'};
  c='<h2 style="margin-top:0">Équipe (collègues et employés)</h2><div class="box"><p style="margin-top:0;color:var(--mut)">Créez un accès pour un collègue. Il se connecte sur la même page admin avec son email et son mot de passe, et ne voit que les sections cochées. Seul vous voyez cet onglet.</p><div class="f"><div><label>Nom *</label><input id="sn"></div><div><label>Email *</label><input id="se" type="email"></div><div class="full"><label>Mot de passe (6 caractères min.) *</label><input id="sp"></div><div class="full"><label>Sections autorisées</label>'+Object.keys(PL).map(function(k){return'<label style="display:inline-block;margin-right:14px;color:var(--tx)"><input type="checkbox" class="sperm" value="'+k+'"> '+PL[k]+'</label>'}).join('')+'</div></div><p class="err" id="err"></p><button class="btn" onclick="addStaff()">Ajouter à l’équipe</button></div><div class="scroll"><table><tr><th>Nom</th><th>Email</th><th>Accès</th><th>Statut</th><th>Actions</th></tr>'+(D.staff.map(function(x){return'<tr><td>'+esc(x.name)+'</td><td>'+esc(x.email)+'</td><td>'+x.perms.map(function(k){return PL[k]}).join(', ')+'</td><td><span class="st '+(x.active?'l':'')+'">'+(x.active?'Actif':'Suspendu')+'</span></td><td><button class="btn out sm" onclick="toggleStaff('+x.id+')">'+(x.active?'Suspendre':'Réactiver')+'</button> <button class="btn red sm" onclick="delStaff('+x.id+')">Retirer</button></td></tr>'}).join('')||'<tr><td colspan="5">Aucun membre dans l’équipe.</td></tr>')+'</table></div>'}
 return'<div class="dash"><div class="menu"><h4>🛡️ Espace Admin</h4>'+menu+'</div><div>'+c+'</div></div>';
}
function toggleU(id){var u=D.users.find(function(x){return x.id===id});if(!can(u.role==='vendor'?'vendors':'clients'))return;u.active=!u.active;save();render()}


/* ===== Publicités (bannière d'accueil) ===== */
function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function activeBanners(){var t=today();return D.banners.filter(function(b){return(!b.start||b.start<=t)&&(!b.end||b.end>=t)})}
function bstat(b){var t=today();return b.start&&b.start>t?'Programmée':b.end&&b.end<t?'Expirée':'En ligne'}
function slider(){var AB=activeBanners();
 return '<div class="slider" aria-label="Publicités MarketCI">'+AB.map(function(b,i){var im=b.video?'<video src="'+esc(b.video)+'" autoplay muted loop playsinline></video>':'<img src="'+b.img+'" alt="'+esc(b.title||'Publicité MarketCI')+'">';var caption='<div class="ad-caption"><span>Publicité</span>'+ (b.title?'<b>'+esc(b.title)+'</b>':''); if(b.link)caption+='<em>Découvrir →</em>'; caption+='</div>';return'<div class="slide'+(i===SL.i?' on':'')+'" role="group" aria-label="Publicité '+(i+1)+' sur '+AB.length+'">'+(b.link?'<a href="'+esc(b.link)+'" target="_blank" rel="noopener">'+im+caption+'</a>':im+caption)+'</div>'}).join('')+(AB.length>1?'<button class="ad-arrow ad-prev" type="button" aria-label="Publicité précédente" onclick="moveSlide(-1)">‹</button><button class="ad-arrow ad-next" type="button" aria-label="Publicité suivante" onclick="moveSlide(1)">›</button><div class="dots">'+AB.map(function(b,i){return'<span class="'+(i===SL.i?'on':'')+'" role="button" tabindex="0" aria-label="Afficher la publicité '+(i+1)+'" onclick="SL.i='+i+';showSlide()" onkeydown="if(event.key===\'Enter\'){SL.i='+i+';showSlide()}"></span>'}).join('')+'</div>':'')+'</div>';
}
function showSlide(){
 document.querySelectorAll('.slide').forEach(function(e,i){e.classList.toggle('on',i===SL.i)});
 document.querySelectorAll('.dots span').forEach(function(e,i){e.classList.toggle('on',i===SL.i)});
 document.querySelectorAll('.slide video').forEach(function(m){if(m.closest('.slide').classList.contains('on')){m.currentTime=0;var p=m.play();if(p&&p.catch)p.catch(function(){})}else m.pause()});
}
function moveSlide(d){
 var n=activeBanners().length;if(!n)return;
 SL.i=(SL.i+d+n)%n;showSlide();startSlider();
}
function startSlider(){clearTimeout(SL.t);SL.i=0;var AB=activeBanners(),n=AB.length;if(n>1)(function nx(){var b=AB[SL.i];SL.t=setTimeout(function(){SL.i=(SL.i+1)%n;showSlide();nx()},b&&b.video?12000:4000)})()}
function pickBanner(inp){
 var f=inp.files[0];if(!f)return;var r=new FileReader();
 r.onload=function(){var im=new Image();im.onload=function(){var s=Math.min(1,1200/im.width),c=document.createElement('canvas');c.width=im.width*s;c.height=im.height*s;c.getContext('2d').drawImage(im,0,0,c.width,c.height);UI.ban=c.toDataURL('image/jpeg',.8)};im.src=r.result};
 r.readAsDataURL(f);
}
function pickVideo(inp){
 var f=inp.files[0];if(!f)return;
 if(f.size>3*1024*1024){inp.value='';UI.vid='';return err('Vidéo trop lourde (3 Mo max). Mettez-la dans votre dossier et écrivez son nom dans le champ en dessous.')}
 var r=new FileReader();r.onload=function(){UI.vid=r.result};r.readAsDataURL(f);
}
function addBanner(){
 if(!can('ads'))return;var l=v('bl'),vid=UI.vid||v('bv');
 if(!UI.ban&&!vid)return err('Choisissez une image ou une vidéo (patientez une seconde après la sélection).');
 if(vid&&!UI.vid&&!/^(https?:\/\/\S+|[\w\-\/.]+\.(mp4|webm))$/i.test(vid))return err('Nom de vidéo invalide (ex : video-livraison.mp4).');
 if(l&&!/^https?:\/\//i.test(l))return err('Le lien doit commencer par http:// ou https://');
 if(v('bs')&&v('be')&&v('be')<v('bs'))return err('La date de fin doit être après la date de début.');
 D.banners.push({id:uid(),img:vid?'':UI.ban,video:vid,title:v('bt'),link:l,start:v('bs'),end:v('be')});
 UI.ban='';UI.vid='';save();toast('Publicité publiée !');render();
}
function delBanner(id){if(!can('ads'))return;if(confirm('Supprimer cette publicité ?')){D.banners=D.banners.filter(function(b){return b.id!==id});save();render()}}


/* ===== Équipe (réservé au propriétaire) ===== */
function addStaff(){
 var u=me();if(!u||!u.owner)return;
 var n=v('sn'),e=v('se').toLowerCase(),p=v('sp'),pm=Array.prototype.map.call(document.querySelectorAll('.sperm:checked'),function(x){return x.value});
 if(!n||!e||p.length<6)return err('Nom, email et mot de passe (6 caractères min.) sont obligatoires.');
 if(!pm.length)return err('Cochez au moins une section.');
 if(e===CFG.adminEmail.toLowerCase()||D.staff.some(function(x){return x.email===e})||D.users.some(function(x){return x.email===e}))return err('Cet email est déjà utilisé.');
 hash(p).then(function(h){D.staff.push({id:uid(),name:n,email:e,pass:h,perms:pm,active:true});save();toast('Membre ajouté !');render()});
}
function toggleStaff(id){var u=me();if(!u||!u.owner)return;var s=D.staff.find(function(x){return x.id===id});s.active=!s.active;save();render()}
function delStaff(id){var u=me();if(!u||!u.owner)return;if(confirm('Retirer ce membre de l’équipe ?')){D.staff=D.staff.filter(function(x){return x.id!==id});save();render()}}

/* ===== Routeur ===== */
function render(){
 var r=location.hash.slice(1)||'home',h;
 header();
 if(r==='home')h=pHome();
 else if(r==='login')h=pLogin();
 else if(r==='signup')h=pSignup();
 else if(r==='seller-signup')h=pSellerSignup();
 else if(r==='cart')h=pCart();
 else if(r==='my-orders')h=pMyOrders();
 else if(r==='vendor')h=pVendor();
 else if(r==='admin')h=pAdmin();
 else if(r==='support')h=pSupport();
 else if(r.indexOf('product-')===0)h=pProduct(+r.slice(8));
 else h=pHome();
 $('app').innerHTML=h;scrollTo(0,0);clearInterval(SL.t);if(r==='home')startSlider();
}
window.addEventListener('hashchange',render);

/* ===== Application installable (PWA) ===== */
var MCIInstallPrompt=null;
window.addEventListener('beforeinstallprompt',function(event){
 event.preventDefault();
 MCIInstallPrompt=event;
 if(typeof header==='function')header();
});
window.addEventListener('appinstalled',function(){
 MCIInstallPrompt=null;
 toast('MarketCI a été installé.');
 if(typeof header==='function')header();
});
function installMCIApp(){
 if(!MCIInstallPrompt){
  var isAppleMobile=/iPhone|iPad|iPod/.test(navigator.userAgent);
  toast(isAppleMobile?'Sur iPhone/iPad : Partager, puis « Sur l’écran d’accueil ».':'Dans le menu du navigateur, choisissez « Installer MarketCI » ou « Ajouter à l’écran d’accueil ».');
  return;
 }
 MCIInstallPrompt.prompt();
 MCIInstallPrompt.userChoice.then(function(choice){
  if(choice.outcome==='accepted')toast('Installation en cours...');
  MCIInstallPrompt=null;
  header();
 });
}
if('serviceWorker' in navigator){
 window.addEventListener('load',function(){
  navigator.serviceWorker.register('./sw.js').catch(function(error){
   console.error('Échec de l’enregistrement du service worker MarketCI :',error);
  });
 });
}

render();