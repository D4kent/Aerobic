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

  /* ===== Le lecteur des sets : créé une seule fois, il continue de jouer quand on change de page ===== */
  const TOUS = window.AEROBIC_SETS || [];               // tous les sets (sets.js) ; un set = son numéro dans cette liste
  const fmtT = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = String(s % 60).padStart(2, '0'); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + ss; };
  const L = (() => {
    const audio = new Audio(); audio.preload = 'none';
    const L = { audio, cur: -1, part: 0, attente: false, pageMaj: () => { } };   // pageMaj : mise à jour des cartes de la page affichée
    const parts = x => x.parties && x.parties.length ? x.parties : [{ src: x.src, d: 0 }];
    const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    L.offset = () => parts(TOUS[L.cur]).slice(0, L.part).reduce((a, p) => a + (p.d || 0), 0);
    L.total = () => { if (L.cur < 0) return 0; const ps = parts(TOUS[L.cur]); return ps.length > 1 ? ps.reduce((a, p) => a + (p.d || 0), 0) : audio.duration; };
    L.temps = () => L.cur < 0 ? 0 : L.offset() + (audio.currentTime || 0);
    L.charger = (p, t) => { L.part = p; audio.src = parts(TOUS[L.cur])[p].src; if (t) audio.addEventListener('loadedmetadata', () => { audio.currentTime = t; }, { once: true }); };
    L.choisir = i => { if (L.cur !== i) { audio.pause(); L.cur = i; L.charger(0); } };
    // Fondus en douceur : la courbe du volume suit un quart de sinusoïde (ni début ni fin brusques)
    let ctx, gain, tour = 0;                               // tour : chaque nouvelle action annule les fondus en cours
    const brancher = () => {
      if (IOS) return false;                               // iPhone/iPad : on laisse le son hors Web Audio pour qu'il continue écran verrouillé
      if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; ctx = new AC(); gain = ctx.createGain(); ctx.createMediaElementSource(audio).connect(gain).connect(ctx.destination); }
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    };
    const courbe = (de, a, d) => {
      const t = ctx.currentTime, n = 64, c = new Float32Array(n);
      for (let i = 0; i < n; i++) { const k = i / (n - 1); c[i] = Math.max(0.0001, de + (a - de) * (0.5 - 0.5 * Math.cos(Math.PI * k))); }
      gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t);
      gain.gain.setValueCurveAtTime(c, t + 0.005, d);
    };
    // fondu(d) : le son monte jusqu'au volume normal en d secondes (8 s au bouton play)
    L.fondu = (d = 8) => {
      try { if (!brancher()) return; courbe(0.0001, 1, d); }
      catch (e) {
        const t0 = performance.now(); audio.volume = 0;
        const pas = now => { const k = Math.min(1, (now - t0) / (d * 1000)); audio.volume = Math.sin(k * Math.PI / 2); if (k < 1 && !audio.paused) requestAnimationFrame(pas); else audio.volume = 1; };
        requestAnimationFrame(pas);
      }
    };
    // Après un saut : on attend que le son soit vraiment là (sinon le début arrive d'un coup), puis il remonte doucement
    const reprendre = (moi, d) => {
      let fait = false;
      const go = () => { if (fait || moi !== tour) return; fait = true; L.fondu(d); };
      audio.addEventListener('playing', go, { once: true }); audio.addEventListener('seeked', () => setTimeout(go, 60), { once: true });
      setTimeout(go, 1800);
    };
    L.reprendre = d => reprendre(++tour, d);
    // sortie : le son descend en douceur (dur secondes), puis l'action ; avec reprise, il remonte quand le son revient
    const sortie = (dur, action, reprise) => {
      const moi = ++tour;
      if (audio.paused || !ctx || IOS) { action(); if (reprise) reprendre(moi, 1.2); return; }
      try { courbe(Math.max(gain.gain.value, 0.0001), 0.0001, dur); } catch { }
      setTimeout(() => { if (moi !== tour) return; action(); if (reprise) reprendre(moi, 1.2); }, dur * 1000 + 20);
    };
    L.couper = action => sortie(0.35, action);            // pause, changement de set
    L.sauter = action => sortie(0.4, action, true);       // saut dans le set (barre, tracklist, ±30 s)
    // place la lecture à t (si le fichier n'est pas encore chargé, on attend qu'il le soit)
    const poser = t => { if (audio.readyState < 1) audio.addEventListener('loadedmetadata', () => { audio.currentTime = t; }, { once: true }); else audio.currentTime = t; };
    L.allerA = t => {
      const ps = parts(TOUS[L.cur]); t = Math.max(0, Math.min(t, (L.total() || 0) - 1));
      if (ps.length === 1) { poser(t); return; }
      let p = 0; while (p < ps.length - 1 && t >= ps[p].d) { t -= ps[p].d; p++; }
      if (p === L.part) poser(t); else { const jouait = !audio.paused; L.charger(p, t); if (jouait) audio.play().catch(() => { }); }
      L.maj();
    };
    L.joue = () => L.cur >= 0 && (!audio.paused || L.attente);
    // Bouton play/pause (carte du set ou mini-lecteur de la barre du haut)
    L.basculer = i => {
      const lancer = () => {
        L.choisir(i); L.attente = true; L.maj();
        L.fondu(); audio.play().catch(() => { L.attente = false; L.maj(); toast('Lecture impossible pour ce fichier.'); });
      };
      if (!audio.paused && L.cur === i) { L.attente = false; L.couper(() => audio.pause()); L.maj(); }
      else if (!audio.paused) L.couper(lancer);
      else lancer();
    };
    // Morceau de la tracklist
    L.piste = (i, t) => {
      const demarrer = () => { L.choisir(i); L.allerA(t); L.attente = true; brancher(); try { courbe(0.0001, 0.0001, 0.01); } catch { } L.reprendre(1.2); L.maj(); audio.play().catch(() => toast('Lecture impossible pour ce fichier.')); };
      if (audio.paused) demarrer();
      else if (L.cur !== i) L.couper(demarrer);
      else L.sauter(() => L.allerA(t));
    };
    L.maj = () => { L.pageMaj(); miniMaj(); session(); };
    // Écran verrouillé, montre, casque Bluetooth : titre du set et boutons lecture / pause / ±30 s
    let sessionSet = -1;
    const session = () => {
      if (!('mediaSession' in navigator) || L.cur < 0) return;
      if (sessionSet !== L.cur) {
        sessionSet = L.cur; const x = TOUS[L.cur];
        try { navigator.mediaSession.metadata = new MediaMetadata({ title: x.titre, artist: 'Aerobic Collective', album: x.lieu || '', artwork: [{ src: 'img/favicon-512.png', sizes: '512x512', type: 'image/png' }] }); } catch { }
      }
      navigator.mediaSession.playbackState = L.joue() ? 'playing' : 'paused';
    };
    if ('mediaSession' in navigator) {
      const ms = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch { } };
      ms('play', () => { if (L.cur >= 0 && audio.paused) L.basculer(L.cur); });
      ms('pause', () => { if (L.cur >= 0 && !audio.paused) L.basculer(L.cur); });
      ms('seekforward', () => L.cur >= 0 && L.allerA(L.temps() + 30));
      ms('seekbackward', () => L.cur >= 0 && L.allerA(L.temps() - 30));
    }
    // Fin du set : le son descend doucement sur les 12 dernières secondes
    const FIN = 12; let finFondu = false;
    audio.addEventListener('timeupdate', () => {
      if (finFondu || !ctx || L.cur < 0 || L.part !== parts(TOUS[L.cur]).length - 1 || !audio.duration) return;
      const reste = audio.duration - audio.currentTime;
      if (reste > FIN || reste <= 0) return;
      finFondu = true;
      try {
        const t = ctx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + reste);
      } catch { }
    });
    audio.addEventListener('seeking', () => { finFondu = false; });
    audio.addEventListener('emptied', () => { finFondu = false; });
    audio.addEventListener('play', () => { finFondu = false; });
    ['play', 'pause', 'timeupdate', 'loadedmetadata'].forEach(ev => audio.addEventListener(ev, () => L.maj()));
    audio.addEventListener('playing', () => { L.attente = false; L.maj(); });
    audio.addEventListener('waiting', () => { L.attente = true; L.maj(); });
    audio.addEventListener('pause', () => { L.attente = false; L.maj(); });
    audio.addEventListener('error', () => { if (L.cur < 0 || !audio.src) return; L.attente = false; L.maj(); toast('Le son ne se charge pas : vérifiez votre connexion.'); });
    audio.addEventListener('ended', () => { if (L.part + 1 < parts(TOUS[L.cur]).length) { L.charger(L.part + 1); audio.play().catch(() => { }); } L.maj(); });
    return L;
  })();

  /* Mini-lecteur dans la barre du haut, à côté d'« Aerobic » : visible quand un set tourne et que sa carte n'est pas à l'écran */
  const mini = document.createElement('div'); mini.className = 'mini';
  mini.innerHTML = '<button type="button" class="play" aria-label="Lecture"></button><a class="mtxt" href="#sets"><span class="defile"><b></b></span><span class="mt"></span></a><i class="mbar"><i></i></i>';
  const placerMini = () => { const b = $('nav.top .brand'); if (b && mini.previousElementSibling !== b) b.after(mini); };
  placerMini();
  function miniMaj() {
    if (L.cur < 0) { mini.classList.remove('vu'); mini.inert = true; return; }
    const x = TOUS[L.cur], T = L.total(), t = L.temps(), on = L.joue();
    mini.classList.toggle('on', on); mini.classList.toggle('attente', L.attente);
    mini.querySelector('.play').setAttribute('aria-label', (on ? 'Pause : ' : 'Lire ') + x.titre);
    // ligne du haut : le morceau en cours (d'après la tracklist), sinon le nom du set ; elle défile si elle est trop longue
    const ps = x.pistes || []; let morceau = '';
    ps.forEach(p => { if (!p.partie && t >= p.t) morceau = p.titre; });
    const ligne = morceau || x.titre;
    const bb = mini.querySelector('b');
    if (bb.textContent !== ligne) {
      bb.textContent = ligne; mini.querySelector('.defile').title = ligne;
      requestAnimationFrame(() => {
        const boite = mini.querySelector('.defile'), trop = bb.scrollWidth - boite.clientWidth;
        bb.style.setProperty('--d', trop > 4 ? -(trop + 12) + 'px' : '0px');
        bb.style.animationDuration = Math.max(6, (trop + 12) / 22 + 3) + 's';
        bb.classList.toggle('long', trop > 4);
      });
    }
    mini.querySelector('.mt').textContent = (morceau ? x.titre + ' · ' : '') + fmtT(t) + (T ? ' / ' + fmtT(T) : '');
    mini.querySelector('.mbar i').style.width = (T ? t / T * 100 : 0) + '%'; mini.style.setProperty('--p', T ? (t / T * 100).toFixed(2) : 0);
    const c = document.querySelector(`#setsList .set[data-i="${L.cur}"]`), r = c?.getBoundingClientRect();
    const carteVisible = r && $('#vSite')?.classList.contains('on') && r.bottom > 70 && r.top < innerHeight;
    mini.classList.toggle('vu', !carteVisible); mini.inert = !!carteVisible;
    mini.querySelector('.mtxt').href = c ? '#sets' : ((x.page || 'dj') === 'mariage' ? 'mariage.html#sets' : 'index.html#sets');
  }
  mini.querySelector('.play').addEventListener('click', () => L.basculer(L.cur));
  { let tic = false; addEventListener('scroll', () => { if (!tic) { tic = true; requestAnimationFrame(() => { tic = false; miniMaj(); }); } }, { passive: true }); }

  /* ===== Tout ce qui dépend de la page affichée : relancé à chaque changement de page ===== */
  function page(signal) {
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

  /* Têtes dessinées : de temps en temps, un clin d'œil, un petit sourire, ou celui aux lunettes regarde ailleurs en sifflotant */
  const duo = $('.duo-wrap');
  if (duo && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const MIMIQUES = { clin: 260, sourire: 1700, siffle: 3400 };
    let derniere = '';
    const suivante = () => {
      if (!duo.isConnected || signal.aborted) return;
      const choix = Object.keys(MIMIQUES).filter(m => m !== derniere);
      const m = derniere = choix[Math.floor(Math.random() * choix.length)];
      if (!document.hidden) { duo.classList.add('fait-' + m); setTimeout(() => duo.classList.remove('fait-' + m), MIMIQUES[m]); }
      setTimeout(suivante, MIMIQUES[m] + 4000 + Math.random() * 4000);
    };
    setTimeout(suivante, 2500);
  }

  /* Polaroid : il se développe (comme un vrai instantané) la première fois qu'il apparaît à l'écran */
  const pola = $('.polaroid');
  if (pola) new IntersectionObserver((es, ob) => es.forEach(e => { if (e.isIntersecting) { pola.classList.add('developpe'); ob.disconnect(); } }), { threshold: .35 }).observe(pola);

  /* Nos sets : les cartes de la page (le son, lui, vient du lecteur commun L) */
  const setsList = $('#setsList');
  L.pageMaj = () => { };
  if (setsList) {
    const PAGE = setsList.dataset.page || 'dj';
    const SETS = TOUS.map((x, g) => ({ x, g })).filter(({ x }) => x && x.titre && (x.page || 'dj') === PAGE);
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
      setsList.innerHTML = SETS.map(({ x, g }) => {
        if (x.type === 'mp3') return `<article class="set rv" data-i="${g}"><button class="play" type="button" aria-label="Lire ${esc(x.titre)}" data-titre="${esc(x.titre)}"></button>
          <div><h3>${esc(x.titre)}<span class="eqi" aria-hidden="true"><b></b><b></b><b></b></span></h3><div class="meta">${meta(x)}</div></div>
          <span class="t">0:00</span><div class="bar" role="slider" aria-label="Position dans le set" tabindex="0"><i></i></div>${tracklist(x)}</article>`;
        const src = embedSrc(x);
        return src ? `<article class="set embed rv"><div><h3>${esc(x.titre)}</h3><div class="meta">${meta(x)}</div></div><iframe src="${esc(src)}" loading="lazy" allow="autoplay" title="${esc(x.titre)}"></iframe></article>` : '';
      }).join('');
      const card = i => setsList.querySelector(`.set[data-i="${i}"]`);
      L.pageMaj = () => {
        setsList.querySelectorAll('.set[data-i]').forEach(c => {
          const moi = +c.dataset.i === L.cur, on = moi && L.joue();
          c.classList.toggle('on', on); c.classList.toggle('attente', moi && L.attente);
          const b = c.querySelector('.play'); b.setAttribute('aria-label', (on ? 'Pause : ' : 'Lire ') + b.dataset.titre);
        });
        const c = card(L.cur); if (!c) return;
        const T = L.total(), t = L.temps();
        c.querySelector('.bar i').style.width = (T ? t / T * 100 : 0) + '%';
        c.querySelector('.t').textContent = fmtT(t) + (T ? ' / ' + fmtT(T) : '');
        const br = c.querySelector('.bar'); br.setAttribute('aria-valuemin', 0); br.setAttribute('aria-valuemax', Math.round(T || 0)); br.setAttribute('aria-valuenow', Math.round(t)); br.setAttribute('aria-valuetext', fmtT(t) + (T ? ' sur ' + fmtT(T) : ''));
        const ps = TOUS[L.cur].pistes || [];
        if (ps.length) {                                   // surligne le morceau en cours
          let k = -1; ps.forEach((p, j) => { if (!p.partie && t >= p.t) k = j; });
          c.querySelectorAll('.tl button').forEach(b => b.classList.toggle('on', +b.dataset.k === k));
        }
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
        if (piste) { L.piste(i, +piste.dataset.t); return; }
        if (e.target.closest('.play')) L.basculer(i);
        else if (e.target.closest('.bar') && L.cur === i && L.total()) {
          const r = c.querySelector('.bar').getBoundingClientRect();
          const cible = (e.clientX - r.left) / r.width * L.total();
          L.sauter(() => L.allerA(cible));
        }
      });
      setsList.addEventListener('keydown', e => {
        if (!e.target.classList.contains('bar') || !e.target.closest(`.set[data-i="${L.cur}"]`) || !L.total()) return;
        const t = L.temps();
        if (e.key === 'ArrowRight') L.sauter(() => L.allerA(t + 30)); if (e.key === 'ArrowLeft') L.sauter(() => L.allerA(t - 30));
      });
    }
  }
  L.maj();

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
      if (!form) { naviguer('mariage.html' + location.hash); return; }
      const j = h.slice(7); h = 'dossier';
      $$('.view').forEach(x => x.classList.toggle('on', x.id === 'vDossier')); scrollTo(0, 0);
      ouvrirEspace?.(j); return;
    }
    if ((h === 'dossier' && !form) || (h === 'devis' && !dForm)) { naviguer('mariage.html#' + h); return; }
    const v = h === 'dossier' ? 'vDossier' : h === 'devis' ? 'vDevis' : 'vSite';
    $$('.view').forEach(x => x.classList.toggle('on', x.id === v));
    if (v === 'vDossier' && form) { form.hidden = false; $('#recap').hidden = true; $('#merci').hidden = true; scrollTo(0, 0); }
    else if (v === 'vDevis') { dForm.hidden = false; $('#dRecap').hidden = true; $('#dMerci').hidden = true; scrollTo(0, 0); }
    else if (h && h !== 'accueil') requestAnimationFrame(() => document.getElementById(h)?.scrollIntoView());
    else scrollTo(0, 0);
  }
  addEventListener('hashchange', route, { signal }); route();
  }

  /* ===== Changement de page sans recharger, pour que la musique continue =====
     Un clic vers l'autre page (accueil ↔ mariage) va chercher la nouvelle page,
     remplace le contenu sous la barre du haut, et relance page() : le lecteur, lui, n'est jamais recréé. */
  const norm = p => p.replace(/\/$/, '/index.html');
  let chemin = norm(location.pathname);
  let ctl = new AbortController();
  const nosPages = u => u.origin === location.origin && /\/(index|mariage)\.html$/.test(norm(u.pathname));
  let enCours = false;
  history.scrollRestoration = 'manual';
  // On garde les pages déjà chargées (et on pré-charge l'autre page quand la souris passe sur un lien) : le changement est instantané
  const cache = new Map();
  const charger = chemin => {
    if (!cache.has(chemin)) cache.set(chemin, fetch(chemin, { credentials: 'same-origin' }).then(r => { if (!r.ok) throw 0; return r.text(); }).catch(e => { cache.delete(chemin); throw e; }));
    return cache.get(chemin);
  };
  document.addEventListener('mouseover', e => {
    const a = e.target.closest?.('a[href]'); if (!a) return;
    const u = new URL(a.href, location.href); if (nosPages(u) && norm(u.pathname) !== chemin) charger(u.pathname).catch(() => { });
  }, { passive: true });
  async function changer(url, empiler, y) {
    if (enCours) return; enCours = true;
    if (empiler) history.replaceState({ ...history.state, y: scrollY }, '');   // pour revenir au même endroit avec « précédent »
    try { await changer_(url, empiler, y); } finally { enCours = false; }
  }
  async function changer_(url, empiler, y) {
    let doc;
    try {
      doc = new DOMParser().parseFromString(await charger(url.pathname), 'text/html');
    } catch { location.href = url.href; return; }
    document.title = doc.title;
    ['meta[name="description"]', 'link[rel="canonical"]'].forEach(q => { const a = $(q), b = doc.querySelector(q); if (a && b) a.replaceWith(b.cloneNode(true)); });
    const nav = $('nav.top'), nNav = doc.querySelector('nav.top');
    const versMariage = /mariage\.html$/.test(norm(url.pathname));
    const vieux = $$('body > :not(nav.top):not(.ciel):not(script)');
    const sortieContenu = vieux.map(el => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }).finished.catch(() => { }));
    // Barre du haut : les anciens liens s'envolent, les nouveaux arrivent un par un
    // (vers la page mariage ils viennent de la droite, au retour vers l'accueil de la gauche)
    const doux = !matchMedia('(prefers-reduced-motion: reduce)').matches, dx = versMariage ? 1 : -1;
    const liens = nav.querySelector('.links');
    if (doux) await Promise.all([...liens.children].map((a, k) => a.animate(
      [{ opacity: 1, transform: 'none', filter: 'blur(0)' }, { opacity: 0, transform: `translateX(${-dx * 24}px)`, filter: 'blur(4px)' }],
      { duration: 160, delay: k * 18, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => { })));
    await Promise.all(sortieContenu); vieux.forEach(el => el.remove());
    scrollTo({ top: 0, behavior: 'instant' });
    const nLiens = document.importNode(nNav.querySelector('.links'), true);
    liens.replaceWith(nLiens);
    if (doux) [...nLiens.children].forEach((a, k) => a.animate(
      [{ opacity: 0, transform: `translateX(${dx * 34}px)`, filter: 'blur(4px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
      { duration: 420, delay: 40 + k * 55, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
    // « Aerobic » en haut à gauche devient « Accueil » sur la page mariage (et inversement) ; le mini-lecteur glisse avec
    const brand = nav.querySelector('.brand'), nBrand = nNav.querySelector('.brand');
    if (brand.textContent !== nBrand.textContent) (async () => {
      if (doux) {
        // Les lettres se retournent une à une : A-e-r-o-b-i-c → A-c-c-u-e-i-l (le « A » reste, les autres basculent)
        const avant = brand.textContent, apres = nBrand.textContent, n = Math.max(avant.length, apres.length);
        const w0 = brand.getBoundingClientRect().width;
        brand.textContent = apres; const w1 = brand.getBoundingClientRect().width;
        brand.innerHTML = [...Array(n)].map((_, i) => `<span style="display:inline-block">${esc(avant[i] || '')}</span>`).join('');
        brand.setAttribute('aria-label', nBrand.getAttribute('aria-label') || apres);
        const lettres = [...brand.children], DEMI = 170, PAS = 75;
        brand.animate([{ width: w0 + 'px' }, { width: w1 + 'px' }], { duration: n * PAS + DEMI * 2, easing: 'cubic-bezier(.4,0,.2,1)' });
        await Promise.all(lettres.map(async (l, i) => {
          if ((avant[i] || '') === (apres[i] || '')) return;
          const r = dx > 0 ? 1 : -1;
          await l.animate([{ transform: 'rotateX(0)', filter: 'blur(0)', opacity: 1 }, { transform: `rotateX(${90 * r}deg)`, filter: 'blur(2px)', opacity: .3 }],
            { duration: DEMI, delay: i * PAS, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => { });
          l.textContent = apres[i] || '';
          l.getAnimations().forEach(a => a.cancel());
          await l.animate([{ transform: `rotateX(${-90 * r}deg)`, filter: 'blur(2px)', opacity: .3, textShadow: '0 0 0 transparent' },
                           { transform: 'rotateX(0)', filter: 'blur(0)', opacity: 1, textShadow: '0 0 24px #ff2d95, 0 0 4px #fff' }],
            { duration: DEMI + 60, easing: 'cubic-bezier(.2,.8,.2,1.2)' }).finished.catch(() => { });
        }));
        brand.textContent = apres;
        brand.animate([{ textShadow: '0 0 30px #ff2d95, 0 0 6px #fff' }, { textShadow: '0 0 10px #ff2d9566' }], { duration: 700, easing: 'ease-out' });
      } else brand.textContent = nBrand.textContent;
    })();
    const ref = document.querySelector('body > script');
    [...doc.body.children].filter(el => !el.matches('nav.top, script')).forEach(el => {
      const n = document.importNode(el, true); document.body.insertBefore(n, ref);
      n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
    });
    if (empiler) history.pushState({}, '', url.href);
    chemin = norm(url.pathname);
    ctl.abort(); ctl = new AbortController(); page(ctl.signal);
    if (y != null) requestAnimationFrame(() => scrollTo({ top: y, behavior: 'instant' })); else if (!url.hash) scrollTo({ top: 0, behavior: 'instant' });
    if (!document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected) $('#vSite')?.focus({ preventScroll: true });
  }
  window.naviguer = href => {
    const u = new URL(href, location.href);
    if (nosPages(u) && norm(u.pathname) !== chemin) changer(u, true); else location.href = u.href;
  };
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
    const u = new URL(a.href, location.href);
    if (!nosPages(u) || norm(u.pathname) === chemin) return;     // lien dans la même page : comportement normal
    e.preventDefault(); changer(u, true);
  });
  addEventListener('popstate', e => { if (norm(location.pathname) !== chemin) changer(new URL(location.href), false, e.state?.y); });

  page(ctl.signal);
}
