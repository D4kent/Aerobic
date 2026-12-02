// Aerobic Collective : navigation du site + formulaire « dossier client ».
{
  const CFG = window.AEROBIC_CONFIG || {};
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TYPES = ['Mariage', 'Anniversaire', 'Soirée privée', 'Événement pro', 'Autre'];
  const PRESTAS = ['Location matériel', 'Sonorisation cérémonie', 'Sonorisation cocktail', 'Sonorisation dîner', 'Dancefloor'];
  const checks = (name, list) => list.map(t => `<label><input type="checkbox" name="${name}" value="${esc(t)}">${esc(t)}</label>`).join('');
  const GENRES = ['Folk', 'Rock', 'Disco', 'Electro', "80's", "90's", "2000's", 'Musique du monde', 'Soul / Jazz / Blues', 'Inclassables'];
  const fmtDate = d => { if (!d) return ''; const t = new Date(d + 'T12:00'); return isNaN(t) ? d : t.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); };
  const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 2600); };
  const get = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
  let ouvrirEspace = null; // défini plus bas, appelé par le routeur (lien #espace=… reçu par mail)
  const setp = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach(k => a = a[k] ??= {}); a[ks.at(-1)] = v; };

  /* Formulaire (uniquement sur la page mariage) */
  const form = $('#form');
  if (form) {
  $('#typeR').innerHTML = TYPES.map((t, i) => `<label><input type="radio" name="type" value="${esc(t)}" ${i ? '' : 'checked'}>${esc(t)}</label>`).join('');
  $('#formR').innerHTML = checks('formule', PRESTAS);
  const drawGenres = list => { $('#genres').innerHTML = list.map(g => `<label>${esc(g.g)}<input data-name="${esc(g.g)}" value="${esc(g.txt)}"></label>`).join(''); };
  drawGenres(GENRES.map(g => ({ g, txt: '' })));
  const syncType = () => { const wed = form.type.value === 'Mariage'; $$('.wed').forEach(e => e.hidden = !wed); $('#lNoms').textContent = wed ? 'Vos noms' : 'Nom du contact'; };
  form.addEventListener('change', e => { if (e.target.name === 'type') syncType(); });
  syncType();

  /* Fichiers et photos : envoyés tout de suite au Drive (via le script Google), la fiche ne garde que leur référence */
  let fichiers = [];          // [{ id, nom }] déjà envoyés
  const envoiEnCours = new Set();
  const listeFichiers = () => {
    $('#fichiersListe').innerHTML = fichiers.map((x, i) => `<li><span>✓ ${esc(x.nom)}</span><button type="button" data-i="${i}" aria-label="Retirer ${esc(x.nom)}">✕</button></li>`).join('') +
      [...envoiEnCours].map(n => `<li class="wait"><span>Envoi de ${esc(n)}…</span></li>`).join('');
  };
  $('#fichiersListe').addEventListener('click', e => {
    const b = e.target.closest('button[data-i]'); if (!b) return;
    fichiers.splice(+b.dataset.i, 1); listeFichiers(); form.dispatchEvent(new Event('input'));
  });
  // Les photos de téléphone sont réduites (2400 px max) avant l'envoi : plus rapide, et largement assez net.
  const reduire = f => new Promise(ok => {
    if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size < 1.5e6) return ok(f);
    const img = new Image(), url = URL.createObjectURL(f);
    img.onload = () => {
      const k = Math.min(1, 2400 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob(b => ok(b ? new File([b], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f), 'image/jpeg', 0.86);
    };
    img.onerror = () => { URL.revokeObjectURL(url); ok(f); };
    img.src = url;
  });
  const enBase64 = f => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = ko; r.readAsDataURL(f); });
  $('#fichiersIn').addEventListener('change', async e => {
    const choisis = [...e.target.files]; e.target.value = '';
    if (!CFG.SCRIPT_URL) { toast("L'envoi de fichiers n'est pas disponible pour le moment."); return; }
    for (const brut of choisis) {
      if (fichiers.length + envoiEnCours.size >= 10) { toast('10 fichiers maximum.'); break; }
      envoiEnCours.add(brut.name); listeFichiers();
      try {
        const f = await reduire(brut);
        if (f.size > 10 * 1024 * 1024) { toast(`« ${brut.name} » dépasse 10 Mo.`); continue; }
        const r = await (await fetch(CFG.SCRIPT_URL, { method: 'POST', body: JSON.stringify({ kind: 'fichier', nom: f.name, type: f.type || 'application/octet-stream', data: await enBase64(f) }) })).json();
        if (r.ok) { fichiers.push({ id: r.id, nom: r.nom }); form.dispatchEvent(new Event('input')); }
        else toast(r.erreur === 'type' ? `« ${brut.name} » : ce type de fichier n'est pas accepté.` : r.erreur === 'taille' ? `« ${brut.name} » dépasse 10 Mo.` : `« ${brut.name} » n'a pas pu être envoyé, réessayez.`);
      } catch { toast(`« ${brut.name} » n'a pas pu être envoyé (connexion ?).`); }
      finally { envoiEnCours.delete(brut.name); listeFichiers(); }
    }
  });

  function readForm() {
    const f = { type: form.type.value, formule: $$('#formR input:checked').map(i => i.value).join(', '), contact: {}, temoin: {}, musique: {} };
    for (const el of form.querySelectorAll('[name]')) { if (['type', 'formule'].includes(el.name)) continue; setp(f, el.name, el.value.trim()); }
    f.musique.genres = $$('#genres input').map(i => ({ g: i.dataset.name, txt: i.value.trim() }));
    f.fichiers = fichiers.slice();
    if (!f.titre) f.titre = f.contact.noms;
    return f;
  }
  function fillForm(f) {
    form.reset();
    fichiers = Array.isArray(f.fichiers) ? f.fichiers.filter(x => x && x.id).slice(0, 10) : []; listeFichiers();
    for (const el of form.querySelectorAll('[name]')) {
      if (el.type === 'file') continue;
      if (el.type === 'radio') { el.checked = el.value === get(f, el.name); continue; }
      if (el.type === 'checkbox') { el.checked = String(get(f, el.name) || '').split(', ').includes(el.value); continue; }
      const v = get(f, el.name); el.value = v == null ? '' : v;
    }
    if (!form.type.value) form.type.value = 'Mariage';
    drawGenres(f.musique?.genres?.length ? f.musique.genres : GENRES.map(g => ({ g, txt: '' })));
    syncType();
  }

  /* Brouillon gardé sur l'appareil du client */
  const DKEY = 'aerobic-brouillon';
  let draftT;
  form.addEventListener('input', () => { clearTimeout(draftT); draftT = setTimeout(() => { try { localStorage.setItem(DKEY, JSON.stringify(readForm())); } catch { } }, 600); });
  try { const d = JSON.parse(localStorage.getItem(DKEY) || 'null'); if (d) fillForm(d); } catch { }
  $('#fReset').onclick = () => { fillForm({ type: 'Mariage' }); try { localStorage.removeItem(DKEY); } catch { } };

  function ficheText(f) {
    const L = [], add = (k, v) => { if (v) L.push(k + ' : ' + v); };
    L.push('FICHE CLIENT AEROBIC COLLECTIVE', '==============================');
    add('Événement', f.type); add('Nom de la fiche', f.titre); add('Contact', f.contact.noms); add('Téléphone', f.contact.tel); add('E-mail', f.contact.mail); add('Adresse', f.contact.adresse);
    add('Contact orga', [f.temoin.nom, f.temoin.tel, f.temoin.mail].filter(Boolean).join(' / '));
    add('Date', fmtDate(f.date)); add('Horaires', f.horaires); add('Lieu', [f.lieu, f.lieuAdresse].filter(Boolean).join(', ')); add('Personnes', f.nbPersonnes); add("Tranche d'âge", f.ages); add('Prestations', f.formule); add('Paiement', f.paiement); add('Logistique', f.logistique);
    L.push('', '--- MUSIQUE ---'); add('Entrée du couple', f.musique.entree); add('Ouverture du bal', f.musique.bal); add('Entrée du gâteau', f.musique.gateau);
    if (f.musique.incontournables) L.push('Incontournables :', f.musique.incontournables);
    if (f.musique.interdits) L.push('Interdits :', f.musique.interdits);
    (f.musique.genres || []).forEach(g => add(g.g, g.txt));
    if (f.feuilleRoute) L.push('', '--- FEUILLE DE ROUTE ---', f.feuilleRoute);
    if (f.remarques) L.push('', '--- REMARQUES ---', f.remarques);
    if ((f.fichiers || []).length) L.push('', '--- FICHIERS JOINTS ---', ...f.fichiers.map(x => x.nom));
    return L.join('\n');
  }

  /* Plan B : le client copie sa fiche et l'envoie par mail */
  function showRecap(f, why) {
    $('#rWhy').textContent = why || '';
    $('#rText').value = ficheText(f);
    $('#rMail').href = 'mailto:' + (CFG.MAIL || '') + '?subject=' + encodeURIComponent('Dossier client – ' + (f.titre || f.contact.noms)) + '&body=' + encodeURIComponent('Bonjour Aerobic Collective,\n\nVoici notre dossier client :\n\n(collez votre fiche ici)\n');
    form.hidden = true; $('#merci').hidden = true; $('#recap').hidden = false; $('#recap').scrollIntoView({ behavior: 'smooth' });
  }

  /* Espace client : retrouver sa fiche grâce à un lien reçu par mail */
  let jeton = '';
  const appel = async corps => { // requête dont on peut lire la réponse (le script Google autorise la lecture)
    const r = await fetch(CFG.SCRIPT_URL, { method: 'POST', body: JSON.stringify(corps) });
    return r.json();
  };
  $('#lienForm').addEventListener('submit', async e => {
    e.preventDefault();
    const mail = e.target.mail.value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) { $('#lienMsg').textContent = 'Vérifiez votre adresse e-mail.'; return; }
    const b = e.target.querySelector('button'); b.disabled = true;
    try { await appel({ kind: 'lien', mail }); } catch { }
    b.disabled = false;
    $('#lienMsg').textContent = "C'est envoyé ! Si cette adresse correspond à une fiche, vous allez recevoir un lien valable 30 minutes (pensez aux spams).";
  });
  ouvrirEspace = async j => {
    history.replaceState(null, '', location.pathname + '#dossier');   // le lien ne reste pas dans la barre d'adresse
    $('#lienMsg').textContent = 'Ouverture de votre fiche…';
    try {
      const r = await appel({ kind: 'ouvrir', jeton: j });
      if (!r.ok) throw new Error('expire');
      jeton = j; fillForm(r.fiche || {});
      $('#espaceBox').hidden = true; $('#espaceOn').hidden = false; $('#lienMsg').textContent = '';
      $('#fTitle').textContent = 'Modifier votre fiche';
    } catch {
      $('#lienMsg').textContent = "Ce lien a expiré ou n'est plus valable. Entrez votre e-mail pour en recevoir un nouveau.";
    }
  };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const f = readForm();
    if (!f.contact.noms || !(f.contact.tel || f.contact.mail)) { $('#fMsg').textContent = 'Il nous faut au moins vos noms et un téléphone ou un e-mail.'; form['contact.noms'].focus(); return; }
    if (!CFG.SCRIPT_URL) { showRecap(f); return; }
    if (envoiEnCours.size) { $('#fMsg').textContent = 'Patientez, vos fichiers finissent de s\'envoyer…'; return; }
    if (jeton) {                                                     // modification d'une fiche déjà envoyée
      const btn = $('#fSubmit'); btn.disabled = true; btn.textContent = 'Envoi…';
      try {
        const r = await appel({ ...f, jeton, texte: ficheText(f), envoyeLe: new Date().toISOString() });
        if (!r.ok) { $('#fMsg').textContent = r.expire ? "Votre session a expiré : demandez un nouveau lien en haut de la page (vos changements sont gardés sur cet appareil)." : "L'envoi n'a pas marché, réessayez dans un instant."; if (r.expire) { jeton = ''; $('#espaceBox').hidden = false; $('#espaceOn').hidden = true; scrollTo(0, 0); } return; }
        try { localStorage.removeItem(DKEY); } catch { }
        form.hidden = true; $('#recap').hidden = true; $('#merci').hidden = false; $('#merci').scrollIntoView({ behavior: 'smooth' });
      } catch {
        $('#fMsg').textContent = "L'envoi n'a pas marché (connexion ?). Réessayez dans un instant.";
      } finally { btn.disabled = false; btn.textContent = 'Envoyer ma fiche'; }
      return;
    }
    const btn = $('#fSubmit'); btn.disabled = true; btn.textContent = 'Envoi…';
    try {
      // text/plain évite la requête « preflight » que Google refuse ; la réponse n'est pas lisible (no-cors).
      await fetch(CFG.SCRIPT_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...f, texte: ficheText(f), envoyeLe: new Date().toISOString() }) });
      try { localStorage.removeItem(DKEY); } catch { }
      form.hidden = true; $('#recap').hidden = true; $('#merci').hidden = false; $('#merci').scrollIntoView({ behavior: 'smooth' });
    } catch {
      showRecap(f, "L'envoi automatique n'a pas marché (connexion ?). Pas de panique :");
    } finally { btn.disabled = false; btn.textContent = 'Envoyer ma fiche'; }
  });
  $('#rBack').onclick = () => { form.hidden = false; $('#recap').hidden = true; };
  $('#mBack').onclick = () => { form.hidden = false; $('#merci').hidden = true; };
  $('#rCopy').onclick = async () => { try { await navigator.clipboard.writeText($('#rText').value); toast('Fiche copiée. Collez-la dans votre e-mail.'); } catch { $('#rText').select(); toast('Sélectionnée : faites Ctrl+C (ou Copier).'); } };

  } // fin du formulaire

  /* Pas de date dans le passé */
  { const auj = new Date(); const iso = new Date(auj.getTime() - auj.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); $$('input[type=date]').forEach(i => i.min = iso); }

  /* Demande de devis (page mariage) */
  const dForm = $('#devisForm');
  if (dForm) {
    $('#prestas').innerHTML = checks('presta', PRESTAS);
    const readDevis = () => {
      const d = { kind: 'devis', prestations: $$('#prestas input:checked').map(i => i.value) };
      for (const el of dForm.querySelectorAll('input:not([type=checkbox]),textarea')) d[el.name] = el.value.trim();
      return d;
    };
    const devisText = d => ['DEMANDE DE DEVIS – AEROBIC COLLECTIVE', '',
      'Besoins : ' + (d.prestations.join(', ') || 'à définir'),
      'Lieu et adresse : ' + (d.lieu || '-'), 'Horaires dancefloor : ' + (d.horairesDancefloor || '-'), 'Date : ' + (fmtDate(d.date) || '-'), '',
      'Noms : ' + d.noms, 'Téléphone : ' + (d.tel || '-'), 'E-mail : ' + (d.mail || '-'), 'Adresse : ' + (d.adresse || '-'), d.message ? '\nMessage : ' + d.message : ''].join('\n').trim();
    dForm.addEventListener('submit', async e => {
      e.preventDefault();
      const d = readDevis();
      if (!d.noms || !(d.tel || d.mail)) { $('#dMsg').textContent = 'Il nous faut au moins vos noms et un téléphone ou un e-mail.'; dForm.noms.focus(); return; }
      if (!d.adresse) { $('#dMsg').textContent = 'Il nous faut votre adresse postale pour établir le devis.'; dForm.adresse.focus(); return; }
      d.texte = devisText(d); d.envoyeLe = new Date().toISOString();
      const fallback = () => {
        $('#dText').value = d.texte;
        $('#dMail').href = 'mailto:' + (CFG.MAIL || '') + '?subject=' + encodeURIComponent('Demande de devis – ' + d.noms) + '&body=' + encodeURIComponent(d.texte);
        dForm.hidden = true; $('#dRecap').hidden = false;
      };
      if (!CFG.SCRIPT_URL) { fallback(); return; }
      const btn = $('#dSubmit'); btn.disabled = true; btn.textContent = 'Envoi…';
      try {
        await fetch(CFG.SCRIPT_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(d) });
        dForm.hidden = true; $('#dMerci').hidden = false;
      } catch { fallback(); }
      finally { btn.disabled = false; btn.textContent = 'Envoyer ma demande'; }
    });
    $('#dBack').onclick = () => { dForm.hidden = false; $('#dRecap').hidden = true; };
    $('#dCopy').onclick = async () => { try { await navigator.clipboard.writeText($('#dText').value); toast('Demande copiée'); } catch { $('#dText').select(); } };
  }

  /* Étoiles filantes : une de temps en temps (toutes les 5 à 15 s), à un endroit et dans une direction au hasard */
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const ciel = document.createElement('div'); ciel.className = 'ciel'; ciel.setAttribute('aria-hidden', 'true');
    document.body.appendChild(ciel);
    const filante = () => {
      if (!document.hidden) {
        const e = document.createElement('i'); ciel.appendChild(e);
        const versDroite = Math.random() < 0.5;
        const angle = (versDroite ? 1 : -1) * (18 + Math.random() * 22);          // 18° à 40° vers le bas
        const x = innerWidth * (versDroite ? Math.random() * 0.6 : 0.4 + Math.random() * 0.6);
        const y = innerHeight * Math.random() * 0.45;
        const dist = 260 + Math.random() * 380, duree = 700 + Math.random() * 700;
        const rad = angle * Math.PI / 180, dx = Math.cos(rad) * dist * (versDroite ? 1 : -1), dy = Math.abs(Math.sin(rad)) * dist;
        const rot = Math.atan2(dy, dx) * 180 / Math.PI;
        e.style.left = x + 'px'; e.style.top = y + 'px';
        e.animate([
          { transform: `rotate(${rot}deg) translateX(0) scaleX(.2)`, opacity: 0 },
          { opacity: 1, offset: .15 },
          { transform: `rotate(${rot}deg) translateX(${dist}px) scaleX(1)`, opacity: 0 },
        ], { duration: duree, easing: 'cubic-bezier(.3,.1,.6,1)' }).onfinish = () => e.remove();
      }
      setTimeout(filante, 5000 + Math.random() * 10000);
    };
    setTimeout(filante, 2500 + Math.random() * 4000);
  }

  /* Têtes dessinées : hochent la tête au rythme du scroll */
  const duo = $('.duo-wrap');
  if (duo && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let tic = false;
    const bouge = () => {
      tic = false;
      const r = duo.getBoundingClientRect(), vh = innerHeight;
      if (r.bottom < 0 || r.top > vh) return;
      const p = (vh - r.top) / (vh + r.height);            // 0 → 1 pendant la traversée de l'écran
      const rot = Math.sin(p * Math.PI * 6) * 5;            // hochements gauche-droite
      const y = (0.5 - p) * 60 + Math.abs(Math.sin(p * Math.PI * 6)) * -10; // parallaxe + petit rebond
      const sc = 0.94 + Math.sin(p * Math.PI) * 0.08;       // grossit au centre de l'écran
      duo.style.transform = `translateY(${y.toFixed(1)}px) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
    };
    addEventListener('scroll', () => { if (!tic) { tic = true; requestAnimationFrame(bouge); } }, { passive: true });
    addEventListener('resize', bouge); bouge();
  }

  /* Portfolio : vidéos jouées seulement quand elles sont visibles + agrandissement au clic */
  const pf = $('#pf');
  if (pf) {
    const piste = pf.querySelector('.piste');
    const cells = $$('#pf button');                 // les 7 vraies cases (pour l'agrandissement)
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // On duplique la série une fois pour que la bande tourne en boucle sans à-coup
    [...piste.children].forEach((fig, i) => {
      fig.classList.toggle('bas', i % 2 === 1);
      const c = fig.cloneNode(true); c.setAttribute('aria-hidden', 'true');
      c.querySelector('button').tabIndex = -1; piste.append(c);
    });
    const toutes = $$('#pf button');
    const io = new IntersectionObserver(entries => entries.forEach(en => {
      const v = en.target.querySelector('video'); if (!v) return;
      if (en.isIntersecting && !reduce) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => { }); } else v.pause();
    }), { threshold: .35 });
    toutes.forEach(c => io.observe(c));

    // Défilement automatique lent ; pause au survol, quand on glisse, hors de l'écran ou si l'agrandissement est ouvert
    const VITESSE = 30;                              // pixels par seconde
    let pos = 0, avant = 0, survol = false, tient = false, visible = false, repos = 0;
    const moitie = () => piste.children[cells.length].offsetLeft - piste.children[0].offsetLeft;
    const boucler = () => { const m = moitie(); if (pf.scrollLeft >= m) pf.scrollLeft -= m; else if (pf.scrollLeft <= 0) pf.scrollLeft += m; };
    const enPause = () => reduce || survol || tient || !visible || Date.now() < repos || $('#lb')?.open;
    const tic = t => {
      const dt = Math.min((t - avant) / 1000, .05); avant = t;
      if (enPause()) pos = pf.scrollLeft;
      else { pos += VITESSE * dt; pf.scrollLeft = pos; if (Math.abs(pf.scrollLeft - pos) > 2) pos = pf.scrollLeft; }
      boucler(); requestAnimationFrame(tic);
    };
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(pf);
    requestAnimationFrame(t => { avant = t; requestAnimationFrame(tic); });
    pf.addEventListener('mouseenter', () => { survol = true; });
    pf.addEventListener('mouseleave', () => { survol = false; });
    // Doigt : le défilement natif fait le travail, on reprend 2,5 s après
    pf.addEventListener('touchstart', () => { tient = true; }, { passive: true });
    pf.addEventListener('touchend', () => { tient = false; repos = Date.now() + 2500; }, { passive: true });
    pf.addEventListener('scroll', boucler, { passive: true });
    // Souris : on attrape la bande et on la fait glisser
    let gx0 = null, s0 = 0, bouge = false;
    pf.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      gx0 = e.clientX; s0 = pf.scrollLeft; bouge = false; tient = true;
    });
    addEventListener('pointermove', e => {
      if (gx0 == null) return;
      const dx = e.clientX - gx0; if (Math.abs(dx) > 5) { bouge = true; pf.classList.add('glisse'); }
      pf.scrollLeft = s0 - dx; boucler(); if (pf.scrollLeft !== s0 - dx) { s0 = pf.scrollLeft + dx; }
    });
    addEventListener('pointerup', () => { if (gx0 == null) return; gx0 = null; tient = false; pf.classList.remove('glisse'); repos = Date.now() + 1500; });
    // Un glisser ne doit pas ouvrir l'agrandissement
    pf.addEventListener('click', e => { if (bouge) { e.stopPropagation(); e.preventDefault(); bouge = false; } }, true);

    const lb = $('#lb'); let cur = 0;
    const show = i => {
      cur = (i + cells.length) % cells.length;
      const c = cells[cur], f = c.dataset.f, cap = (c.getAttribute('aria-label') || '').replace(/^Agrandir : /, '');
      $('#lbMedia').innerHTML = c.dataset.k === 'vid'
        ? `<video src="img/pf/${f}.mp4" poster="img/pf/${f}.webp" autoplay muted loop playsinline controls></video>`
        : `<img src="img/pf/${f}.webp" alt="${esc(cap)}">`;
      $('#lbCap').textContent = cap;
    };
    toutes.forEach(c => c.addEventListener('click', () => { show(+c.dataset.i); lb.showModal(); }));
    $('#lbPrev').onclick = () => show(cur - 1);
    $('#lbNext').onclick = () => show(cur + 1);
    $('#lbClose').onclick = () => lb.close();
    lb.addEventListener('click', e => { if (e.target === lb) lb.close(); });
    lb.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') show(cur - 1); if (e.key === 'ArrowRight') show(cur + 1); });
    lb.addEventListener('close', () => { $('#lbMedia').innerHTML = ''; });
    let x0 = null;
    lb.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) show(cur + (dx < 0 ? 1 : -1)); x0 = null; });
  }

  /* Nos sets : lecteur MP3 maison + Mixcloud / SoundCloud */
  const setsList = $('#setsList');
  if (setsList) {
    const PAGE = setsList.dataset.page || 'dj';
    const SETS = (window.AEROBIC_SETS || []).filter(x => x && x.titre && (x.page || 'dj') === PAGE);
    const fmtT = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = String(s % 60).padStart(2, '0'); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + ss; };
    const meta = x => [x.lieu, x.date ? fmtDate(x.date).replace(/^\w+ /, '') : '', x.duree].filter(Boolean).map(esc).join(' · ');
    if (!SETS.length) {
      setsList.innerHTML = '<div class="vide"><span class="neon">Bientôt</span><p style="margin:0;color:var(--mute)">Nos premiers enregistrements arrivent très vite. En attendant, venez nous écouter en vrai.</p></div>';
    } else {
      const embedSrc = x => {
        const u = String(x.url || '');
        if (x.type === 'mixcloud' && /^https:\/\/(www\.)?mixcloud\.com\//.test(u)) return 'https://player-widget.mixcloud.com/widget/iframe/?hide_cover=1&light=0&feed=' + encodeURIComponent(u.replace(/^https:\/\/(www\.)?mixcloud\.com/, ''));
        if (x.type === 'soundcloud' && /^https:\/\/(www\.)?soundcloud\.com\//.test(u)) return 'https://w.soundcloud.com/player/?url=' + encodeURIComponent(u) + '&color=%23ff4fa8&visual=false&show_comments=false';
        return '';
      };
      // Tracklist dépliable : chaque morceau est cliquable et lance le set à ce moment-là
      const tracklist = x => !(x.pistes || []).length ? '' : `<details class="tl"><summary>Tracklist · ${x.pistes.filter(p => !p.partie).length} morceaux</summary><ol>${
        x.pistes.map((p, k) => p.partie
          ? `<li class="partie"><button type="button" data-t="${+p.t || 0}">${esc(p.partie)}</button></li>`      // séparation : qui est aux platines
          : `<li><button type="button" data-t="${+p.t || 0}" data-k="${k}"><span>${fmtT(+p.t || 0)}</span>${esc(p.titre)}</button></li>`).join('')}</ol></details>`;
      setsList.innerHTML = SETS.map((x, i) => {
        if (x.type === 'mp3') return `<article class="set rv" data-i="${i}"><button class="play" type="button" aria-label="Lire ${esc(x.titre)}" data-titre="${esc(x.titre)}"></button>
          <div><h3>${esc(x.titre)}<span class="eqi" aria-hidden="true"><b></b><b></b><b></b></span></h3><div class="meta">${meta(x)}</div></div>
          <span class="t">0:00</span><div class="bar" role="slider" aria-label="Position dans le set" tabindex="0"><i></i></div>${tracklist(x)}</article>`;
        const src = embedSrc(x);
        return src ? `<article class="set embed rv"><div><h3>${esc(x.titre)}</h3><div class="meta">${meta(x)}</div></div><iframe src="${esc(src)}" loading="lazy" allow="autoplay" title="${esc(x.titre)}"></iframe></article>` : '';
      }).join('');
      /* Un set = une ou plusieurs parties enchaînées ; le temps affiché couvre tout le set */
      const parts = x => x.parties && x.parties.length ? x.parties : [{ src: x.src, d: 0 }];
      const audio = new Audio(); audio.preload = 'none'; let cur = -1, part = 0;
      const offset = () => parts(SETS[cur]).slice(0, part).reduce((a, p) => a + (p.d || 0), 0);
      const total = () => { const ps = parts(SETS[cur]); return ps.length > 1 ? ps.reduce((a, p) => a + (p.d || 0), 0) : audio.duration; };
      const charger = (p, t) => { part = p; audio.src = parts(SETS[cur])[p].src; if (t) audio.addEventListener('loadedmetadata', () => { audio.currentTime = t; }, { once: true }); };
      const card = i => setsList.querySelector(`.set[data-i="${i}"]`);
      /* Fondu d'entrée de 5 s à chaque lancement (Web Audio, qui marche aussi sur iPhone ; sinon volume classique) */
      let ctx, gain;
      // fondu(d) : le son monte de 0 au volume normal en d secondes (8 s au bouton play, très court ailleurs)
      const fondu = (d = 8) => {
        try {
          if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; ctx = new AC(); gain = ctx.createGain(); ctx.createMediaElementSource(audio).connect(gain).connect(ctx.destination); }
          if (ctx.state === 'suspended') ctx.resume();
          const t = ctx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(1, t + d);
        } catch (e) {
          const t0 = performance.now(); audio.volume = 0;
          const pas = now => { const k = Math.min(1, (now - t0) / (d * 1000)); audio.volume = k * k; if (k < 1 && !audio.paused) requestAnimationFrame(pas); else audio.volume = 1; };
          requestAnimationFrame(pas);
        }
      };
      // couper : fondu de sortie très rapide (0,12 s), puis l'action (pause, changement de set…)
      const couper = action => {
        if (audio.paused || !ctx) { action(); return; }
        try {
          const t = ctx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        } catch { }
        setTimeout(action, 130);
      };
      // sauter : petit fondu de sortie (0,15 s), saut dans le set, puis petit fondu d'entrée (0,7 s), pour ne pas couper net
      const sauter = action => {
        if (audio.paused || !ctx) { action(); return; }
        try {
          const t = ctx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
        } catch { }
        setTimeout(() => { action(); fondu(0.7); }, 160);
      };
      const majUI = () => {
        $$('#setsList .set[data-i]').forEach(c => {
          const on = +c.dataset.i === cur && (!audio.paused || c.classList.contains('attente'));
          c.classList.toggle('on', on);
          const b = c.querySelector('.play'); b.setAttribute('aria-label', (on ? 'Pause : ' : 'Lire ') + b.dataset.titre);
        });
        const c = card(cur); if (!c) return;
        const T = total(), t = offset() + (audio.currentTime || 0);
        c.querySelector('.bar i').style.width = (T ? t / T * 100 : 0) + '%';
        c.querySelector('.t').textContent = fmtT(t) + (T ? ' / ' + fmtT(T) : '');
        const ps = SETS[cur].pistes || [];
        if (ps.length) {                                   // surligne le morceau en cours
          let k = -1; ps.forEach((p, j) => { if (!p.partie && t >= p.t) k = j; });
          c.querySelectorAll('.tl button').forEach(b => b.classList.toggle('on', +b.dataset.k === k));
        }
      };
      ['play', 'pause', 'timeupdate', 'loadedmetadata'].forEach(ev => audio.addEventListener(ev, majUI));
      audio.addEventListener('playing', () => { $$('#setsList .attente').forEach(c => c.classList.remove('attente')); majUI(); });
      audio.addEventListener('waiting', () => { card(cur)?.classList.add('attente'); });
      audio.addEventListener('pause', () => { $$('#setsList .attente').forEach(c => c.classList.remove('attente')); majUI(); });
      audio.addEventListener('ended', () => { if (part + 1 < parts(SETS[cur]).length) { charger(part + 1); audio.play().catch(() => {}); } majUI(); });
      const allerA = t => {
        const ps = parts(SETS[cur]); t = Math.max(0, Math.min(t, (total() || 0) - 1));
        if (ps.length === 1) { audio.currentTime = t; return; }
        let p = 0; while (p < ps.length - 1 && t >= ps[p].d) { t -= ps[p].d; p++; }
        if (p === part) audio.currentTime = t; else { const jouait = !audio.paused; charger(p, t); if (jouait) audio.play().catch(() => {}); }
        majUI();
      };
      // Tracklist : ouverture / fermeture animées
      const doux = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const basculerTl = (d, ouvrir) => {
        if (d && ouvrir && d._fermant) { d._anim.cancel(); d._anim = null; d._fermant = false; return; }
        if (!d || d.open === ouvrir || d._anim) return;
        const ol = d.querySelector('ol');
        if (!doux) { d.open = ouvrir; return; }
        if (ouvrir) {
          d.open = true;
          const h = ol.offsetHeight;
          d._anim = ol.animate([{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
          [...ol.children].slice(0, 14).forEach((li, k) => li.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
            { duration: 320, delay: 60 + k * 28, easing: 'ease-out', fill: 'backwards' }));
        } else {
          d._anim = ol.animate([{ height: ol.offsetHeight + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 280, easing: 'ease-in' });
          d._fermant = true;
          d._anim.onfinish = () => { d.open = false; d._fermant = false; };
        }
        d._anim.addEventListener('finish', () => { d._anim = null; });
      };
      // Sur ordinateur : s'ouvre au survol du lecteur, se referme quand la souris quitte la carte du set
      if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
        setsList.addEventListener('mouseover', e => {
          const c = e.target.closest('.set'); const d = c?.querySelector('.tl'); if (!d) return;
          clearTimeout(d._ferme); clearTimeout(d._ouvre);
          if (!d.open) d._ouvre = setTimeout(() => basculerTl(d, true), 120);
        });
        setsList.addEventListener('mouseout', e => {
          const c = e.target.closest('.set'); if (!c || c.contains(e.relatedTarget)) return;
          const d = c.querySelector('.tl'); if (!d) return; clearTimeout(d._ouvre); if (!d.open) return;
          d._ferme = setTimeout(() => basculerTl(d, false), 250);
        });
      }
      setsList.addEventListener('click', e => {
        const c = e.target.closest('.set[data-i]'); if (!c) return;
        const i = +c.dataset.i;
        const resume = e.target.closest('.tl summary');
        if (resume) { e.preventDefault(); basculerTl(resume.parentElement, !resume.parentElement.open); return; }
        const piste = e.target.closest('.tl button[data-t]');
        if (piste) {
          const t = +piste.dataset.t;
          const demarrer = () => {
            if (cur !== i) { audio.pause(); cur = i; charger(0); }
            allerA(t); card(i)?.classList.add('attente', 'on'); fondu(0.7);
            audio.play().catch(() => toast('Lecture impossible pour ce fichier.'));
          };
          if (audio.paused) demarrer();
          else if (cur !== i) couper(demarrer);               // un autre set jouait : fondu de sortie, puis ce morceau
          else sauter(() => allerA(t));                       // même set : fondu de sortie, saut, petit fondu d'entrée
          return;
        }
        if (e.target.closest('.play')) {
          const lancer = () => {
            if (cur !== i) { audio.pause(); cur = i; charger(0); }
            c.classList.add('attente', 'on');                // le bouton passe tout de suite en « pause », avec un halo le temps que le son arrive
            fondu(); audio.play().catch(() => { c.classList.remove('attente', 'on'); toast('Lecture impossible pour ce fichier.'); });
          };
          if (!audio.paused && cur === i) { c.classList.remove('on'); couper(() => audio.pause()); }   // pause avec fondu de sortie
          else if (!audio.paused) couper(lancer);                                                   // un autre set jouait : on le coupe en douceur
          else lancer();
        } else if (e.target.closest('.bar') && cur === i && total()) {
          const r = c.querySelector('.bar').getBoundingClientRect();
          const cible = (e.clientX - r.left) / r.width * total();
          sauter(() => allerA(cible));
        }
      });
      setsList.addEventListener('keydown', e => {
        if (!e.target.classList.contains('bar') || !e.target.closest(`.set[data-i="${cur}"]`) || !total()) return;
        const t = offset() + audio.currentTime;
        if (e.key === 'ArrowRight') sauter(() => allerA(t + 30)); if (e.key === 'ArrowLeft') sauter(() => allerA(t - 30));
      });
    }
  }

  /* Apparition des blocs au défilement (avec un petit décalage en cascade) */
  {
    $$('.lieux > div, .steps > .step, .cards > .card').forEach((el, i, all) => {
      el.classList.add('rv'); el.style.transitionDelay = ((i % 4) * 0.08) + 's';
    });
    const els = $$('.rv');
    if ('IntersectionObserver' in window) {
      const ob = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); ob.unobserve(e.target); } }), { threshold: 0, rootMargin: '0px 0px -8% 0px' });
      els.forEach(el => ob.observe(el));
    } else els.forEach(el => el.classList.add('in'));
  }

  /* Navigation : #dossier ouvre le formulaire, le reste est la page */
  function route() {
    let h = location.hash.slice(1);
    if (h.startsWith('espace=')) {
      if (!form) { location.href = 'mariage.html' + location.hash; return; }
      const j = h.slice(7); h = 'dossier';
      $$('.view').forEach(x => x.classList.toggle('on', x.id === 'vDossier')); scrollTo(0, 0);
      ouvrirEspace?.(j); return;
    }
    if ((h === 'dossier' && !form) || (h === 'devis' && !dForm)) { location.href = 'mariage.html#' + h; return; }
    const v = h === 'dossier' ? 'vDossier' : h === 'devis' ? 'vDevis' : 'vSite';
    $$('.view').forEach(x => x.classList.toggle('on', x.id === v));
    if (v === 'vDossier' && form) { form.hidden = false; $('#recap').hidden = true; $('#merci').hidden = true; scrollTo(0, 0); }
    else if (v === 'vDevis') { dForm.hidden = false; $('#dRecap').hidden = true; $('#dMerci').hidden = true; scrollTo(0, 0); }
    else if (h && h !== 'accueil') requestAnimationFrame(() => document.getElementById(h)?.scrollIntoView());
    else scrollTo(0, 0);
  }
  addEventListener('hashchange', route); route();
}
