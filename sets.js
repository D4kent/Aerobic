// Nos DJ sets — ajoute un set = ajoute un bloc { ... } dans la liste ci-dessous.
//
// 3 possibilités :
//   1) Un fichier MP3 déposé dans le dossier « sets/ » du dépôt (moins de 100 Mo) :
//      { titre: "Disco à la guinguette", lieu: "Chez Alriq", date: "2024-07-01", duree: "1h32", type: "mp3", src: "sets/alriq-2024.mp3" },
//   2) Un mix sur Mixcloud (copie l'adresse de la page du mix) :
//      { titre: "Warm-up mariage", lieu: "Château Sentout", date: "2023-05-27", type: "mixcloud", url: "https://www.mixcloud.com/aerobic/warm-up/" },
//   3) Un son sur SoundCloud :
//      { titre: "Fin de soirée", type: "soundcloud", url: "https://soundcloud.com/aerobic/fin-de-soiree" },
//
//   Un long set peut être découpé en plusieurs fichiers (moins de 100 Mo chacun) : ils s'enchaînent sans coupure
//   et la barre de lecture couvre tout le set. d = durée de chaque partie en secondes.
//      { titre: "...", type: "mp3", parties: [ { src: "sets/x-1.m4a", d: 3468 }, { src: "sets/x-2.m4a", d: 1484 } ] },
//
// Les sets s'affichent dans l'ordre de la liste (mets le plus récent en premier).
window.AEROBIC_SETS = [
  { titre: "DJ set House", lieu: "Darwin, Bordeaux", duree: "3h18", type: "mp3",
    parties: [ { src: "sets/darwin-1.m4a", d: 3468.054 }, { src: "sets/darwin-2.m4a", d: 3468.054 }, { src: "sets/darwin-3.m4a", d: 3468.054 }, { src: "sets/darwin-4.m4a", d: 1484.164 } ] },
  { titre: "Mariage", lieu: "Château de Puyrigaud, Léoville", duree: "2h55", type: "mp3", page: "mariage",
    parties: [ { src: "sets/puyrigaud-1.m4a", d: 3499.575 }, { src: "sets/puyrigaud-2.m4a", d: 3499.575 }, { src: "sets/puyrigaud-3.m4a", d: 3499.575 } ] },
  { titre: "Aerobic + DJ Moule", lieu: "Darwin, Bordeaux", duree: "4h50", type: "mp3",
    parties: [ { src: "sets/djmoule-1.m4a", d: 3480.021 }, { src: "sets/djmoule-2.m4a", d: 3479.998 }, { src: "sets/djmoule-3.m4a", d: 3479.998 }, { src: "sets/djmoule-4.m4a", d: 3479.998 }, { src: "sets/djmoule-5.m4a", d: 3484.107 } ] },
  { titre: "DJ set Nu Disco / House", lieu: "Les Furies Bergères", duree: "2h26", type: "mp3",
    parties: [ { src: "sets/furies-1.m4a", d: 3480 }, { src: "sets/furies-2.m4a", d: 3480 }, { src: "sets/furies-3.m4a", d: 1804.869 } ] },
];
