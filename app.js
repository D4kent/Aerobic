// Aerobic Collective : navigation du site + formulaire « dossier client ».
{
  const CFG = window.AEROBIC_CONFIG || {};
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TYPES = ['Mariage', 'Anniversaire', 'Soirée privée', 'Événement pro', 'Autre'];
  const FORMULES = ['Formule complète', 'Formule sueur', 'Sur mesure / je ne sais pas encore'];
  const GENRES = ['Folk', 'Rock', 'Disco', 'Electro', "80's", "90's", "2000's", 'Musique du monde', 'Soul / Jazz / Blues', 'Inclassables'];
  const fmtDate = d => { if (!d) return ''; const t = new Date(d + 'T12:00'); return isNaN(t) ? d : t.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); };
  const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 2600); };
  const get = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
  const setp = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach(k => a = a[k] ??= {}); a[ks.at(-1)] = v; };

  /* Carrousel des affiches */
  $$('.railnav button').forEach(b => b.onclick = () => { const r = $('#rail'); r.scrollBy({ left: +b.dataset.d * r.clientWidth * .8, behavior: 'smooth' }); });

  /* Formulaire (uniquement sur la page mariage) */
  const form = $('#form');
  if (form) {
  $('#typeR').innerHTML = TYPES.map((t, i) => `<label><input type="radio" name="type" value="${esc(t)}" ${i ? '' : 'checked'}>${esc(t)}</label>`).join('');
  $('#formR').innerHTML = FORMULES.map(t => `<label><input type="radio" name="formule" value="${esc(t)}">${esc(t)}</label>`).join('');
  const drawGenres = list => { $('#genres').innerHTML = list.map(g => `<label>${esc(g.g)}<input data-name="${esc(g.g)}" value="${esc(g.txt)}"></label>`).join(''); };
  drawGenres(GENRES.map(g => ({ g, txt: '' })));
  const syncType = () => { const wed = form.type.value === 'Mariage'; $$('.wed').forEach(e => e.hidden = !wed); $('#lNoms').textContent = wed ? 'Noms des mariés' : 'Nom du contact'; };
  form.addEventListener('change', e => { if (e.target.name === 'type') syncType(); });
  syncType();

  function readForm() {
    const f = { type: form.type.value, formule: form.formule.value || '', contact: {}, temoin: {}, musique: {} };
    for (const el of form.querySelectorAll('[name]')) { if (['type', 'formule'].includes(el.name)) continue; setp(f, el.name, el.value.trim()); }
    f.musique.genres = $$('#genres input').map(i => ({ g: i.dataset.name, txt: i.value.trim() }));
    if (!f.titre) f.titre = f.contact.noms;
    return f;
  }
  function fillForm(f) {
    form.reset();
    for (const el of form.querySelectorAll('[name]')) {
      if (el.type === 'radio') { el.checked = el.value === get(f, el.name); continue; }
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
    add('Date', fmtDate(f.date)); add('Horaires', f.horaires); add('Lieu', [f.lieu, f.lieuAdresse].filter(Boolean).join(', ')); add('Personnes', f.nbPersonnes); add("Tranche d'âge", f.ages); add('Formule', f.formule); add('Paiement', f.paiement); add('Logistique', f.logistique);
    L.push('', '--- MUSIQUE ---'); add('Entrée des mariés', f.musique.entree); add('Ouverture du bal', f.musique.bal); add('Entrée du gâteau', f.musique.gateau);
    if (f.musique.incontournables) L.push('Incontournables :', f.musique.incontournables);
    if (f.musique.interdits) L.push('Interdits :', f.musique.interdits);
    (f.musique.genres || []).forEach(g => add(g.g, g.txt));
    if (f.feuilleRoute) L.push('', '--- FEUILLE DE ROUTE ---', f.feuilleRoute);
    if (f.remarques) L.push('', '--- REMARQUES ---', f.remarques);
    return L.join('\n');
  }

  /* Plan B : le client copie sa fiche et l'envoie par mail */
  function showRecap(f, why) {
    $('#rWhy').textContent = why || '';
    $('#rText').value = ficheText(f);
    $('#rMail').href = 'mailto:' + (CFG.MAIL || '') + '?subject=' + encodeURIComponent('Dossier client – ' + (f.titre || f.contact.noms)) + '&body=' + encodeURIComponent('Bonjour Aerobic Collective,\n\nVoici notre dossier client :\n\n(collez votre fiche ici)\n');
    form.hidden = true; $('#merci').hidden = true; $('#recap').hidden = false; $('#recap').scrollIntoView({ behavior: 'smooth' });
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const f = readForm();
    if (!f.contact.noms || !(f.contact.tel || f.contact.mail)) { $('#fMsg').textContent = 'Il nous faut au moins vos noms et un téléphone ou un e-mail.'; form['contact.noms'].focus(); return; }
    if (!CFG.SCRIPT_URL) { showRecap(f); return; }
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

  /* Navigation : #dossier ouvre le formulaire, le reste est la page */
  function route() {
    const h = location.hash.slice(1);
    if (h === 'dossier' && !form) { location.href = 'mariage.html#dossier'; return; }
    const v = h === 'dossier' ? 'vDossier' : 'vSite';
    $$('.view').forEach(x => x.classList.toggle('on', x.id === v));
    if (v === 'vDossier' && form) { form.hidden = false; $('#recap').hidden = true; $('#merci').hidden = true; scrollTo(0, 0); }
    else if (h && h !== 'accueil') requestAnimationFrame(() => document.getElementById(h)?.scrollIntoView());
    else scrollTo(0, 0);
  }
  addEventListener('hashchange', route); route();
}
