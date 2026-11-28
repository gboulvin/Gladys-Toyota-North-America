# Toyota North America

Pilotez et surveillez votre Toyota depuis Gladys Assistant, avec le compte de
l'**application Toyota** (anciennement Toyota Entune / Remote Connect).

> **Pays disponibles :** États-Unis 🇺🇸 et Canada 🇨🇦 uniquement. Les
> véhicules Toyota vendus en Europe, en Asie ou ailleurs utilisent d'autres
> services Toyota et ne sont pas pris en charge par cette intégration. Les
> véhicules **Lexus** ne sont pas pris en charge.

C'est une intégration **cloud** : Gladys dialogue avec les serveurs Toyota sur
internet, jamais directement avec le véhicule.

## Prérequis

- Un compte Toyota, avec votre véhicule ajouté dans l'application Toyota.
- Un véhicule doté des services connectés (2018 ou plus récent dans la
  plupart des cas ; les véhicules Entune 2017–2019 sont aussi pris en charge).
- L'abonnement **Remote Connect** pour les verrous, le démarrage à distance,
  les feux de détresse et l'état des portes, fenêtres, coffre et capot. Sans
  lui, vous obtenez seulement le kilométrage, le niveau de carburant,
  l'autonomie et la pression des pneus.
- Gladys Assistant 5.3.0 ou plus récent.

## Configuration

1. Ouvrez l'onglet **Configuration** de l'intégration.
2. Saisissez l'**e-mail** et le **mot de passe** de votre compte Toyota,
   choisissez vos **unités** (miles/psi ou km/kPa), puis cliquez sur
   **Enregistrer**.
3. Cliquez sur **Connexion — étape 1 : envoyer un code**. Toyota vous envoie
   un code de vérification par e-mail ou SMS, comme lors d'une connexion à
   l'application Toyota.
4. Saisissez le code dans **Connexion — étape 2 : valider le code** et
   cliquez sur le bouton. Le message indique combien de véhicules ont été
   trouvés.
5. Ouvrez l'onglet **Découverte** et ajoutez vos véhicules.

La session est conservée dans le stockage de l'intégration : inutile de vous
reconnecter après un redémarrage. Si Toyota met fin à la session (mot de passe
changé, très longue inactivité), l'écran de configuration l'indique :
recommencez les étapes 3 et 4.

L'**intervalle de rafraîchissement** (10 minutes par défaut, 5 minutes
minimum) fixe la fréquence de lecture de chaque véhicule. Lire plus souvent
ne fait pas remonter le véhicule plus souvent, et Toyota limite les comptes
qui interrogent trop vite.

## Fonctionnalités de l'appareil véhicule

| Fonctionnalité                                    | Nécessite                 |
| ------------------------------------------------- | ------------------------- |
| Kilométrage, carburant, autonomie, vitesse        | —                         |
| Pression des pneus (4 pneus)                      | —                         |
| Verrouillage des portes (pilotable)               | Remote Connect            |
| Démarrage à distance (pilotable)                  | Remote Connect            |
| Feux de détresse (pilotables)                     | Remote Connect            |
| Portes ouvertes, fenêtres ouvertes, coffre, capot | Remote Connect            |
| Batterie, autonomie électrique, charge            | Hybride rechargeable / VE |

Toyota ne remonte pas l'état des feux de détresse : leur valeur est la
dernière commande envoyée depuis Gladys. Après une commande, le véhicule est
relu environ 45 secondes plus tard pour confirmer son état réel.

## Actions de l'écran de configuration

- **Connexion — étape 1 / étape 2** — voir plus haut.
- **Rafraîchir les véhicules maintenant** — demande à chaque véhicule de
  remonter un état frais, le lit, et met à jour la liste des véhicules (une
  nouvelle voiture sur le compte).
- **Se déconnecter** — supprime la session Toyota de Gladys.

## Scènes

Déclencheurs (catégorie **Intégrations** de l'éditeur de scènes) :

- **Véhicule verrouillé ou déverrouillé** — filtre sur le véhicule et le
  nouvel état. Variables : `{{triggerEvent.data.state}}` (`locked` /
  `unlocked`), `{{triggerEvent.data.vehicle}}`.
- **Moteur démarré ou arrêté à distance**.
- **Charge démarrée ou arrêtée** (hybrides rechargeables et électriques),
  avec `{{triggerEvent.data.battery_level}}`.
- **Carburant bas** / **Batterie basse** — le niveau est passé sous le seuil
  de la configuration (15 % par défaut), une fois par franchissement.

Un changement fait depuis Gladys (verrouillage par une scène, depuis le
tableau de bord…) ne déclenche pas ces déclencheurs : une scène ne peut pas
boucler.

Actions :

- **Envoyer une commande à une Toyota** — verrouiller, déverrouiller,
  démarrer ou arrêter le moteur, allumer ou éteindre les feux de détresse, ou
  rafraîchir l'état. La sortie `success` vaut `false` pour un véhicule sans
  Remote Connect.
- **Lire l'état d'une Toyota** — met l'état des verrous, portes, fenêtres,
  moteur, carburant, batterie, charge, autonomie, kilométrage et la position à
  disposition des actions suivantes (par exemple : « tous les soirs à 22 h, si
  la voiture est déverrouillée, la verrouiller et m'envoyer un message »).

## Tableau de bord

Ajoutez le widget **Véhicule Toyota** et choisissez un véhicule dans ses
réglages. Il affiche le niveau de carburant ou de batterie, l'autonomie et le
kilométrage (en direct), l'état des verrous, portes, fenêtres, moteur et
charge, l'heure du dernier relevé, et des boutons pour verrouiller ou
déverrouiller, démarrer ou arrêter le moteur (avec confirmation) et ouvrir la
position du véhicule sur une carte.

## Dépannage

- **« Toyota a refusé l'e-mail, le mot de passe ou le code »** — vérifiez vos
  identifiants dans l'application Toyota, enregistrez-les à nouveau, puis
  refaites les deux étapes de connexion. Un code n'est valable que quelques
  minutes.
- **Aucun véhicule trouvé** — le véhicule doit être ajouté au compte dans
  l'application Toyota. Les véhicules antérieurs à 2017 n'ont pas de services
  connectés.
- **Les verrous et les portes ne se mettent jamais à jour** — l'abonnement
  Remote Connect est nécessaire ; l'essai fourni avec le véhicule a pu
  expirer.
- **Les valeurs sont anciennes** — un véhicule garé ne remonte ses données
  qu'à son réveil. Utilisez **Rafraîchir les véhicules maintenant** pour lui
  demander un état frais.
- Consultez les logs de l'intégration (Intégrations → Toyota North America →
  Logs). Les mots de passe, codes et jetons n'y sont jamais écrits.
