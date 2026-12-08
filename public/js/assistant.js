/* HYDROFLASH — assistant de prise de demande (bulle en bas à droite).
   Parle avec /api/assistant.php, qui seul détient la clé de l'IA et la grille de prix publiée.
   Les réponses sont insérées en texte (jamais en HTML) : seul le **gras** est mis en forme.
   La conversation reste dans l'onglet (sessionStorage) et disparaît à sa fermeture. */
(function () {
  'use strict';
  var d = document;
  if (!window.fetch || !d.body) return;
  var NUM = d.body.dataset.num || '07 62 88 28 39', TEL = d.body.dataset.tel || 'tel:+33762882839';
  var CLE = 'hfAssistant', MAX = 24;
  var hist = [];
  try { hist = JSON.parse(sessionStorage.getItem(CLE) || '[]') || []; } catch (e) { hist = []; }
  var garder = function () { try { sessionStorage.setItem(CLE, JSON.stringify(hist.slice(-MAX))); } catch (e) {} };

  var el = function (tag, cls, txt) { var n = d.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };

  /* Bouton d'ouverture */
  var bulle = el('button', 'hfa-bulle');
  bulle.type = 'button';
  bulle.setAttribute('aria-expanded', 'false');
  bulle.setAttribute('aria-controls', 'hfa-panneau');
  bulle.appendChild(el('span', 'hfa-bulle-ic', '💬'));
  bulle.appendChild(el('span', 'hfa-bulle-txt', 'Une question ? Un prix ?'));

  /* Panneau */
  var pan = el('section', 'hfa-pan');
  pan.id = 'hfa-panneau';
  pan.setAttribute('role', 'dialog');
  pan.setAttribute('aria-label', 'Assistant HYDROFLASH');
  pan.hidden = true;
  var tete = el('div', 'hfa-tete');
  var titre = el('div', 'hfa-titre');
  titre.appendChild(el('b', null, 'Assistant HYDROFLASH'));
  titre.appendChild(el('span', null, 'Prix, zone, demande de rappel'));
  var fermer = el('button', 'hfa-fermer', '✕');
  fermer.type = 'button';
  fermer.setAttribute('aria-label', 'Fermer l’assistant');
  tete.appendChild(titre); tete.appendChild(fermer);
  var fil = el('div', 'hfa-fil');
  fil.setAttribute('aria-live', 'polite');
  var urg = el('a', 'hfa-urg');
  urg.href = TEL;
  urg.textContent = 'Urgence ? Appelez le ' + NUM + ' — 24 h/24';
  var form = el('form', 'hfa-form');
  var champ = el('textarea', 'hfa-champ');
  champ.rows = 1; champ.maxLength = 1500;
  champ.placeholder = 'Décrivez votre problème…';
  champ.setAttribute('aria-label', 'Votre message');
  var envoyer = el('button', 'hfa-envoi', 'Envoyer');
  envoyer.type = 'submit';
  form.appendChild(champ); form.appendChild(envoyer);
  var mention = el('p', 'hfa-mention', 'Assistant automatique : les prix annoncés sont ceux de notre grille, confirmés au téléphone. Vos coordonnées ne sont transmises à notre équipe qu’avec votre accord. ');
  var lien = el('a', null, 'Confidentialité');
  lien.href = '/confidentialite/';
  mention.appendChild(lien);
  pan.appendChild(tete); pan.appendChild(fil); pan.appendChild(urg); pan.appendChild(form); pan.appendChild(mention);
  /* Feuille de style chargée par le script (audit A41, PERF-S-08) : elle ne bloque plus l'affichage de la page.
     La bulle n'apparaît qu'une fois sa feuille arrivée (pas de bouton sans mise en forme). */
  var feuille = d.createElement('link');
  feuille.rel = 'stylesheet'; feuille.href = '/css/assistant.css';
  feuille.onload = function () { d.body.appendChild(pan); d.body.appendChild(bulle); };
  d.head.appendChild(feuille);

  /* Affichage d'un message : texte brut, **gras** seulement */
  var afficher = function (role, texte) {
    var m = el('div', 'hfa-msg hfa-' + (role === 'user' ? 'moi' : 'ia'));
    String(texte).split(/(\*\*[^*]+\*\*)/).forEach(function (bout) {
      if (/^\*\*[^*]+\*\*$/.test(bout)) m.appendChild(el('b', null, bout.slice(2, -2)));
      else if (bout) m.appendChild(d.createTextNode(bout));
    });
    fil.appendChild(m);
    fil.scrollTop = fil.scrollHeight;
    return m;
  };
  var accueil = 'Bonjour ! Je peux vous donner le prix d’une intervention et transmettre votre demande à notre équipe, qui vous rappelle. Quel est votre problème ?';
  var redessiner = function () {
    fil.textContent = '';
    afficher('assistant', accueil);
    hist.forEach(function (m) { afficher(m.role, m.content); });
  };

  var ouvrir = function (oui) {
    pan.hidden = !oui;
    bulle.setAttribute('aria-expanded', String(oui));
    d.documentElement.classList.toggle('hfa-ouvert', oui);
    if (oui) { if (!fil.childNodes.length) redessiner(); champ.focus(); } else bulle.focus();
  };
  bulle.addEventListener('click', function () { ouvrir(pan.hidden); });
  fermer.addEventListener('click', function () { ouvrir(false); });
  pan.addEventListener('keydown', function (e) { if (e.key === 'Escape') ouvrir(false); });
  champ.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : envoyer.click(); }
  });

  var occupe = false;
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var txt = champ.value.trim();
    if (!txt || occupe) return;
    occupe = true; envoyer.disabled = true; champ.value = '';
    hist.push({ role: 'user', content: txt }); garder();
    afficher('user', txt);
    var attente = afficher('assistant', '…');
    attente.classList.add('hfa-attente');
    fetch('/api/assistant.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: hist.slice(-MAX), page: location.pathname })
    }).then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (j) {
        attente.remove();
        var rep = j && j.ok ? j.reponse : ((j && j.erreur) || 'L’assistant est indisponible. Appelez-nous au ' + NUM + ' : nous répondons 24 h/24.');
        if (j && j.ok) { hist.push({ role: 'assistant', content: rep }); garder(); }
        afficher('assistant', rep);
      })
      .catch(function () {
        attente.remove();
        afficher('assistant', 'Connexion impossible. Appelez-nous au ' + NUM + ' : nous répondons 24 h/24.');
      })
      .then(function () { occupe = false; envoyer.disabled = false; champ.focus(); });
  });
})();
