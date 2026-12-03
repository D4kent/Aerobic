# Aerobic

Site vitrine d'Aerobic (DJ, son et lumière pour mariages, soirées et lieux ; vidéaste partenaire sur demande) avec un **dossier client** en ligne.

- `index.html` : la page d'accueil DJ (Aerobic, styles, sets, lieux & pros, booking)
- `mariage.html` : la page dédiée aux mariages (sets, lieux, déroulé) + la demande de devis (`mariage.html#devis`) et le dossier client (`mariage.html#dossier`)
- `style.css` : la feuille de style commune aux pages (après une modif, change le `?v=` dans les deux pages pour vider le cache)
- `app.js` : formulaires (brouillon automatique, envoi), lecteur de sets (un seul lecteur qui continue de jouer quand on change de page, mini-lecteur dans la barre du haut, écran verrouillé), changement de page sans rechargement entre l'accueil et la page mariage, animations
- `sets.js` : **la liste de vos enregistrements DJ** (exemples en commentaire dedans)
- `fonts/` : les polices (Archivo, Mr Dafoe) hébergées sur le site, sans passer par Google Fonts
- `404.html`, `robots.txt`, `sitemap.xml` : page d'erreur et référencement
- `config.js` : **l'adresse du script Google** qui reçoit les fiches
- `img/` : visuels et vidéo
- `google-apps-script/Code.gs` : le script à coller dans Google Sheets

## Où arrivent les demandes ?

Deux formulaires sur la page mariage, deux onglets dans le même Google Sheet :
- **Demander un devis** (`mariage.html#devis`) → onglet *Devis* + mail « Demande de devis »
- **Dossier client** (`mariage.html#dossier`) → onglet *Fiches* + mail « Nouvelle fiche client »

### Dossier client

Chaque fiche envoyée :
1. ajoute **une ligne** dans le Google Sheet « Aerobic – Fiches clients » (onglet *Fiches*) ;
2. t'envoie **un mail** à Aerobicollective@gmail.com avec toute la fiche. Le bouton « Répondre » écrit directement au client.

Les colonnes *Statut*, *Prix*, *Acompte* et *Notes internes* sont là pour ton suivi : le client ne les voit jamais.

## Mise en route (une seule fois, environ 10 minutes)

### 1. Le Google Sheet
1. Sur Google Drive (compte Aerobicollective@gmail.com), crée un Google Sheet nommé **Aerobic – Fiches clients**.
2. Menu **Extensions > Apps Script**.
3. Efface tout, colle le contenu de `google-apps-script/Code.gs`, puis **Enregistrer**.
4. Choisis la fonction `installer` en haut et clique **Exécuter** : Google demande les autorisations (accès au Sheet et envoi de mails), accepte. Les onglets *Fiches* et *Devis* et leurs en-têtes sont créés.
5. **Déployer > Nouveau déploiement** > type **Application Web** :
   - Exécuter en tant que : **Moi**
   - Qui a accès : **Tout le monde**
6. Copie l'**URL de l'application Web** (elle finit par `/exec`).

### 2. Brancher le site
Dans `config.js`, colle l'URL entre les guillemets de `SCRIPT_URL`, puis enregistre (commit).

Tant que `SCRIPT_URL` est vide, le formulaire marche quand même : le client copie sa fiche et te l'envoie par mail.

### 3. Mettre le site en ligne (GitHub Pages)
Dans le dépôt GitHub : **Settings > Pages > Source : Deploy from a branch**, branche `main`, dossier `/ (root)`, **Save**.
Le site est en ligne au bout d'une minute à l'adresse indiquée (du type `https://aerobic-collective.fr/`).
Liens à donner :
- page mariage : `https://aerobic-collective.fr/mariage.html`
- demande de devis : `https://aerobic-collective.fr/mariage.html#devis`
- dossier client direct : `https://aerobic-collective.fr/mariage.html#dossier`

### Mise en forme du Sheet
Dans Apps Script, ▶ Exécuter `mettreEnForme` (déjà lancé par `installer`) : en-têtes, couleurs de statut, colonnes repliables, onglet *Agenda* des prochaines dates. Sans risque pour les données, relançable à tout moment.

### 4. Importer l'historique (optionnel)
Le fichier `Aerobic_historique_fiches.csv` (envoyé à part, **jamais dans ce dépôt public**) contient les 29 fiches 2019-2025.
Dans le Sheet : onglet *Fiches* > **Fichier > Importer > Importer** le CSV > **Ajouter à la feuille actuelle**, puis relancer `mettreEnForme`.

## Si tu modifies le script Google
Après une modification de `Code.gs` : **Déployer > Gérer les déploiements > ✏️ > Version : Nouvelle version > Déployer**. L'URL reste la même.

## Sécurité
- Le script Google n'accepte que les champs connus du formulaire, coupe les textes trop longs et neutralise les formules (`=`, `+`, `-`, `@`) avant d'écrire dans le Sheet.
- Anti-spam : champ piège invisible (`site_web`) + limite de 20 envois par heure (3 par adresse mail).
- Le site déclare une politique de sécurité (CSP) : seuls le script Google, Mixcloud et SoundCloud sont autorisés.

## Confidentialité
Ce dépôt est public : n'y mets jamais de fiches clients (noms, téléphones, mails). Elles vivent uniquement dans ton Google Sheet.

## Espace client (retrouver et modifier sa fiche)
- Dans le dossier client, le couple tape son e-mail : s'il correspond à une fiche, il reçoit un lien valable 30 minutes.
- Le lien rouvre la fiche pré-remplie, sur n'importe quel appareil. Une fois renvoyée, la même ligne du Sheet est mise à jour
  (Statut, Prix, Acompte et Notes internes ne bougent pas), un nouveau PDF est créé et tu reçois « Fiche modifiée par le client ».
- La fiche complète est gardée dans les colonnes masquées « ID » et « Données » de l'onglet Fiches. Les fiches importées de l'historique n'en ont pas.

## Fichiers et photos joints
- Dans le dossier client, le couple peut joindre jusqu'à 10 fichiers (photos, PDF, Word, texte, audio ; 10 Mo max chacun).
- Ils sont envoyés tout de suite dans ton Google Drive (dossier « Aerobic – Fichiers clients / En attente »), puis rangés dans un dossier au nom de la fiche à l'envoi.
- Les liens apparaissent dans la colonne « Fichiers » du Sheet et dans ton mail de notification. Rien n'est public.
- Les fichiers restés dans « En attente » viennent de fiches jamais envoyées : tu peux les supprimer de temps en temps.

## Bannière vidéo
- `img/header.mp4` (ordinateur) et `img/header-mobile.mp4` (téléphone, plus léger) : le navigateur choisit tout seul selon la largeur de l'écran.

## Direction artistique

- Depuis le 3 décembre 2026 : « pochette de disque moderniste » (papier crème, aplats bleu outremer, jaune et orange). Typos : Anybody (titres) et Hanken Grotesk (texte), dans `fonts/`. Les styles sont à la fin de `style.css`.
- Version précédente « programme imprimé » : branche `version-programme`.
- Avant : « programme imprimé » (papier crème, encre noire, rose fluo et bordeaux). Typos : Redaction (titres), Schibsted Grotesk (texte), Martian Mono (infos pratiques), toutes hébergées dans `fonts/`.
- L'ancienne version (néon, fond étoilé) est gardée telle quelle sur la branche `version-neon` : pour y revenir, il suffit de remettre cette branche sur `main`.
