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
  ['Date du mariage', d => d.date || ''],
  ['Noms', d => d.noms],
  ['Téléphone', d => d.tel],
  ['E-mail', d => d.mail],
  ['Lieu et adresse', d => d.lieu],
  ['Horaires dancefloor', d => d.horairesDancefloor],
  ...PRESTAS.map(p => [p, d => (d.prestations || []).includes(p) ? 'Oui' : '']),
  ['Message', d => d.message],
  ['Prix proposé (€)', d => ''],
  ['Notes internes', d => ''],
];

const GENRES = ['Folk', 'Rock', 'Disco', 'Electro', "80's", "90's", "2000's", 'Musique du monde', 'Soul / Jazz / Blues', 'Inclassables'];

// Une colonne par info. [titre de colonne, fonction qui va chercher la valeur dans la fiche]
const COLONNES = [
  ['Reçue le', f => new Date()],
  ['Statut', f => 'Demande'],
  ['Date événement', f => f.date || ''],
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
  ['Entrée des mariés', f => f.musique.entree],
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
];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const f = JSON.parse(e.postData.contents);
    if (f.kind === 'devis') {
      onglet_(ONGLET_DEVIS, COLONNES_DEVIS).appendRow(COLONNES_DEVIS.map(([, get]) => { const v = get(f); return v == null ? '' : v; }));
      const opts = {};
      if (f.mail && /@/.test(f.mail)) opts.replyTo = f.mail;
      MailApp.sendEmail(MAIL_NOTIF, 'Demande de devis : ' + (f.noms || 'Sans nom'), (f.texte || JSON.stringify(f, null, 2)) + '\n\n---\nToutes les demandes : ' + SpreadsheetApp.getActiveSpreadsheet().getUrl(), opts);
      return reponse_({ ok: true });
    }
    f.contact = f.contact || {}; f.temoin = f.temoin || {}; f.musique = f.musique || {};
    const sheet = feuille_();
    const html = ficheHtml_(f);
    const pdf = fichePdf_(f, html);           // crée la fiche PDF et la range dans le Drive
    sheet.appendRow(COLONNES.map(([, get]) => {
      const v = get(f);
      return v == null ? '' : v;
    }));
    notifier_(f, html, pdf);
    return reponse_({ ok: true });
  } catch (err) {
    return reponse_({ ok: false, erreur: String(err) });
  } finally {
    lock.releaseLock();
  }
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
  const entete = sheet.getRange(1, 1, 1, titres.length);
  if (entete.getValues()[0].join('|') !== titres.join('|')) {
    entete.setValues([titres]);
    sheet.setFrozenRows(1);
    entete.setFontWeight('bold').setBackground('#ff4fa8').setFontColor('#ffffff');
    sheet.getRange('A:A').setNumberFormat('dd/mm/yyyy hh:mm');
  }
  return sheet;
}

function notifier_(f, html, pdf) {
  const nom = f.titre || f.contact.noms || 'Sans nom';
  const sujet = 'Nouvelle fiche client : ' + nom + ' (' + dateCourte_(f.date) + ')';
  const lienSheet = SpreadsheetApp.getActiveSpreadsheet().getUrl();
  const opts = {
    htmlBody: html + '<p style="font:13px Arial,sans-serif;color:#777;margin:18px 0 0">Toutes les fiches : <a href="' + lienSheet + '">ouvrir le Google Sheet</a>' +
      (pdf ? ' · <a href="' + pdf.getUrl() + '">la fiche PDF dans le Drive</a>' : '') + '</p>',
    attachments: pdf ? [pdf.getBlob()] : [],
    name: 'Site Aerobic Collective',
  };
  if (f.contact.mail && /@/.test(f.contact.mail)) opts.replyTo = f.contact.mail; // « Répondre » écrit directement au client
  MailApp.sendEmail(MAIL_NOTIF, sujet, f.texte || nom, opts);
}

/* ---------- La fiche mise en page (même structure que la fiche Excel) ---------- */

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
      ligne(mariage ? 'Contact mariés' : 'Contact', c.noms) + ligne('Téléphone', c.tel) + ligne('E-mail', c.mail) + ligne('Adresse postale', c.adresse) +
      ligne('Contact orga', t.nom) + ligne('Tél. orga', t.tel) + ligne('Mail orga', t.mail) +
      ligne('Date', dateLongue_(f.date)) + ligne('Lieu', [f.lieu, f.lieuAdresse].filter(String).join('\n')) +
      ligne('Nombre de personnes', f.nbPersonnes) + ligne("Tranche d'âge", f.ages) + ligne('Horaires', f.horaires) +
      ligne('Prestations', f.formule) + ligne('Moyen de paiement', f.paiement) + ligne('Logistique', f.logistique)) +
    bloc('Musique',
      ligne('Entrée des mariés', m.entree) + ligne('Ouverture du bal', m.bal) + ligne('Entrée du gâteau', m.gateau) +
      ligne('Les incontournables', m.incontournables) + ligne('Les interdits', m.interdits) + genres) +
    (f.feuilleRoute ? bloc('Feuille de route', '<tr><td style="padding:10px 12px;line-height:1.6">' + esc_(f.feuilleRoute) + '</td></tr>') : '') +
    (f.remarques ? bloc('Infos supplémentaires ou remarques', '<tr><td style="padding:10px 12px;line-height:1.6">' + esc_(f.remarques) + '</td></tr>') : '') +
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

// Pour tester la mise en page sans passer par le site : ▶ Exécuter « testerFiche ».
function testerFiche() {
  const f = {
    type: 'Mariage', titre: 'Test – Camille & Léo', date: '2027-06-12', formule: 'Location matériel, Dancefloor',
    contact: { noms: 'Camille Martin & Léo Durand', tel: '06 00 00 00 00', mail: MAIL_NOTIF, adresse: '1 rue du Test, 16000 Angoulême' },
    temoin: { nom: 'Julie (témoin)', tel: '06 11 11 11 11' },
    lieu: 'Château de Test', horaires: '16h - 04h', nbPersonnes: '120', ages: '25-60 ans', paiement: 'Virement',
    musique: { entree: 'Uptown Funk – Mark Ronson', bal: "Isn't She Lovely – Stevie Wonder", incontournables: 'September – Earth, Wind & Fire\nLe Freak – Chic',
      interdits: 'Les lacs du Connemara', genres: [{ g: 'Disco', txt: 'Chic, Donna Summer' }, { g: "80's", txt: 'Wham!, Queen' }] },
    feuilleRoute: '16h00 : cérémonie laïque\n17h30 : cocktail\n20h30 : dîner\n23h30 : gâteau puis dancefloor',
    remarques: 'Fiche de test : tu peux supprimer la ligne et le PDF.',
  };
  f.texte = 'Fiche de test';
  const html = ficheHtml_(f);
  const pdf = fichePdf_(f, html);
  feuille_().appendRow(COLONNES.map(([, get]) => { const v = get(f); return v == null ? '' : v; }));
  notifier_(f, html, pdf);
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
}
