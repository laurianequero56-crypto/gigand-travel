# Gigand Travel

Carnet de voyage pour deux : organisation, étoiles de prière, missions et souvenirs.
Application web installable sur iPhone (PWA), fonctionnant hors ligne, **sans serveur ni abonnement**.

## Où sont les données ?

Uniquement sur chaque iPhone (stockage interne de l'application). Ce dépôt ne contient
**que le code**, aucune donnée personnelle. Les deux iPhone ne se synchronisent pas
automatiquement : on échange un fichier (Mon profil → « Envoyer à l'autre iPhone »,
puis « Importer et fusionner » sur l'autre).

## Structure

- `src/db.ts` : modèle de données local (IndexedDB / Dexie)
- `src/sync.ts` : export, import, fusion (la modification la plus récente gagne), restauration
- `src/prayer.ts` : horaires de prière calculés localement (bibliothèque libre `adhan`)
- `src/game.ts` : missions, badges, niveaux (tout est calculé à partir d'actions réelles)
- `src/outputs.ts` : affiche, page de passeport et magazine PDF générés sur l'appareil
- `src/services.ts` : météo, recherche de lieux (avec consentement) et rappels .ics
- `src/screens/` : les cinq rubriques
- `docs/` : version compilée publiée par GitHub Pages

## Développer

```
npm install
npm run dev     # aperçu local
npm test        # tests de la logique
npm run build   # compile dans dist/
```
