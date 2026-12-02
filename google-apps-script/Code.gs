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
    sheet.appendRow(COLONNES.map(([, get]) => {
      const v = get(f);
      return v == null ? '' : v;
    }));
    notifier_(f);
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
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(colonnes.map(([titre]) => titre));
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, colonnes.length).setFontWeight('bold').setBackground('#ff4fa8').setFontColor('#ffffff');
    sheet.getRange('A:A').setNumberFormat('dd/mm/yyyy hh:mm');
  }
  return sheet;
}

function notifier_(f) {
  const nom = f.titre || f.contact.noms || 'Sans nom';
  const quand = f.date ? Utilities.formatDate(new Date(f.date + 'T12:00:00'), 'Europe/Paris', 'dd/MM/yyyy') : 'date à fixer';
  const sujet = 'Nouvelle fiche client : ' + nom + ' (' + quand + ')';
  const corps = (f.texte || JSON.stringify(f, null, 2)) +
    '\n\n---\nToutes les fiches : ' + SpreadsheetApp.getActiveSpreadsheet().getUrl();
  const opts = {};
  if (f.contact.mail && /@/.test(f.contact.mail)) opts.replyTo = f.contact.mail; // « Répondre » écrit directement au client
  MailApp.sendEmail(MAIL_NOTIF, sujet, corps, opts);
}

function reponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// À lancer une fois à la main (bouton ▶ Exécuter) pour donner les autorisations et créer les en-têtes.
function installer() {
  feuille_();
  onglet_(ONGLET_DEVIS, COLONNES_DEVIS);
  MailApp.getRemainingDailyQuota();
}
