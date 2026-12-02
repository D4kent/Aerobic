/**
 * Aerobic Collective : réception des dossiers clients.
 *
 * À coller dans le Google Sheet « Aerobic – Fiches clients » :
 * Extensions > Apps Script, remplacer tout le contenu par ce fichier, Enregistrer,
 * puis Déployer > Nouveau déploiement > Application Web
 *   - Exécuter en tant que : Moi
 *   - Qui a accès : Tout le monde
 * Copier l'URL (elle finit par /exec) dans config.js du site.
 */

const MAIL_NOTIF = 'Aerobicollective@gmail.com'; // où arrive le mail à chaque nouvelle fiche
const ONGLET = 'Fiches';
const ONGLET_DEVIS = 'Devis';
const DOSSIER_PDF = 'Aerobic – Fiches clients PDF'; // dossier Drive où sont rangées les fiches PDF

// Colonnes de l'onglet « Devis » (formulaire « Demander un devis »)
const PRESTAS = ['Location matériel', 'Sonorisation cérémonie', 'Sonorisation cocktail', 'Sonorisation dîner', 'Dancefloor'];
const COLONNES_DEVIS = [
  ['Reçue le', d => new Date()],
  ['Statut', d => 'À traiter'],
  ['Date du mariage', d => vraieDate_(d.date)],
  ['Noms', d => d.noms],
  ['Téléphone', d => d.tel],
  ['E-mail', d => d.mail],
  ['Lieu et adresse', d => d.lieu],
  ['Horaires dancefloor', d => d.horairesDancefloor],
  ...PRESTAS.map(p => [p, d => (d.prestations || []).includes(p) ? 'Oui' : '']),
  ['Message', d => d.message],
  ['Prix proposé (€)', d => ''],
  ['Notes internes', d => ''],
  ['Adresse postale', d => d.adresse],
];

const GENRES = ['Folk', 'Rock', 'Disco', 'Electro', "80's", "90's", "2000's", 'Musique du monde', 'Soul / Jazz / Blues', 'Inclassables'];

// Une colonne par info. [titre de colonne, fonction qui va chercher la valeur dans la fiche]
const COLONNES = [
  ['Reçue le', f => new Date()],
  ['Statut', f => 'Demande'],
  ['Date événement', f => vraieDate_(f.date)],
  ['Type', f => f.type],
  ['Nom de la fiche', f => f.titre],
  ['Contact', f => f.contact.noms],
  ['Téléphone', f => f.contact.tel],
  ['E-mail', f => f.contact.mail],
  ['Adresse postale', f => f.contact.adresse],
  ['Contact orga', f => f.temoin.nom],
  ['Tél. orga', f => f.temoin.tel],
  ['Mail orga', f => f.temoin.mail],
  ['Lieu', f => f.lieu],
  ['Adresse du lieu', f => f.lieuAdresse],
  ['Horaires', f => f.horaires],
  ['Personnes', f => f.nbPersonnes],
  ["Tranche d'âge", f => f.ages],
  ['Prestations', f => f.formule],
  ['Paiement', f => f.paiement],
  ['Logistique', f => f.logistique],
  ['Entrée du couple', f => f.musique.entree],
  ['Ouverture du bal', f => f.musique.bal],
  ['Entrée du gâteau', f => f.musique.gateau],
  ['Incontournables', f => f.musique.incontournables],
  ['Interdits', f => f.musique.interdits],
  ...GENRES.map(g => [g, f => ((f.musique.genres || []).find(x => x.g === g) || {}).txt]),
  ['Feuille de route', f => f.feuilleRoute],
  ['Remarques', f => f.remarques],
  ['Prix (€)', f => ''],
  ['Acompte (€)', f => ''],
  ['Notes internes', f => ''],
  ['Fiche PDF', f => f._pdfUrl || ''],
  ['ID', f => f._id || ''],                       // identifiant secret de la fiche (colonne masquée)
  ['Données', f => JSON.stringify(donnees_(f))],  // la fiche complète, pour que le client puisse la rouvrir (colonne masquée)
  ['Fichiers', f => (f.fichiers || []).map(x => x.nom + ' : https://drive.google.com/file/d/' + x.id + '/view').join('\n')],
];

/* ---------- Fichiers et photos joints à la fiche (rangés dans ton Google Drive, jamais publics) ---------- */
const DOSSIER_FICHIERS = 'Aerobic – Fichiers clients';
const FICHIER_MAX = 10 * 1024 * 1024;   // 10 Mo par fichier
const TYPES_FICHIERS = /^(image\/(jpeg|png|webp|gif|heic|heif)|application\/pdf|text\/plain|audio\/[\w.+-]+|application\/msword|application\/vnd\.openxmlformats-officedocument\.[\w.]+)$/;

function dossierDrive_(nom, parent) {
  const it = parent ? parent.getFoldersByName(nom) : DriveApp.getFoldersByName(nom);
  return it.hasNext() ? it.next() : (parent ? parent.createFolder(nom) : DriveApp.createFolder(nom));
}
function dossierAttente_() { return dossierDrive_('En attente', dossierDrive_(DOSSIER_FICHIERS)); }

// Un fichier arrive du site (avant l'envoi de la fiche) : on le range « en attente » dans le Drive.
function recevoirFichier_(x) {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('fichiers-total') || 0);
  if (n >= 60) return reponse_({ ok: false, erreur: 'trop' });
  cache.put('fichiers-total', String(n + 1), 3600);
  const type = texte_(x.type, 120);
  if (!TYPES_FICHIERS.test(type)) return reponse_({ ok: false, erreur: 'type' });
  const nom = texte_(x.nom, 120).replace(/[\\/:*?"<>|]/g, '-') || 'fichier';
  const octets = Utilities.base64Decode(String(x.data || ''));
  if (!octets.length || octets.length > FICHIER_MAX) return reponse_({ ok: false, erreur: 'taille' });
  const fichier = dossierAttente_().createFile(Utilities.newBlob(octets, type, nom));
  return reponse_({ ok: true, id: fichier.getId(), nom: nom });
}

// Au moment de l'envoi : ne garde que les fichiers vraiment envoyés par le site (dossier « En attente »)
// ou déjà attachés à cette fiche, puis les range dans un dossier au nom de la fiche.
function rangerFichiers_(f, dejaLa) {
  const attente = dossierAttente_().getId(), garde = [];
  let dossier = null;
  (f.fichiers || []).forEach(x => {
    try {
      const fichier = DriveApp.getFileById(x.id);
      const parents = fichier.getParents(), ids = [];
      while (parents.hasNext()) ids.push(parents.next().getId());
      if (ids.indexOf(attente) < 0 && dejaLa.indexOf(x.id) < 0) return;
      if (ids.indexOf(attente) >= 0) {
        dossier = dossier || dossierDrive_((f.date || 'sans-date') + ' – ' + (f.titre || f.contact.noms || 'Fiche').replace(/[\\/:*?"<>|]/g, '-'), dossierDrive_(DOSSIER_FICHIERS));
        fichier.moveTo(dossier);
      }
      garde.push({ id: x.id, nom: x.nom || fichier.getName() });
    } catch (err) { console.error('Fichier ignoré : ' + err); }
  });
  f.fichiers = garde;
}

const SITE_MARIAGE = 'https://aerobic-collective.fr/mariage.html';
// Colonnes qu'une modification par le client ne touche jamais (ton suivi à toi).
const COLONNES_INTERNES = ['Reçue le', 'Statut', 'Prix (€)', 'Acompte (€)', 'Notes internes'];

// Ce qu'on garde de la fiche pour pouvoir la rouvrir : tout sauf le texte récap et les champs internes.
function donnees_(f) {
  const d = {};
  Object.keys(f).forEach(k => { if (k[0] !== '_' && k !== 'texte' && k !== 'site_web') d[k] = f[k]; });
  return d;
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return reponse_({ ok: false });
  try {
    const brut = (e && e.postData && e.postData.contents) || '';
    if (brut.length > 15000000) return reponse_({ ok: false });         // envoi anormalement gros
    const brutObj = JSON.parse(brut) || {};
    if (brutObj.site_web) return reponse_({ ok: true });                 // piège à robots (champ invisible rempli)
    if (brutObj.kind === 'lien') return demanderLien_(brutObj);          // « Retrouver ma fiche » : envoie un lien par mail
    if (brutObj.kind === 'ouvrir') return ouvrirFiche_(brutObj);         // le client clique sur le lien reçu
    if (brutObj.kind === 'fichier') return recevoirFichier_(brutObj);    // un fichier ou une photo joint à la fiche
    if (brut.length > 60000) return reponse_({ ok: false });            // une fiche seule reste petite
    const jeton = texte_(brutObj.jeton, 100);
    const f = nettoyer_(brutObj);
    if (!autoriser_(f.kind === 'devis' ? f.mail : (f.contact || {}).mail)) return reponse_({ ok: false });
    if (f.kind === 'devis') {
      if (!f.noms || !(f.tel || f.mail)) return reponse_({ ok: false });
      onglet_(ONGLET_DEVIS, COLONNES_DEVIS).appendRow(COLONNES_DEVIS.map(([, get]) => cellule_(get(f))));
      const opts = { name: 'Site Aerobic Collective' };
      if (mailValide_(f.mail)) opts.replyTo = mailValide_(f.mail);
      MailApp.sendEmail(MAIL_NOTIF, ligne_('Demande de devis : ' + (f.noms || 'Sans nom')), (f.texte || '') + '\n\n---\nToutes les demandes : ' + SpreadsheetApp.getActiveSpreadsheet().getUrl(), opts);
      accuserDevis_(f);
      return reponse_({ ok: true });
    }
    f.contact = f.contact || {}; f.temoin = f.temoin || {}; f.musique = f.musique || {};
    if (!f.contact.noms || !(f.contact.tel || f.contact.mail)) return reponse_({ ok: false });
    const sheet = feuille_();
    let ligneExistante = 0;
    if (jeton) {                               // modification d'une fiche déjà envoyée
      const id = CacheService.getScriptCache().get('jeton-' + jeton);
      ligneExistante = id ? trouverLigne_(sheet, id) : 0;
      if (!ligneExistante) return reponse_({ ok: false, expire: true });
      f._id = id; f._modif = true;
    } else {
      f._id = Utilities.getUuid();
    }
    let dejaLa = [];
    if (ligneExistante) {
      try {
        const t = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
        dejaLa = (JSON.parse(sheet.getRange(ligneExistante, t.indexOf('Données') + 1).getValue() || '{}').fichiers || []).map(x => x.id);
      } catch (err) { }
    }
    rangerFichiers_(f, dejaLa);
    const html = ficheHtml_(f);
    const pdf = fichePdf_(f, html);           // crée la fiche PDF et la range dans le Drive
    const valeurs = COLONNES.map(([, get]) => cellule_(get(f)));
    if (ligneExistante) {
      const titres = sheet.getRange(1, 1, 1, COLONNES.length).getValues()[0];
      const avant = sheet.getRange(ligneExistante, 1, 1, COLONNES.length).getValues()[0];
      titres.forEach((t, i) => { if (COLONNES_INTERNES.includes(t)) valeurs[i] = avant[i]; });
      sheet.getRange(ligneExistante, 1, 1, valeurs.length).setValues([valeurs]);
    } else {
      sheet.appendRow(valeurs);
    }
    notifier_(f, html, pdf);
    confirmerClient_(f, html, pdf);
    try { actualiser(); } catch (err) { console.error(err); }
    return reponse_({ ok: true });
  } catch (err) {
    console.error(err);                      // le détail reste dans le journal, pas dans la réponse
    return reponse_({ ok: false });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Sécurité : ce qui arrive du site n'est jamais pris tel quel ---------- */

const CHAMPS_FICHE = ['type', 'titre', 'date', 'lieu', 'lieuAdresse', 'nbPersonnes', 'ages', 'horaires', 'formule', 'paiement', 'logistique', 'feuilleRoute', 'remarques', 'texte', 'site_web'];
const CHAMPS_DEVIS = ['kind', 'noms', 'tel', 'mail', 'adresse', 'lieu', 'horairesDancefloor', 'date', 'message', 'texte', 'site_web'];

function texte_(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, max || 3000).trim();
}

// Ne garde que les champs attendus, coupe les textes trop longs, ignore tout le reste (dont les champs internes « _… »).
function nettoyer_(x) {
  x = x && typeof x === 'object' ? x : {};
  if (x.kind === 'devis') {
    const d = {};
    CHAMPS_DEVIS.forEach(k => { d[k] = texte_(x[k], k === 'texte' ? 8000 : 2000); });
    d.kind = 'devis';
    d.prestations = (Array.isArray(x.prestations) ? x.prestations : []).map(p => texte_(p, 60)).filter(p => PRESTAS.includes(p));
    d.date = /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : '';
    return d;
  }
  const f = {};
  CHAMPS_FICHE.forEach(k => { f[k] = texte_(x[k], k === 'texte' ? 20000 : 4000); });
  f.date = /^\d{4}-\d{2}-\d{2}$/.test(f.date) ? f.date : '';
  const sous = (o, cles) => { const r = {}; o = o && typeof o === 'object' ? o : {}; cles.forEach(k => { r[k] = texte_(o[k], 4000); }); return r; };
  f.contact = sous(x.contact, ['noms', 'tel', 'mail', 'adresse']);
  f.temoin = sous(x.temoin, ['nom', 'tel', 'mail']);
  const m = x.musique && typeof x.musique === 'object' ? x.musique : {};
  f.musique = sous(m, ['entree', 'bal', 'gateau', 'incontournables', 'interdits']);
  f.fichiers = (Array.isArray(x.fichiers) ? x.fichiers : []).slice(0, 10)
    .map(o => ({ id: texte_(o && o.id, 100), nom: texte_(o && o.nom, 120) })).filter(o => /^[\w-]{10,}$/.test(o.id));
  f.musique.genres = (Array.isArray(m.genres) ? m.genres : []).slice(0, 20)
    .map(g => ({ g: texte_(g && g.g, 40), txt: texte_(g && g.txt, 2000) })).filter(g => GENRES.includes(g.g));
  return f;
}

// Une cellule qui commence par = + - @ serait lue comme une formule par Google Sheets : on la force en texte.
function cellule_(v) {
  if (v == null) return '';
  if (typeof v === 'string' && /^[=+\-@]/.test(v)) return "'" + v;
  return v;
}

function ligne_(v) { return texte_(v, 200).replace(/[\r\n]+/g, ' '); }

function mailValide_(v) {
  const m = String(v || '').match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  return m ? m[0] : '';
}

// Anti-abus : au plus 20 envois par heure au total, et 3 par heure pour une même adresse mail.
function autoriser_(mail) {
  const cache = CacheService.getScriptCache();
  const compter = (cle, max) => {
    const n = Number(cache.get(cle) || 0);
    if (n >= max) return false;
    cache.put(cle, String(n + 1), 3600);
    return true;
  };
  if (!compter('envois-total', 20)) return false;
  const m = mailValide_(mail).toLowerCase();
  return m ? compter('envois-' + Utilities.base64EncodeWebSafe(m).slice(0, 200), 3) : true;
}

/* ---------- Espace client : retrouver et modifier sa fiche avec un lien reçu par mail ---------- */

function trouverLigne_(sheet, id) {
  const titres = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const col = titres.indexOf('ID') + 1;
  if (!col || sheet.getLastRow() < 2) return 0;
  const ids = sheet.getRange(2, col, sheet.getLastRow() - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === id) return i + 2;
  return 0;
}

// Le client tape son e-mail : s'il correspond à une fiche, on lui envoie un lien valable 30 minutes.
// La réponse est toujours la même, pour ne pas révéler quelles adresses existent.
function demanderLien_(x) {
  const mail = mailValide_(x.mail).toLowerCase();
  if (!mail || !autoriser_(mail)) return reponse_({ ok: true });
  const sheet = feuille_();
  if (sheet.getLastRow() < 2) return reponse_({ ok: true });
  const donnees = sheet.getRange(1, 1, sheet.getLastRow(), sheet.getLastColumn()).getValues();
  const t = donnees[0], cMail = t.indexOf('E-mail'), cId = t.indexOf('ID'), cNom = t.indexOf('Nom de la fiche');
  for (let i = donnees.length - 1; i >= 1; i--) {
    const id = String(donnees[i][cId] || '');
    if (!id || String(donnees[i][cMail] || '').toLowerCase().indexOf(mail) < 0) continue;
    const jeton = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    CacheService.getScriptCache().put('jeton-' + jeton, id, 1800);
    const lien = SITE_MARIAGE + '#espace=' + jeton;
    MailApp.sendEmail({
      to: mail,
      subject: 'Votre lien pour modifier votre fiche – Aerobic Collective',
      htmlBody: '<div style="max-width:560px;font:15px/1.6 Arial,sans-serif;color:#222">' +
        '<p>Bonjour ' + esc_(donnees[i][cNom] || '') + ',</p>' +
        '<p>Voici votre lien pour retrouver et modifier votre fiche. Il est valable <b>30 minutes</b>.</p>' +
        '<p style="margin:26px 0"><a href="' + lien + '" style="background:#e0177e;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Ouvrir ma fiche</a></p>' +
        '<p style="color:#777;font-size:13px">Vous n\'avez rien demandé ? Ignorez simplement ce mail, personne d\'autre ne peut ouvrir votre fiche.</p>' +
        '<p>Aymeric &amp; Vivien – Aerobic Collective</p></div>',
      body: 'Votre lien pour modifier votre fiche (valable 30 minutes) : ' + lien,
      name: 'Aerobic Collective',
      replyTo: MAIL_NOTIF,
    });
    break;
  }
  return reponse_({ ok: true });
}

// Le client clique sur le lien : on renvoie sa fiche au site pour qu'il la retrouve pré-remplie.
function ouvrirFiche_(x) {
  const jeton = texte_(x.jeton, 100);
  const cache = CacheService.getScriptCache();
  const id = jeton && cache.get('jeton-' + jeton);
  if (!id) return reponse_({ ok: false, expire: true });
  const sheet = feuille_();
  const ligne = trouverLigne_(sheet, id);
  if (!ligne) return reponse_({ ok: false, expire: true });
  const t = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  let fiche = {};
  try { fiche = JSON.parse(sheet.getRange(ligne, t.indexOf('Données') + 1).getValue() || '{}'); } catch (err) { }
  cache.put('jeton-' + jeton, id, 3600);     // 1 h pour faire ses modifications
  return reponse_({ ok: true, fiche: fiche });
}

// Permet de vérifier que le déploiement répond (ouvrir l'URL /exec dans le navigateur).
function doGet() {
  return reponse_({ ok: true, message: 'Le script Aerobic Collective est en ligne.' });
}

function feuille_() {
  return onglet_(ONGLET, COLONNES);
}

function onglet_(nom, colonnes) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(nom);
  if (!sheet) sheet = ss.insertSheet(nom);
  const titres = colonnes.map(([titre]) => titre);
  if (sheet.getMaxColumns() < titres.length) sheet.insertColumnsAfter(sheet.getMaxColumns(), titres.length - sheet.getMaxColumns());
  const entete = sheet.getRange(1, 1, 1, titres.length);
  if (entete.getValues()[0].join('|') !== titres.join('|')) {
    entete.setValues([titres]).setFontWeight('bold').setBackground('#1b1420').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function notifier_(f, html, pdf) {
  const nom = f.titre || f.contact.noms || 'Sans nom';
  const sujet = ligne_((f._modif ? 'Fiche modifiée par le client : ' : 'Nouvelle fiche client : ') + nom + ' (' + dateCourte_(f.date) + ')');
  const lienSheet = SpreadsheetApp.getActiveSpreadsheet().getUrl();
  const opts = {
    htmlBody: html + ((f.fichiers || []).length ? '<p style="font:14px Arial,sans-serif;margin:18px 0 0"><b>Fichiers joints :</b><br>' +
      f.fichiers.map(x => '<a href="https://drive.google.com/file/d/' + x.id + '/view">' + esc_(x.nom) + '</a>').join('<br>') + '</p>' : '') +
      '<p style="font:13px Arial,sans-serif;color:#777;margin:18px 0 0">Toutes les fiches : <a href="' + lienSheet + '">ouvrir le Google Sheet</a>' +
      (pdf ? ' · <a href="' + pdf.getUrl() + '">la fiche PDF dans le Drive</a>' : '') + '</p>',
    attachments: pdf ? [pdf.getBlob()] : [],
    name: 'Site Aerobic Collective',
  };
  if (mailValide_(f.contact.mail)) opts.replyTo = mailValide_(f.contact.mail); // « Répondre » écrit directement au client
  MailApp.sendEmail(MAIL_NOTIF, sujet, f.texte || nom, opts);
}

// Envoie au couple (ou au client) une copie de leur fiche, avec le PDF.
function confirmerClient_(f, html, pdf) {
  const adresses = (String(f.contact.mail || '').match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []).slice(0, 3);
  if (!adresses.length) return;
  const mariage = f.type === 'Mariage';
  const prenoms = esc_(f.titre || f.contact.noms || '');
  const intro = '<div style="max-width:720px;margin:0 auto 18px;font:15px/1.6 Arial,sans-serif;color:#222">' +
    '<p>Bonjour ' + prenoms + ',</p>' +
    '<p>' + (f._modif ? 'Votre fiche est bien mise à jour' : 'Merci, on a bien reçu votre dossier') + ' ' + (mariage ? 'pour le mariage' : 'pour votre événement') + ' du <b>' + esc_(dateLongue_(f.date)) + '</b>. ' +
    'Vous trouverez ci-dessous le récapitulatif complet, et la même fiche en PDF en pièce jointe.</p>' +
    '<p>Un oubli, un titre à ajouter ou à bannir ? Vous pouvez modifier votre fiche quand vous voulez : <a href="' + SITE_MARIAGE + '#dossier">ouvrez votre dossier</a>, ' +
    'cliquez sur « Retrouver ma fiche » et entrez cette adresse mail, on vous envoie un lien. Ou répondez simplement à ce mail.</p>' +
    '<p>À très vite sur le dancefloor,<br><b>Aymeric &amp; Vivien</b> – Aerobic Collective<br>06 19 45 56 92</p></div>';
  try {
    MailApp.sendEmail({
      to: adresses.join(','),
      subject: ligne_((f._test ? '[Aperçu côté couple] ' : '') + (f._modif ? 'Fiche mise à jour – ' : '') + (mariage ? 'Votre fiche mariage' : 'Votre fiche') + ' Aerobic Collective – ' + (f.titre || f.contact.noms || '')),
      htmlBody: intro + html,
      body: 'Merci, on a bien reçu votre dossier. Le récapitulatif est en pièce jointe (PDF). Un changement ? Répondez à ce mail. Aymeric & Vivien – Aerobic Collective, 06 19 45 56 92',
      attachments: pdf ? [pdf.getBlob()] : [],
      name: 'Aerobic Collective',
      replyTo: MAIL_NOTIF,
    });
  } catch (err) {
    console.error('Copie client impossible : ' + err);
  }
}

// Accusé de réception envoyé à la personne qui demande un devis.
function accuserDevis_(d) {
  const adresses = (String(d.mail || '').match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []).slice(0, 3);
  if (!adresses.length) return;
  const ROSE = '#e0177e', NUIT = '#1b1420';
  const ligne = (k, v) => v ? '<tr><td style="padding:7px 10px;width:38%;color:#6e5470;font-weight:bold;border-bottom:1px solid #eee;vertical-align:top">' + esc_(k) +
    '</td><td style="padding:7px 10px;border-bottom:1px solid #eee;vertical-align:top">' + esc_(v) + '</td></tr>' : '';
  const html = '<div style="max-width:620px;margin:0 auto;font:15px/1.6 Arial,sans-serif;color:#222">' +
    '<table style="width:100%;border-collapse:collapse;background:' + NUIT + ';border-radius:8px"><tr><td style="padding:16px 20px">' +
    '<div style="font:italic bold 28px Georgia,serif;color:#ff7cc6">Aerobic</div><div style="font:bold 10px Arial,sans-serif;letter-spacing:6px;color:#fff">COLLECTIVE</div></td></tr></table>' +
    '<p style="margin-top:20px">Bonjour ' + esc_(d.noms || '') + ',</p>' +
    '<p>Merci pour votre demande de devis, elle est bien arrivée chez nous ! On l\'étudie et on revient vers vous <b>très vite</b> avec une proposition détaillée.</p>' +
    '<p>Pour mémoire, voici ce que vous nous avez demandé :</p>' +
    '<table style="width:100%;border-collapse:collapse;font:14px Arial,sans-serif;border:1px solid #eee">' +
    ligne('Vos besoins', (d.prestations || []).join(', ') || 'À définir ensemble') +
    ligne('Date', d.date ? dateLongue_(d.date) : 'À préciser') + ligne('Lieu et adresse', d.lieu) +
    ligne('Horaires dancefloor', d.horairesDancefloor) + ligne('Votre adresse', d.adresse) + ligne('Votre message', d.message) + '</table>' +
    '<p>Une précision à ajouter ? Répondez simplement à ce mail.</p>' +
    '<p>À très vite,<br><b>Aymeric &amp; Vivien</b> – Aerobic Collective<br>06 19 45 56 92</p>' +
    '<p style="font-size:12px;color:#999;border-top:1px solid #eee;padding-top:10px;margin-top:24px">Cet e-mail confirme seulement la bonne réception de votre demande : la date n\'est réservée qu\'à la signature du devis.</p></div>';
  try {
    MailApp.sendEmail({
      to: adresses.join(','),
      subject: (d._test ? '[Aperçu côté client] ' : '') + 'Votre demande de devis Aerobic Collective est bien reçue',
      htmlBody: html,
      body: 'Merci pour votre demande de devis, elle est bien arrivée. On revient vers vous très vite. Aymeric & Vivien – Aerobic Collective, 06 19 45 56 92',
      name: 'Aerobic Collective',
      replyTo: MAIL_NOTIF,
    });
  } catch (err) {
    console.error('Accusé de réception impossible : ' + err);
  }
}

// Pour tester l'accusé de réception : ▶ Exécuter « testerDevis » (tu le reçois sur ta propre adresse).
function testerDevis() {
  accuserDevis_({ noms: 'Test – Martine & Bruno', mail: MAIL_NOTIF, adresse: '12 rue des Tests, 33000 Bordeaux', date: '2027-06-12', lieu: 'Château de Test, 33000 Bordeaux',
    horairesDancefloor: '23h - 04h', prestations: ['Location matériel', 'Sonorisation cocktail', 'Dancefloor'], message: 'Ceci est un test.', _test: true });
}

/* ---------- La fiche mise en page (même structure que la fiche Excel) ---------- */

function vraieDate_(d) {
  return d ? new Date(d + 'T12:00:00') : '';
}

function dateCourte_(d) {
  return d ? Utilities.formatDate(new Date(d + 'T12:00:00'), 'Europe/Paris', 'dd/MM/yyyy') : 'date à fixer';
}

function dateLongue_(d) {
  if (!d) return 'Date à fixer';
  const t = new Date(d + 'T12:00:00');
  const jours = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  return jours[t.getDay()] + ' ' + t.getDate() + ' ' + mois[t.getMonth()] + ' ' + t.getFullYear();
}

function esc_(v) {
  return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '<br>');
}

function ficheHtml_(f) {
  const m = f.musique, c = f.contact, t = f.temoin;
  const ROSE = '#e0177e', NUIT = '#1b1420';
  const ligne = (k, v) => v ? '<tr><td style="padding:7px 10px;width:34%;color:#6e5470;font-weight:bold;vertical-align:top;border-bottom:1px solid #eee">' + esc_(k) +
    '</td><td style="padding:7px 10px;vertical-align:top;border-bottom:1px solid #eee">' + esc_(v) + '</td></tr>' : '';
  const bloc = (titre, lignes) => lignes ? '<h2 style="font:bold 15px Arial,sans-serif;color:#fff;background:' + ROSE + ';margin:22px 0 0;padding:8px 12px;border-radius:6px 6px 0 0">' + titre +
    '</h2><table style="width:100%;border-collapse:collapse;font:13px Arial,sans-serif;color:#222;border:1px solid #eee">' + lignes + '</table>' : '';
  const genres = (m.genres || []).filter(g => g.txt).map(g => ligne(g.g, g.txt)).join('');
  const mariage = f.type === 'Mariage';
  return '<div style="max-width:720px;margin:0 auto;font:13px Arial,sans-serif;color:#222">' +
    '<table style="width:100%;border-collapse:collapse;background:' + NUIT + ';color:#fff;border-radius:8px"><tr>' +
    '<td style="padding:18px 20px"><div style="font:italic bold 30px Georgia,serif;color:#ff7cc6">Aerobic</div>' +
    '<div style="font:bold 10px Arial,sans-serif;letter-spacing:6px;color:#fff">COLLECTIVE</div></td>' +
    '<td style="padding:18px 20px;text-align:right;font:12px Arial,sans-serif;line-height:1.6;color:#e9d7e6">Aymeric Audour<br>06 19 45 56 92<br>Aerobicollective@gmail.com<br>SIRET 807 999 511 00015</td></tr></table>' +
    '<h1 style="font:bold 26px Arial,sans-serif;margin:22px 0 2px;color:' + NUIT + '">' + esc_(f.titre || c.noms || 'Fiche client') + '</h1>' +
    '<div style="font:15px Arial,sans-serif;color:' + ROSE + ';margin-bottom:4px">' + esc_(f.type || '') + ' · ' + esc_(dateLongue_(f.date)) + '</div>' +
    '<div style="font:12px Arial,sans-serif;color:#888">Fiche reçue le ' + Utilities.formatDate(new Date(), 'Europe/Paris', "dd/MM/yyyy 'à' HH:mm") + '</div>' +
    bloc('Infos',
      ligne(mariage ? 'Contact du couple' : 'Contact', c.noms) + ligne('Téléphone', c.tel) + ligne('E-mail', c.mail) + ligne('Adresse postale', c.adresse) +
      ligne('Contact orga', t.nom) + ligne('Tél. orga', t.tel) + ligne('Mail orga', t.mail) +
      ligne('Date', dateLongue_(f.date)) + ligne('Lieu', [f.lieu, f.lieuAdresse].filter(String).join('\n')) +
      ligne('Nombre de personnes', f.nbPersonnes) + ligne("Tranche d'âge", f.ages) + ligne('Horaires', f.horaires) +
      ligne('Prestations', f.formule) + ligne('Moyen de paiement', f.paiement) + ligne('Logistique', f.logistique)) +
    bloc('Musique',
      ligne('Entrée du couple', m.entree) + ligne('Ouverture du bal', m.bal) + ligne('Entrée du gâteau', m.gateau) +
      ligne('Les incontournables', m.incontournables) + ligne('Les interdits', m.interdits) + genres) +
    (f.feuilleRoute ? bloc('Feuille de route', '<tr><td style="padding:10px 12px;line-height:1.6">' + esc_(f.feuilleRoute) + '</td></tr>') : '') +
    (f.remarques ? bloc('Infos supplémentaires ou remarques', '<tr><td style="padding:10px 12px;line-height:1.6">' + esc_(f.remarques) + '</td></tr>') : '') +
    ((f.fichiers || []).length ? bloc('Fichiers joints', '<tr><td style="padding:10px 12px;line-height:1.6">' + f.fichiers.map(x => esc_(x.nom)).join('<br>') + '</td></tr>') : '') +
    '</div>';
}

// Transforme la fiche en PDF, la range dans le dossier Drive et renvoie le fichier (ou null si souci).
function fichePdf_(f, html) {
  try {
    const nomFichier = (f.date || 'sans-date') + ' – ' + (f.titre || f.contact.noms || 'Fiche client').replace(/[\\/:*?"<>|]/g, '-') + '.pdf';
    const blob = Utilities.newBlob('<html><head><meta charset="utf-8"></head><body style="margin:24px">' + html + '</body></html>', 'text/html', 'fiche.html')
      .getAs('application/pdf').setName(nomFichier);
    const dossiers = DriveApp.getFoldersByName(DOSSIER_PDF);
    const dossier = dossiers.hasNext() ? dossiers.next() : DriveApp.createFolder(DOSSIER_PDF);
    const fichier = dossier.createFile(blob);
    f._pdfUrl = fichier.getUrl();
    return fichier;
  } catch (err) {
    console.error('PDF impossible : ' + err);
    return null;
  }
}

/* ---------- Mise en forme du Google Sheet ---------- */

const STATUTS_FICHES = ['Demande', 'Devis envoyé', 'Devis signé', 'Acompte reçu', 'Terminé', 'Annulé'];
const STATUTS_DEVIS = ['À traiter', 'Devis envoyé', 'Accepté', 'Refusé'];
const COULEURS_STATUT = { // fond, texte
  'Demande': ['#fff1cc', '#8a5a00'], 'À traiter': ['#fff1cc', '#8a5a00'],
  'Devis envoyé': ['#dce9ff', '#1d4ea3'],
  'Devis signé': ['#ffe0ef', '#b0105e'], 'Accepté': ['#ffe0ef', '#b0105e'],
  'Acompte reçu': ['#dcf5e3', '#1f7a3d'],
  'Terminé': ['#eeeeee', '#666666'],
  'Annulé': ['#fde2e2', '#a12626'], 'Refusé': ['#fde2e2', '#a12626'],
};
// Largeur (px) par colonne ; « long » = texte long affiché sur une ligne (cliquer la cellule pour tout lire)
const LARGEURS = {
  'Reçue le': 125, 'Statut': 125, 'Date événement': 115, 'Date du mariage': 115, 'Type': 105, 'Nom de la fiche': 190, 'Noms': 190,
  'Contact': 190, 'Téléphone': 125, 'E-mail': 210, 'Adresse postale': 210, 'Contact orga': 160, 'Tél. orga': 125, 'Mail orga': 190,
  'Lieu': 210, 'Lieu et adresse': 230, 'Adresse du lieu': 190, 'Horaires': 120, 'Horaires dancefloor': 130, 'Personnes': 85, "Tranche d'âge": 120,
  'Prestations': 230, 'Paiement': 105, 'Logistique': 240, 'Entrée du couple': 200, 'Ouverture du bal': 200, 'Entrée du gâteau': 180,
  'Incontournables': 260, 'Interdits': 220, 'Feuille de route': 300, 'Remarques': 260, 'Message': 260,
  'Prix (€)': 85, 'Prix proposé (€)': 95, 'Acompte (€)': 95, 'Notes internes': 240, 'Fiche PDF': 110,
};

function lettre_(n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

function formaterOnglet_(sheet, colonnes, statuts, couleurOnglet) {
  const n = colonnes.length, titres = colonnes.map(([t]) => t);
  const col = t => titres.indexOf(t) + 1;
  if (sheet.getMaxRows() < 1000) sheet.insertRowsAfter(sheet.getMaxRows(), 1000 - sheet.getMaxRows());
  if (sheet.getMaxColumns() > n) sheet.deleteColumns(n + 1, sheet.getMaxColumns() - n);
  const rows = sheet.getMaxRows();
  const tout = sheet.getRange(1, 1, rows, n);

  // police, alignement, une ligne par fiche
  tout.setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  sheet.setRowHeights(2, rows - 1, 30);

  // en-tête
  const entete = sheet.getRange(1, 1, 1, n);
  entete.setValues([titres]).setBackground('#1b1420').setFontColor('#ffffff').setFontWeight('bold').setFontSize(10)
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP).setVerticalAlignment('middle').setHorizontalAlignment('left');
  sheet.setRowHeight(1, 42);
  sheet.setFrozenRows(1);
  const nomCol = Math.max(col('Nom de la fiche'), col('Noms'));
  sheet.setFrozenColumns(nomCol > 0 ? nomCol : 2);

  // lignes alternées
  sheet.getBandings().forEach(b => b.remove());
  tout.applyRowBanding(SpreadsheetApp.BandingTheme.PINK, true, false)
    .setHeaderRowColor('#1b1420').setFirstRowColor('#ffffff').setSecondRowColor('#fff4f9');

  // largeurs
  titres.forEach((t, i) => sheet.setColumnWidth(i + 1, LARGEURS[t] || 200));

  // formats
  sheet.getRange(2, 1, rows - 1, 1).setNumberFormat('dd/mm/yyyy hh:mm').setFontColor('#777777');
  ['Date événement', 'Date du mariage'].forEach(t => { if (col(t)) sheet.getRange(2, col(t), rows - 1, 1).setNumberFormat('ddd dd/mm/yyyy').setFontWeight('bold'); });
  ['Prix (€)', 'Prix proposé (€)', 'Acompte (€)'].forEach(t => { if (col(t)) sheet.getRange(2, col(t), rows - 1, 1).setNumberFormat('#,##0 €').setHorizontalAlignment('right'); });
  ['Nom de la fiche', 'Noms'].forEach(t => { if (col(t)) sheet.getRange(2, col(t), rows - 1, 1).setFontWeight('bold'); });
  ['Téléphone', 'Tél. orga'].forEach(t => { if (col(t)) sheet.getRange(2, col(t), rows - 1, 1).setNumberFormat('@'); });

  // statut : liste déroulante + couleurs
  const cStat = col('Statut');
  const plage = sheet.getRange(2, cStat, rows - 1, 1);
  plage.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(statuts, true).setAllowInvalid(true).build())
    .setFontWeight('bold').setHorizontalAlignment('center');
  const regles = statuts.filter(s => COULEURS_STATUT[s]).map(s => SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo(s).setBackground(COULEURS_STATUT[s][0]).setFontColor(COULEURS_STATUT[s][1]).setRanges([plage]).build());
  // les dates passées en gris
  const cDate = col('Date événement') || col('Date du mariage');
  if (cDate) {
    const L = lettre_(cDate);
    regles.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND($' + L + '2<>"",$' + L + '2<TODAY())')
      .setFontColor('#9a9a9a').setRanges([sheet.getRange(2, cDate, rows - 1, 1)]).build());
  }
  sheet.setConditionalFormatRules(regles);

  // filtre sur l'en-tête
  if (sheet.getFilter()) sheet.getFilter().remove();
  sheet.getRange(1, 1, rows, n).createFilter();

  // colonnes repliables : contact orga, musique (bouton « + » au-dessus des colonnes)
  try { sheet.getRange(1, 1, 1, n).shiftColumnGroupDepth(-3); } catch (e) { }
  const grouper = (de, a) => {
    if (!col(de) || !col(a)) return;
    sheet.getRange(1, col(de), 1, col(a) - col(de) + 1).shiftColumnGroupDepth(1);
    try { sheet.getColumnGroup(col(de), 1).collapse(); } catch (e) { }
  };
  sheet.setColumnGroupControlPosition(SpreadsheetApp.GroupControlTogglePosition.BEFORE);
  grouper('Tél. orga', 'Mail orga');
  grouper('Ouverture du bal', 'Inclassables');

  sheet.setTabColor(couleurOnglet);
}

function formaterAgenda_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let a = ss.getSheetByName('Agenda');
  if (!a) a = ss.insertSheet('Agenda', 0);
  a.clear(); a.getBandings().forEach(b => b.remove());
  const t = COLONNES.map(([x]) => x), L = x => lettre_(t.indexOf(x) + 1);
  const cols = ['Date événement', 'Nom de la fiche', 'Type', 'Lieu', 'Horaires', 'Prestations', 'Téléphone', 'Statut', 'Prix (€)', 'Acompte (€)'];
  a.getRange('A1').setValue('Prochaines dates').setFontSize(18).setFontWeight('bold').setFontColor('#1b1420');
  a.getRange('A2').setValue('Se met à jour tout seul à partir de l\'onglet « Fiches » (dates à venir, hors annulées).').setFontColor('#777777');
  a.getRange(4, 1, 1, cols.length).setValues([cols]).setBackground('#1b1420').setFontColor('#ffffff').setFontWeight('bold');
  const plages = cols.map(c => 'Fiches!' + L(c) + '2:' + L(c));
  const d = 'Fiches!' + L('Date événement') + '2:' + L('Date événement'), s = 'Fiches!' + L('Statut') + '2:' + L('Statut');
  a.getRange('A5').setFormula('=IFERROR(SORT(FILTER({' + plages.join(',') + '},' + d + '>=TODAY(),' + s + '<>"Annulé"),1,TRUE),"Aucune date à venir pour l\'instant.")');
  a.getRange('A5:A').setNumberFormat('ddd dd/mm/yyyy').setFontWeight('bold');
  a.getRange('I5:J').setNumberFormat('#,##0 €');
  a.getRange('G5:G').setNumberFormat('@');
  [120, 200, 110, 230, 120, 240, 125, 120, 90, 95].forEach((w, i) => a.setColumnWidth(i + 1, w));
  a.getRange(4, 1, 300, cols.length).applyRowBanding(SpreadsheetApp.BandingTheme.PINK, true, false)
    .setHeaderRowColor('#1b1420').setFirstRowColor('#ffffff').setSecondRowColor('#fff4f9');
  a.getRange(4, 1, 300, cols.length).setFontFamily('Arial').setVerticalAlignment('middle');
  a.setRowHeights(5, 200, 28);
  a.setFrozenRows(4);
  a.setTabColor('#ff4fa8');
  a.setHiddenGridlines(true);
}

// À lancer à la main (▶ Exécuter « mettreEnForme ») pour (re)faire la mise en forme. Ne touche pas aux données.
function mettreEnForme() {
  formaterOnglet_(feuille_(), COLONNES, STATUTS_FICHES, '#7a2a8a');
  const fiches = feuille_();                                   // colonnes techniques masquées
  ['ID', 'Données'].forEach(t => { const c = COLONNES.findIndex(([x]) => x === t) + 1; if (c) fiches.hideColumns(c); });
  formaterOnglet_(onglet_(ONGLET_DEVIS, COLONNES_DEVIS), COLONNES_DEVIS, STATUTS_DEVIS, '#2f9a53');
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const def = ss.getSheetByName('Feuille 1') || ss.getSheetByName('Sheet1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);
  actualiser();
  ordonnerOnglets();
}

// Pour tester la mise en page sans passer par le site : ▶ Exécuter « testerFiche ».
function testerFiche() {
  const f = {
    type: 'Mariage', titre: 'Test – Martine & Bruno', date: '2027-06-12', formule: 'Location matériel, Dancefloor',
    contact: { noms: 'Martine Boursignole & Bruno Tardichon', tel: '06 00 00 00 00', mail: MAIL_NOTIF, adresse: '1 rue du Test, 16000 Angoulême' },
    temoin: { nom: 'Julie (témoin)', tel: '06 11 11 11 11' },
    lieu: 'Château de Test', horaires: '16h - 04h', nbPersonnes: '120', ages: '25-60 ans', paiement: 'Virement',
    musique: { entree: 'Uptown Funk – Mark Ronson', bal: "Isn't She Lovely – Stevie Wonder", incontournables: 'September – Earth, Wind & Fire\nLe Freak – Chic',
      interdits: 'Les lacs du Connemara', genres: [{ g: 'Disco', txt: 'Chic, Donna Summer' }, { g: "80's", txt: 'Wham!, Queen' }] },
    feuilleRoute: '16h00 : cérémonie laïque\n17h30 : cocktail\n20h30 : dîner\n23h30 : gâteau puis dancefloor',
    remarques: 'Fiche de test : tu peux supprimer la ligne et le PDF.',
  };
  f.texte = 'Fiche de test';
  f._test = true;
  f._id = Utilities.getUuid();   // permet aussi de tester « Recevoir le lien » avec ton adresse
  const html = ficheHtml_(f);
  const pdf = fichePdf_(f, html);
  feuille_().appendRow(COLONNES.map(([, get]) => { const v = get(f); return v == null ? '' : v; }));
  notifier_(f, html, pdf);
  confirmerClient_(f, html, pdf);
}

function reponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// À lancer une fois à la main (bouton ▶ Exécuter) pour donner les autorisations et créer les en-têtes.
function installer() {
  feuille_();
  onglet_(ONGLET_DEVIS, COLONNES_DEVIS);
  MailApp.getRemainingDailyQuota();
  DriveApp.getRootFolder(); // autorisation pour ranger les fiches PDF dans le Drive
  mettreEnForme();
}

/* =====================================================================
   TABLEAUX LISIBLES : « À venir », « Historique », « Fiche client »
   Construits à partir de l'onglet « Fiches » (les données brutes).
   Mis à jour tout seuls : à l'ouverture du Sheet, à chaque nouvelle fiche,
   et via le menu « Aerobic » > « Actualiser les tableaux ».
   ===================================================================== */

const ONGLET_AVENIR = 'À venir';
const ONGLET_HISTO = 'Historique';
const ONGLET_FICHE = 'Fiche client';
const NUIT = '#1b1420', ROSE_VIF = '#e0177e', ROSE_PALE = '#fff4f9';

// --- Lecture et nettoyage des données (fonctions « pures », sans Google) ---

function lireDate_(v) {
  if (v instanceof Date && !isNaN(v)) return v;
  const s = String(v || '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], 12);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1], 12);
  return null;
}

function lireNombre_(v) {
  if (typeof v === 'number') return v;
  const s = String(v || '').replace(/\s|€/g, '').replace(',', '.');
  return s === '' || isNaN(+s) ? null : +s;
}

// Transforme les lignes de l'onglet « Fiches » en objets faciles à manipuler.
function lireFiches_(valeurs) {
  if (!valeurs || valeurs.length < 2) return [];
  const t = valeurs[0].map(String);
  return valeurs.slice(1).map((r, i) => {
    const d = {}; t.forEach((k, j) => { d[k] = r[j]; });
    return {
      ligne: i + 2, d,
      date: lireDate_(d['Date événement']),
      nom: String(d['Nom de la fiche'] || d['Contact'] || '').trim(),
      statut: String(d['Statut'] || '').trim(),
      prix: lireNombre_(d['Prix (€)']), acompte: lireNombre_(d['Acompte (€)']),
    };
  }).filter(f => f.nom || f.date);
}

function minuit_(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

// Fiches traitées = date passée, ou statut « Terminé » / « Annulé »
function estTraitee_(f, auj) {
  return f.statut === 'Terminé' || f.statut === 'Annulé' || (f.date && f.date < minuit_(auj));
}

function lieuCourt_(v) { return String(v || '').split('\n').map(s => s.trim()).filter(String).join(', '); }
function contactCourt_(d) { return [d['Téléphone'], d['E-mail']].map(v => String(v || '').trim()).filter(String).join('\n'); }

function vueAVenir_(fiches, auj) {
  return fiches.filter(f => !estTraitee_(f, auj))
    .sort((a, b) => (a.date ? a.date.getTime() : 9e15) - (b.date ? b.date.getTime() : 9e15))
    .map(f => [f.date || 'À fixer', f.nom, f.d['Type'] || '', lieuCourt_(f.d['Lieu']), contactCourt_(f.d), f.d['Prestations'] || '',
      f.prix == null ? '' : f.prix, f.acompte == null ? '' : f.acompte,
      f.prix == null ? '' : f.prix - (f.acompte || 0), f.statut, f.d['Fiche PDF'] || '']);
}

function vueHistorique_(fiches, auj) {
  const faites = fiches.filter(f => estTraitee_(f, auj)).sort((a, b) => (b.date ? b.date.getTime() : 0) - (a.date ? a.date.getTime() : 0));
  const parAnnee = {};
  faites.forEach(f => {
    const an = f.date ? f.date.getFullYear() : 'Sans date';
    (parAnnee[an] = parAnnee[an] || { n: 0, ca: 0, mariages: 0, fiches: [] });
    const a = parAnnee[an]; a.fiches.push(f);
    if (f.statut !== 'Annulé') { a.n++; a.ca += f.prix || 0; if (f.d['Type'] === 'Mariage') a.mariages++; }
  });
  const annees = Object.keys(parAnnee).sort((x, y) => (y === 'Sans date' ? -1 : x === 'Sans date' ? 1 : y - x));
  const valides = faites.filter(f => f.statut !== 'Annulé');
  const avecPrix = valides.filter(f => f.prix != null);
  return {
    total: valides.length,
    mariages: valides.filter(f => f.d['Type'] === 'Mariage').length,
    ca: avecPrix.reduce((s, f) => s + f.prix, 0),
    moyen: avecPrix.length ? Math.round(avecPrix.reduce((s, f) => s + f.prix, 0) / avecPrix.length) : 0,
    annees: annees.map(an => ({
      an, n: parAnnee[an].n, ca: parAnnee[an].ca, mariages: parAnnee[an].mariages,
      lignes: parAnnee[an].fiches.map(f => [f.date || '', f.nom, f.d['Type'] || '', lieuCourt_(f.d['Lieu']), contactCourt_(f.d),
        f.d['Prestations'] || '', f.prix == null ? '' : f.prix, f.statut, f.d['Fiche PDF'] || '']),
    })),
  };
}

// Contenu de la fiche lisible d'un client : [titre de bloc, [[libellé, valeur], ...]]
function blocsFiche_(f) {
  const d = f.d, v = k => String(d[k] == null ? '' : d[k]).trim();
  const date = f.date ? dateLongue_(Utilities.formatDate(f.date, 'Europe/Paris', 'yyyy-MM-dd')) : 'Date à fixer';
  const genres = GENRES.map(g => [g, v(g)]).filter(([, x]) => x);
  return [
    ['Infos', [['Date', date], ['Type', v('Type')], ['Contact', v('Contact')], ['Téléphone', v('Téléphone')], ['E-mail', v('E-mail')],
      ['Adresse postale', v('Adresse postale')], ['Contact orga', [v('Contact orga'), v('Tél. orga'), v('Mail orga')].filter(String).join(' · ')],
      ['Lieu', [v('Lieu'), v('Adresse du lieu')].filter(String).join('\n')], ['Horaires', v('Horaires')], ['Personnes', v('Personnes')],
      ["Tranche d'âge", v("Tranche d'âge")], ['Prestations', v('Prestations')], ['Paiement', v('Paiement')], ['Logistique', v('Logistique')]]],
    ['Musique', [['Entrée du couple', v('Entrée du couple')], ['Ouverture du bal', v('Ouverture du bal')], ['Entrée du gâteau', v('Entrée du gâteau')],
      ['Incontournables', v('Incontournables')], ['Interdits', v('Interdits')], ...genres]],
    ['Feuille de route', [['', v('Feuille de route')]]],
    ['Remarques', [['', v('Remarques')]]],
    ['Suivi', [['Statut', f.statut], ['Prix', f.prix == null ? '' : f.prix + ' €'], ['Acompte', f.acompte == null ? '' : f.acompte + ' €'],
      ['Reste dû', f.prix == null ? '' : (f.prix - (f.acompte || 0)) + ' €'], ['Notes internes', v('Notes internes')], ['Fiche PDF', v('Fiche PDF')]]],
  ].map(([t, l]) => [t, l.filter(([, x]) => x)]).filter(([, l]) => l.length);
}

function libelleFiche_(f) {
  const dt = f.date ? Utilities.formatDate(f.date, 'Europe/Paris', 'dd/MM/yyyy') : 'sans date';
  return dt + ' – ' + (f.nom || 'Sans nom');
}

// --- Écriture dans le Sheet ---

function ongletPropre_(nom, position) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(nom);
  if (!sh) sh = ss.insertSheet(nom, position);
  sh.getBandings().forEach(b => b.remove());
  if (sh.getFilter()) sh.getFilter().remove();
  sh.clear(); sh.clearConditionalFormatRules();
  sh.getDataRange().clearDataValidations();
  sh.setHiddenGridlines(true);
  return sh;
}

function titreOnglet_(sh, titre, sousTitre, largeurCols) {
  sh.getRange(1, 1).setValue(titre).setFontSize(20).setFontWeight('bold').setFontColor(NUIT).setFontFamily('Arial');
  sh.getRange(2, 1).setValue(sousTitre).setFontColor('#888888').setFontFamily('Arial').setFontSize(10);
  sh.setRowHeight(1, 40);
  largeurCols.forEach((w, i) => sh.setColumnWidth(i + 1, w));
}

function enteteTableau_(sh, ligne, titres) {
  sh.getRange(ligne, 1, 1, titres.length).setValues([titres]).setBackground(NUIT).setFontColor('#ffffff')
    .setFontWeight('bold').setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle');
  sh.setRowHeight(ligne, 32);
}

function lignesTableau_(sh, ligne, lignes, cols) {
  if (!lignes.length) return;
  const r = sh.getRange(ligne, 1, lignes.length, cols);
  r.setValues(lignes).setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP).setBorder(null, null, true, null, false, true, '#eeeeee', SpreadsheetApp.BorderStyle.SOLID);
  sh.setRowHeights(ligne, lignes.length, 44);
  lignes.forEach((_, i) => { if (i % 2) sh.getRange(ligne + i, 1, 1, cols).setBackground(ROSE_PALE); });
}

function colorerStatut_(sh, plage) {
  const regles = Object.keys(COULEURS_STATUT).map(s => SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(s)
    .setBackground(COULEURS_STATUT[s][0]).setFontColor(COULEURS_STATUT[s][1]).setBold(true).setRanges([plage]).build());
  sh.setConditionalFormatRules(sh.getConditionalFormatRules().concat(regles));
  plage.setHorizontalAlignment('center');
}

function ecrireAVenir_(fiches) {
  const sh = ongletPropre_(ONGLET_AVENIR, 0);
  const auj = new Date(), lignes = vueAVenir_(fiches, auj);
  const titres = ['Date', 'Client', 'Type', 'Lieu', 'Contact', 'Prestations', 'Prix', 'Acompte', 'Reste dû', 'Statut', 'Fiche PDF'];
  titreOnglet_(sh, 'Prochaines dates', lignes.length + ' événement(s) à venir · mis à jour le ' + Utilities.formatDate(auj, 'Europe/Paris', "dd/MM/yyyy 'à' HH:mm"),
    [120, 190, 100, 220, 190, 220, 80, 85, 85, 120, 90]);
  enteteTableau_(sh, 4, titres);
  if (!lignes.length) { sh.getRange(5, 1).setValue('Aucune date à venir pour l\'instant.').setFontColor('#888888'); }
  lignesTableau_(sh, 5, lignes, titres.length);
  if (lignes.length) {
    sh.getRange(5, 1, lignes.length, 1).setNumberFormat('ddd dd/mm/yyyy').setFontWeight('bold');
    sh.getRange(5, 2, lignes.length, 1).setFontWeight('bold');
    sh.getRange(5, 7, lignes.length, 3).setNumberFormat('#,##0 €').setHorizontalAlignment('right');
    colorerStatut_(sh, sh.getRange(5, 10, lignes.length, 1));
    lienPdf_(sh, 5, 11, lignes.map(l => l[10]));
  }
  sh.setFrozenRows(4);
  sh.setTabColor('#ff4fa8');
}

function lienPdf_(sh, ligne, col, urls) {
  urls.forEach((u, i) => {
    const c = sh.getRange(ligne + i, col);
    if (/^https:\/\//.test(String(u))) c.setRichTextValue(SpreadsheetApp.newRichTextValue().setText('📄 PDF').setLinkUrl(String(u)).build());
    else c.setValue('');
  });
}

function ecrireHistorique_(fiches) {
  const sh = ongletPropre_(ONGLET_HISTO, 1);
  const h = vueHistorique_(fiches, new Date());
  const titres = ['Date', 'Client', 'Type', 'Lieu', 'Contact', 'Prestations', 'Prix', 'Statut', 'Fiche PDF'];
  titreOnglet_(sh, 'Historique des clients', 'Toutes les prestations passées ou terminées, de la plus récente à la plus ancienne.',
    [120, 190, 100, 230, 190, 230, 85, 110, 90]);
  // chiffres clés
  const cles = [['Prestations', h.total], ['dont mariages', h.mariages], ['Chiffre d\'affaires', h.ca], ['Prix moyen', h.moyen]];
  cles.forEach(([k, v], i) => {
    const c = 1 + i * 2;
    sh.getRange(4, c).setValue(v).setFontSize(18).setFontWeight('bold').setFontColor(ROSE_VIF).setNumberFormat(i >= 2 ? '#,##0 €' : '0');
    sh.getRange(5, c).setValue(k).setFontColor('#777777').setFontSize(9);
  });
  sh.setRowHeight(4, 34);
  // tableau par année
  enteteTableau_(sh, 7, ['Année', 'Prestations', 'dont mariages', 'Chiffre d\'affaires']);
  const parAn = h.annees.map(a => [a.an, a.n, a.mariages, a.ca]);
  if (parAn.length) {
    sh.getRange(8, 1, parAn.length, 4).setValues(parAn).setFontFamily('Arial').setFontSize(10)
      .setBorder(null, null, true, null, false, true, '#eeeeee', SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(8, 4, parAn.length, 1).setNumberFormat('#,##0 €');
    sh.getRange(8, 1, parAn.length, 1).setFontWeight('bold').setHorizontalAlignment('left');
  }
  // détail, année par année
  let l = 8 + parAn.length + 2;
  enteteTableau_(sh, l, titres); l++;
  h.annees.forEach(a => {
    sh.getRange(l, 1, 1, titres.length).merge().setValue(a.an + '   ·   ' + a.n + ' prestation(s)   ·   ' + Utilities.formatString('%s €', Math.round(a.ca).toLocaleString('fr-FR')))
      .setBackground('#ffe0ef').setFontColor(ROSE_VIF).setFontWeight('bold').setFontSize(11).setFontFamily('Arial');
    sh.setRowHeight(l, 30); l++;
    lignesTableau_(sh, l, a.lignes, titres.length);
    sh.getRange(l, 1, a.lignes.length, 1).setNumberFormat('ddd dd/mm/yyyy');
    sh.getRange(l, 2, a.lignes.length, 1).setFontWeight('bold');
    sh.getRange(l, 7, a.lignes.length, 1).setNumberFormat('#,##0 €').setHorizontalAlignment('right');
    colorerStatut_(sh, sh.getRange(l, 8, a.lignes.length, 1));
    lienPdf_(sh, l, 9, a.lignes.map(x => x[8]));
    l += a.lignes.length;
  });
  if (!h.annees.length) sh.getRange(l, 1).setValue('Aucune prestation passée pour l\'instant.').setFontColor('#888888');
  sh.setTabColor('#7a2a8a');
}

// Onglet « Fiche client » : on choisit un client dans la liste (case B3), la fiche s'affiche dessous.
function ecrireFicheClient_(fiches, choix) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(ONGLET_FICHE);
  if (!sh) sh = ss.insertSheet(ONGLET_FICHE, 2);
  const tries = fiches.slice().sort((a, b) => (b.date ? b.date.getTime() : 0) - (a.date ? a.date.getTime() : 0));
  const libelles = tries.map(libelleFiche_);
  if (choix == null) choix = String(sh.getRange('B3').getValue() || '');
  if (!libelles.includes(choix)) choix = libelles[0] || '';
  sh.clear(); sh.clearConditionalFormatRules(); sh.getDataRange().clearDataValidations(); sh.setHiddenGridlines(true);
  [170, 330, 30, 170, 330].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.getRange('A1').setValue('Fiche client').setFontSize(20).setFontWeight('bold').setFontColor(NUIT).setFontFamily('Arial');
  sh.setRowHeight(1, 40);
  sh.getRange('A3').setValue('Choisir un client ▸').setFontWeight('bold').setFontColor('#777777').setHorizontalAlignment('right');
  const sel = sh.getRange('B3:D3').merge();
  sel.setValue(choix).setFontSize(12).setFontWeight('bold').setBackground('#ffe0ef').setFontColor(ROSE_VIF)
    .setBorder(true, true, true, true, false, false, ROSE_VIF, SpreadsheetApp.BorderStyle.SOLID);
  if (libelles.length) sel.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(libelles, true).setAllowInvalid(false).build());
  sh.setRowHeight(3, 32);
  const f = tries[libelles.indexOf(choix)];
  if (!f) { sh.getRange('A5').setValue('Aucune fiche pour l\'instant.').setFontColor('#888888'); return; }
  const blocs = blocsFiche_(f);
  // colonne gauche : Infos + Suivi ; colonne droite : Musique + Feuille de route + Remarques
  const gauche = blocs.filter(([t]) => t === 'Infos' || t === 'Suivi');
  const droite = blocs.filter(([t]) => t !== 'Infos' && t !== 'Suivi');
  const poser = (liste, col) => {
    let l = 5;
    liste.forEach(([titre, lignes]) => {
      sh.getRange(l, col, 1, 2).merge().setValue(titre).setBackground(ROSE_VIF).setFontColor('#ffffff').setFontWeight('bold').setFontSize(11);
      sh.setRowHeight(l, 28); l++;
      lignes.forEach(([k, v], i) => {
        const pleine = k === '';
        const r = pleine ? sh.getRange(l, col, 1, 2).merge() : sh.getRange(l, col + 1);
        if (!pleine) sh.getRange(l, col).setValue(k).setFontWeight('bold').setFontColor('#6e5470');
        if (k === 'Fiche PDF' && /^https:\/\//.test(v)) r.setRichTextValue(SpreadsheetApp.newRichTextValue().setText('📄 Ouvrir la fiche PDF').setLinkUrl(v).build());
        else r.setValue(v);
        sh.getRange(l, col, 1, 2).setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP).setVerticalAlignment('top').setFontFamily('Arial').setFontSize(10)
          .setBackground(i % 2 ? ROSE_PALE : '#ffffff').setBorder(null, null, true, null, null, null, '#eeeeee', SpreadsheetApp.BorderStyle.SOLID);
        l++;
      });
      l++;
    });
  };
  poser(gauche, 1); poser(droite, 4);
  sh.getRange(1, 4).setValue(f.d['Type'] || '').setFontColor('#888888');
  sh.setTabColor('#2f6fd6');
}

// Reconstruit les 3 tableaux à partir de l'onglet « Fiches ».
function actualiser() {
  const fiches = lireFiches_(feuille_().getDataRange().getValues());
  ecrireAVenir_(fiches);
  ecrireHistorique_(fiches);
  ecrireFicheClient_(fiches);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ancien = ss.getSheetByName('Agenda'); if (ancien) ss.deleteSheet(ancien);
}

// Remet les onglets dans l'ordre, sans changer l'onglet que tu regardes (menu Aerobic ou installer).
function ordonnerOnglets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ici = ss.getActiveSheet();
  [ONGLET_AVENIR, ONGLET_HISTO, ONGLET_FICHE, ONGLET, ONGLET_DEVIS].forEach((n, i) => {
    const s = ss.getSheetByName(n);
    if (s && s.getIndex() !== i + 1) { ss.setActiveSheet(s); ss.moveActiveSheet(i + 1); }
  });
  if (ici) ss.setActiveSheet(ici);
}

// Menu « Aerobic » dans le Sheet + tableaux à jour à chaque ouverture.
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Aerobic')
    .addItem('Actualiser les tableaux', 'actualiser')
    .addItem('Remettre les onglets dans l\'ordre', 'ordonnerOnglets')
    .addItem('Refaire la mise en forme', 'mettreEnForme')
    .addToUi();
  try { actualiser(); } catch (e) { console.error(e); }
}

// Quand on choisit un client dans « Fiche client », la fiche s'affiche ; quand on change un statut ou un prix, les tableaux suivent.
function onEdit(e) {
  try {
    const sh = e.range.getSheet(), nom = sh.getName();
    if (nom === ONGLET_FICHE && e.range.getA1Notation() === 'B3') {
      ecrireFicheClient_(lireFiches_(feuille_().getDataRange().getValues()), String(e.value || ''));
    } else if (nom === ONGLET) {
      const fiches = lireFiches_(sh.getDataRange().getValues());
      ecrireAVenir_(fiches); ecrireHistorique_(fiches);
    }
  } catch (err) { console.error(err); }
}
