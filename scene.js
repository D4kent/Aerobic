// Aerobic : la mise en scène du défilement.
//  - défilement doux à la molette et au pavé tactile (Lenis) ; au doigt, le défilement normal du téléphone ;
//  - parallaxe : chaque élément animé reçoit sa progression dans des variables CSS (--p, --v, --c),
//    et c'est la feuille de style qui décide quoi en faire (glisser, grossir, s'allumer…) ;
//  - la couleur de la page change selon la section au milieu de l'écran (attribut data-theme) ;
//  - menu plein écran sur téléphone, ancres en douceur, vidéos en pause quand elles ne sont pas à l'écran.
// Relancé à chaque changement de page par l'événement « aerobic:page » qu'envoie app.js.
(() => {
  const doc = document.documentElement;
  const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Mobile d'abord : le téléphone est le cas de base, « large » ajoute les effets d'ordinateur
  const large = matchMedia('(min-width: 861px)');
  const tactile = matchMedia('(pointer: coarse)').matches;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const borne = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const COULEURS = { papier: '#f1ede4', bleu: '#1d3fd8', nuit: '#0b1030', orange: '#ff5a1f', jaune: '#ffd23f' };
  doc.classList.add('js');
  if (reduit) doc.classList.add('reduit');

  /* ---------- Défilement doux ---------- */
  let lenis = null;
  if (window.Lenis && !reduit && !tactile) {
    try {
      lenis = new window.Lenis({
        lerp: 0.1, smoothWheel: true, syncTouch: false, autoRaf: true, allowNestedScroll: true,
        prevent: n => n.nodeType === 1 && n.matches('textarea, select, .tl ol, [data-lenis-prevent]'),
      });
      window.lenis = lenis;
    } catch (e) { lenis = null; }
  }
  // Aller quelque part dans la page (un nombre de pixels ou un élément), en douceur ou d'un coup.
  // Le décalage sous la barre du haut vient du scroll-padding-top du CSS.
  window.defiler = (cible, doux = false) => {
    if (cible == null) return;
    if (lenis) { lenis.scrollTo(cible, { immediate: !doux, force: true, duration: doux ? 1.3 : undefined }); return; }
    const comportement = doux && !reduit ? 'smooth' : 'instant';
    if (typeof cible === 'number') scrollTo({ top: cible, behavior: comportement });
    else cible.scrollIntoView({ behavior: comportement });
  };

  /* ---------- Les éléments animés de la page affichée ---------- */
  let scenes = [], vues = [], vitesses = [], sections = [], piles = [];
  let vh = innerHeight, vw = doc.clientWidth, theme = '';
  // Position dans le document, sans tenir compte des transformations (offsetTop les ignore)
  const enHaut = el => { let y = 0; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; };
  // N'écrit la variable que si elle a changé (évite des recalculs inutiles)
  const poser = (el, nom, v) => { const s = v.toFixed(4); if (el['_' + nom] !== s) { el['_' + nom] = s; el.style.setProperty(nom, s); } };

  function mesurer() {
    vh = innerHeight; vw = doc.clientWidth;
    doc.classList.add('mesure');                          // le temps de mesurer : rien de collant, rien de décalé
    for (const s of scenes) {                             // les défilements horizontaux : la scène est aussi haute que la piste est longue
      if (!s.horizontal) continue;
      const on = !reduit && large.matches;
      s.el.classList.toggle('h-on', on);
      if (on) {
        const piste = s.el.querySelector('.piste');
        s.dx = Math.max(0, Math.ceil(piste.scrollWidth - vw));
        s.el.style.height = Math.round(vh + s.dx) + 'px'; s.el.style.setProperty('--dx', s.dx);
      } else { s.el.style.height = ''; s.dx = 0; }
    }
    const mes = o => { o.top = enHaut(o.el); o.h = o.el.offsetHeight; o.vis = o.el.offsetParent !== null; return o; };
    // La capsule vidéo de l'ouverture : de combien la déplacer et l'agrandir pour qu'elle remplisse l'écran
    $$('[data-plein]').forEach(el => {
      const c = el.closest('.collant'); if (!c) return;
      const r = el.getBoundingClientRect(), rc = c.getBoundingClientRect();
      if (!r.width || !r.height) return;
      el.style.setProperty('--tx', (rc.width / 2 - (r.left - rc.left + r.width / 2)).toFixed(1));
      const sc = Math.max(rc.width / r.width, rc.height / r.height) * 1.03;
      // « data-vise » : la hauteur de l'image à mettre au centre de l'écran (0 = tout en haut, 1 = tout en bas)
      const vise = large.matches ? parseFloat(el.dataset.vise) || .5 : .5;
      const marge = rc.height / 2 / (r.height * sc);                       // ne jamais dépasser le bord de la vidéo
      const f = borne(vise, marge, 1 - marge);
      el.style.setProperty('--ty', (rc.height / 2 - (r.top - rc.top + r.height / 2) - (f - .5) * r.height * sc).toFixed(1));
      el.style.setProperty('--sc', sc.toFixed(3));
    });
    scenes.forEach(mes); vues.forEach(mes); vitesses.forEach(mes); sections.forEach(mes);
    sections.sort((a, b) => a.top - b.top);
    for (const g of piles) {                              // cartes qui s'empilent : chacune se colle un peu plus bas que la précédente
      const base = vh * (large.matches ? 0.13 : 0.11), pas = large.matches ? 20 : 12;
      g.cartes.forEach((c, i) => { c.colle = Math.round(base + i * pas); c.el.style.top = c.colle + 'px'; mes(c); });
    }
    doc.classList.remove('mesure');
    maj(true);
  }

  /* Le mot « Aerobic » posé sur la vidéo : découpé exactement à la forme de la capsule, image par image */
  function voiler() {
    const voile = document.querySelector('.geant-voile');
    if (!voile || !large.matches || !voile.offsetParent) return;
    const cap = voile.closest('.collant')?.querySelector('.capsule'); if (!cap) return;
    const c = cap.getBoundingClientRect(), v = voile.getBoundingClientRect();
    const rayon = (parseFloat(getComputedStyle(cap).borderTopLeftRadius) || 0) * (c.width / (cap.offsetWidth || 1));
    const px = n => n.toFixed(1) + 'px';
    voile.style.clipPath = `inset(${px(c.top - v.top)} ${px(v.right - c.right)} ${px(v.bottom - c.bottom)} ${px(c.left - v.left)} round ${px(rayon)})`;
  }

  function maj() {
    const y = scrollY, milieu = y + vh / 2, k = large.matches ? 1 : 0.55;
    for (const s of scenes) {
      if (!s.vis) continue;
      const course = s.h - vh;
      // scène collante : de 0 à 1 pendant qu'elle reste collée ; sinon, pendant qu'elle sort de l'écran
      const p = course > 8 ? (y - s.top) / course : (y - s.top) / Math.max(1, s.h * 0.85);
      s.el._pv = borne(p); poser(s.el, '--p', s.el._pv);
    }
    for (const s of vues) {
      if (!s.vis) continue;
      if (y + vh < s.top - vh || y > s.top + s.h + vh) continue;          // loin de l'écran : on ne touche à rien
      poser(s.el, '--v', borne((y + vh - s.top) / (vh + s.h)));
      if (s.centre) poser(s.el, '--c', borne(1 - Math.abs(s.top + s.h / 2 - milieu) / (vh * 0.55)));
    }
    if (!reduit) for (const s of vitesses) {
      if (!s.vis || y + vh < s.top - vh || y > s.top + s.h + vh) continue;
      const t = ((s.top + s.h / 2 - milieu) * s.k * k).toFixed(1);
      if (s.el._t !== t) { s.el._t = t; s.el.style.transform = `translate3d(0,${t}px,0)`; }
    }
    for (const g of piles) {                              // la carte du dessous rapetisse et s'assombrit quand la suivante la recouvre
      g.cartes.forEach((c, i) => {
        const n = g.cartes[i + 1]; if (!n || !c.vis) return;
        const debut = n.top - c.colle - c.h, fin = n.top - n.colle;
        poser(c.el, '--q', borne((y - debut) / Math.max(1, fin - debut)));
      });
    }
    // La couleur de la page : celle de la section qui passe au milieu de l'écran
    let t = '';
    for (const s of sections) {
      if (!s.vis) continue; if (s.top > milieu) break;
      t = s.fin && !reduit && large.matches && (s.el._pv || 0) > .72 ? s.fin : s.theme;   // fin d'ouverture : la couleur suivante arrive en avance
    }
    if (!t) t = sections.find(s => s.vis)?.theme || 'papier';
    if (t !== theme) {
      theme = t; doc.dataset.theme = t;
      const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = COULEURS[t] || COULEURS.papier;
    }
    voiler();
  }

  /* Découpe un paragraphe en mots (ils s'allument un par un au défilement) */
  function decouper(el) {
    if (el._coupe) return; el._coupe = true;
    let i = 0;
    const tour = n => {
      [...n.childNodes].forEach(c => {
        if (c.nodeType === 3) {
          const f = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach(m => {
            if (!m) return;
            if (/^\s+$/.test(m)) { f.append(m); return; }
            const s = document.createElement('span'); s.className = 'mot'; s.style.setProperty('--i', i++); s.textContent = m; f.append(s);
          });
          c.replaceWith(f);
        } else if (c.nodeType === 1) { c.classList.add('mot'); c.style.setProperty('--i', i++); }
      });
    };
    tour(el); el.style.setProperty('--n', i);
  }

  /* ---------- Mise en place, à chaque page ---------- */
  let tic = false;
  const demander = () => { if (!tic) { tic = true; requestAnimationFrame(() => { tic = false; maj(); }); } };
  let reMesure = 0;
  const remesurer = () => { cancelAnimationFrame(reMesure); reMesure = requestAnimationFrame(mesurer); };

  function page(signal) {
    $$('[data-mots]').forEach(decouper);
    scenes = $$('[data-scene]').map(el => ({ el, horizontal: el.hasAttribute('data-horizontal') }));
    vues = $$('[data-vue], .tete').map(el => ({ el, centre: el.hasAttribute('data-centre') }));
    vitesses = $$('[data-vitesse]').map(el => ({ el, k: parseFloat(el.dataset.vitesse) || 0 }));
    sections = $$('[data-theme]:not(html)').map(el => ({ el, theme: el.dataset.theme, fin: el.dataset.themeFin }));
    piles = $$('.empile').map(el => ({ el, cartes: [...el.children].map(c => ({ el: c })) }));
    mesurer();
    document.fonts?.ready.then(remesurer);
    addEventListener('load', remesurer, { once: true });
    // Les vidéos ne tournent que quand on les voit (batterie et fluidité)
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => es.forEach(e => {
        const v = e.target;
        if (e.isIntersecting) { if (v.paused) v.play().catch(() => { }); } else if (!v.paused) v.pause();
      }), { rootMargin: '120px 0px' });
      // « réduire les animations » : on laisse l'image fixe, aucune vidéo ne tourne
      $$('video').forEach(v => { if (reduit) { v.removeAttribute('autoplay'); v.pause(); } else io.observe(v); });
      signal?.addEventListener('abort', () => io.disconnect());
    } else if (!reduit) $$('video[data-auto]').forEach(v => v.play().catch(() => { }));
    lenis?.resize();
  }

  // Événements communs à toutes les pages (posés une seule fois)
  if (lenis) lenis.on('scroll', maj); else addEventListener('scroll', demander, { passive: true });
  let attente;
  addEventListener('resize', () => { clearTimeout(attente); attente = setTimeout(mesurer, 120); });
  large.addEventListener?.('change', mesurer);
  if ('ResizeObserver' in window) {                       // la page change de hauteur (tracklist ouverte, vue devis…) : on remesure
    let h0 = 0;
    new ResizeObserver(() => { const h = document.body.offsetHeight; if (Math.abs(h - h0) > 2) { h0 = h; remesurer(); } }).observe(document.body);
  }
  addEventListener('hashchange', () => setTimeout(mesurer, 30));
  document.addEventListener('aerobic:page', e => page(e.detail?.signal));

  /* ---------- Ancres de la page : on y va en douceur ---------- */
  const memePage = u => u.origin === location.origin && u.pathname.replace(/\/$/, '/index.html') === location.pathname.replace(/\/$/, '/index.html');
  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href*="#"]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target) return;
    const u = new URL(a.href, location.href);
    if (!memePage(u)) return;
    const id = decodeURIComponent(u.hash.slice(1));
    if (!id || ['devis', 'dossier'].includes(id) || id.startsWith('espace=')) return;   // ces liens-là changent de vue (app.js)
    if (!document.querySelector('#vSite.on')) return;                                  // on est dans une vue formulaire : app.js s'en charge
    const cible = ['accueil', 'mariages', 'contenu'].includes(id) ? 0 : document.getElementById(id);
    if (cible == null) return;
    e.preventDefault();
    fermerMenu();
    if (location.hash !== '#' + id) history.pushState(history.state, '', '#' + id);
    window.defiler(cible, true);
  });

  /* ---------- Menu plein écran (téléphone) ---------- */
  const nav = document.querySelector('nav.top'), burger = nav?.querySelector('.burger');
  function ouvrirMenu(on) {
    if (!nav) return;
    nav.classList.toggle('ouvert', on); doc.classList.toggle('menu-ouvert', on);
    burger?.setAttribute('aria-expanded', on ? 'true' : 'false');
    burger?.querySelector('.sr') && (burger.querySelector('.sr').textContent = on ? 'Fermer le menu' : 'Menu');
    if (lenis) on ? lenis.stop() : lenis.start();
  }
  function fermerMenu() { if (nav?.classList.contains('ouvert')) ouvrirMenu(false); }
  burger?.addEventListener('click', () => ouvrirMenu(!nav.classList.contains('ouvert')));
  nav?.addEventListener('click', e => { if (e.target.closest('.links a')) fermerMenu(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') fermerMenu(); });
  large.addEventListener?.('change', fermerMenu);
})();
