@.claude/conventions.md

# idee — notes pour Claude Code

Éditeur de notes (https://idee-neon.vercel.app/). App Next.js / React /
TypeScript / Tailwind (`app/app/App.tsx` + composants dans
`app/app/components/`), styles globaux dans `app/globals.css`. Catégorie :
**primaire**. Cible : mobile et bureau.

## Parité visuelle avec Source (IMPORTANT)

idee et `supershivas/source` doivent avoir **exactement la même sidebar**
(espacements, dividers, tailles d'icônes, hauteurs de bouton, etc.) — seul le
contenu/la fonction change. Si tu modifies un style de sidebar ici
(`App.tsx`, `SearchBar.tsx`, etc.), vérifie toujours son équivalent dans
source et applique le même changement des deux côtés dans la même session.
Ne jamais laisser les deux diverger.

La sidebar est "toujours sombre" indépendamment du thème clair/sombre de
l'app — les variables `--sidebar-*` dans `globals.css` doivent rester
identiques entre les blocs Light et Dark de `:root`.

## Design tokens

Source de vérité canonique : `supershivas/design-system` (`design-tokens.json`).
Toute valeur partagée (couleurs sidebar, radii, fonts, dimensions
search/kbd/header/divider) doit être modifiée **là-bas en premier**, puis
synchronisée ici par `scripts/sync-design-system.sh` (lancé automatiquement
au début de chaque session, avec `app/mobile.css`), puis reportée dans
`app/globals.css` / les classNames-styles inline qui la consomment. Ne jamais
modifier une valeur partagée uniquement ici sans la reporter dans
design-system et dans source.

## Versioning

Conforme aux conventions : `public/version.json` est la seule source de
vérité, `public/CHANGELOG.md` l'historique. `next.config.js` les lit au build
et expose `NEXT_PUBLIC_APP_VERSION` et `NEXT_PUBLIC_APP_CHANGELOG` (5
dernières versions, affichées dans Réglages par `Changelog.tsx`). La date
affichée à côté de la version reste celle du commit courant, lue au build.

**Toujours rappeler le numéro de version** dans la réponse à l'utilisateur,
à chaque fois qu'un changement est livré.

Mise à jour : `PwaUpdater` compare l'identifiant de build servi par
`/api/build-id` (au retour au premier plan et toutes les 5 minutes) et
recharge dès qu'aucune saisie n'est en cours ; `VersionToast` annonce ensuite
« Mis à jour en vX.Y.Z ».

## Pièges

- `TableControls.tsx` rend ses contrôles dans une racine React séparée
  (`createRoot`) : `onMouseEnter`/`onMouseLeave` n'y partent pas quand la
  souris arrive depuis l'éditeur. Suivre le survol par un `mousemove` natif
  sur `document`.
- Ne pas rendre le focus à l'éditeur sur une sélection de cellules
  (`CellSelection`) : le navigateur la remplace par une sélection de texte et
  la barre de mise en forme flottante apparaît.

- Les survols CSS vont sous `@media (hover: hover)` (Tailwind :
  `hoverOnlyWhenSupported`), et toute surcouche modale porte
  `role="dialog"` : `PwaUpdater` s'en sert pour ne pas recharger pendant
  qu'elle est ouverte.
- `useIsMobile` vaut `false` au premier rendu : ce qui se fige à la création
  (extensions de l'éditeur) doit être remonté quand il bascule (clé de
  l'`Editor`).

- Ne jamais monter/démonter le `BubbleMenu` (barre de style) sous condition,
  ni insérer un élément juste avant lui : tippy déplace son nœud dans `body`
  et React plante (`removeChild`/`insertBefore`). Le masquer par `shouldShow`
  ou le régler par `tippyOptions` (z-index 49, sous les fenêtres z-50).

- Le rôle `anon` ne lit de `pages` qu'une liste explicite de colonnes
  (migration `0004_portals.sql`), pour garder `portal_config` privé. Une
  colonne nouvelle n'est donc pas lisible par la page partagée tant qu'elle
  n'est pas ajoutée à ce `grant select (...)`. Jamais de `select('*')` côté
  anonyme (`app/share/`, `app/api/`).

## Typographie

Espace insécable après « et avant » : ; ! ? (`lib/typography.ts`) : à la frappe et au
collage par l'extension `FrenchSpacing`, à l'affichage par
`protectFrenchSpaces`. Ouvrir une note ne la réenregistre pas : la base n'est
corrigée qu'à la modification suivante.
Safari coupe quand même sur une espace insécable dans une zone modifiable, sauf
avec `-webkit-nbsp-mode: normal` (`globals.css`) : ne pas retirer cette règle.

## Portails

Une page de type `portal` affiche, sous son texte (l'introduction), des
sections de cartes calculées à partir des tags (`lib/portal.ts`,
`components/portal/`). Le calcul se fait sur les pages en mémoire, jamais
par requête. Sa configuration est `pages.portal_config` (jsonb, champ
`version`) : toujours la lire par `normalizePortalConfig`. Renommer un tag
passe par `lib/tagOps.ts`, qui met aussi à jour les configurations de
portail. Les pages taguées `portail` (anciens portails manuels) sont exclues
des sections.

## Ouverture

Trois relais qui doivent rester identiques au pixel : image de démarrage iOS
(`public/splash/`, générée par `scripts/make-splash.py`), puis `AppSplash`
(fond `--accent`, disque blanc de 96 px au centre, sans animation d'entrée),
puis l'iris. Si l'accent ou la taille du disque change, régénérer les images.
Dans l'app installée, iOS démarre la vue web plus courte que l'écran puis
l'agrandit : `AppSplash` se cale donc sur la hauteur de l'écran (`--splash-h`,
posée par le script du `<head>`), jamais sur la fenêtre. Pendant ce
changement de taille, le calque rouge laisse deux images le bas à découvert :
l'app reste donc en `visibility: hidden` jusqu'à l'iris (`globals.css`). Les images de
démarrage ne sont lues qu'à l'ajout à l'écran d'accueil : après les avoir
changées, supprimer l'icône et la rajouter.
L'accueil s'affiche depuis le dernier `/app` reçu (`SHELL_CACHE` dans
`public/sw.js`), puis `syncFromServer` (`App.tsx`) relit les métadonnées :
`initialPages` peut donc être périmé. Aucune écriture automatique ne doit partir
avant `synced`, et le texte des notes ne vient du cache que si le réseau échoue.
Aucune feuille de style externe dans le `<head>` : elle retarderait le premier
affichage (polices servies depuis `public/fonts/`, `app/fonts.css`).

## Hébergement

Les fonctions Vercel tournent à Dublin (`vercel.json`, `dub1`), la région de
la base Supabase (`eu-west-1`). Ne pas retirer ce réglage : par défaut, Vercel
les place à Washington et chaque ouverture traverse l'Atlantique plusieurs
fois (3 à 4 s). Si la base change de région, changer les deux.

## Icônes

Règle du design system : icônes Tabler au trait uniquement. La police n'est
pas chargée depuis jsDelivr (865 Ko) : `app/tabler-icons.css` et
`public/fonts/tabler-icons-subset.woff2` (~19 Ko) n'en gardent que les icônes
employées. **Après l'ajout d'une icône, relancer
`python3 scripts/subset-icons.py`** (`pip install fonttools brotli`), sinon
elle s'affiche vide. Restent en
emoji parce que ce sont des contenus, pas de l'interface : l'icône d'une
page (choisie par l'utilisateur, `📄` par défaut), les modèles de page, les
callouts et les réactions de la page partagée.

## Exceptions aux conventions

Aucune.
