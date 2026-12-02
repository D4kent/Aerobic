# Aerobic Collective

Site vitrine d'Aerobic Collective (Nem & Vivien, DJ's pour mariages, soirées et lieux) avec un **dossier client** en ligne.

- `index.html` : la page d'accueil DJ (collectif, styles, soirées, lieux & pros, booking)
- `mariage.html` : la page dédiée aux mariages (formules, déroulé) + le dossier client (`mariage.html#dossier`)
- `app.js` : la logique du formulaire (brouillon automatique, envoi)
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
Le site est en ligne au bout d'une minute à l'adresse indiquée (du type `https://d4kent.github.io/Aerobic/`).
Liens à donner :
- page mariage : `https://d4kent.github.io/Aerobic/mariage.html`
- demande de devis : `https://d4kent.github.io/Aerobic/mariage.html#devis`
- dossier client direct : `https://d4kent.github.io/Aerobic/mariage.html#dossier`

### Mise en forme du Sheet
Dans Apps Script, ▶ Exécuter `mettreEnForme` (déjà lancé par `installer`) : en-têtes, couleurs de statut, colonnes repliables, onglet *Agenda* des prochaines dates. Sans risque pour les données, relançable à tout moment.

### 4. Importer l'historique (optionnel)
Le fichier `Aerobic_historique_fiches.csv` (envoyé à part, **jamais dans ce dépôt public**) contient les 29 fiches 2019-2025.
Dans le Sheet : onglet *Fiches* > **Fichier > Importer > Importer** le CSV > **Ajouter à la feuille actuelle**, puis relancer `mettreEnForme`.

## Si tu modifies le script Google
Après une modification de `Code.gs` : **Déployer > Gérer les déploiements > ✏️ > Version : Nouvelle version > Déployer**. L'URL reste la même.

## Confidentialité
Ce dépôt est public : n'y mets jamais de fiches clients (noms, téléphones, mails). Elles vivent uniquement dans ton Google Sheet.
