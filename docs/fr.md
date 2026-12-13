# DasWetter

Les prévisions météo de [DasWetter.com](https://www.daswetter.com) dans Gladys : la météo actuelle, les prochaines heures et les 5 prochains jours. DasWetter devient le fournisseur météo de Gladys : le widget météo du tableau de bord, l'assistant et les scènes météo utilisent ses prévisions.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **DasWetter** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Obtenir une clé d'API

DasWetter.com appartient à Meteored, dont l'API fournit les prévisions.

1. Créez un compte gratuit sur le [tableau de bord Meteored](https://dashboard.meteored.com/de/login).
2. Activez l'API et copiez la clé d'API affichée.

L'offre gratuite permet 50 requêtes par jour (dont 20 recherches de lieu), 10 lieux par mois, 5 jours de prévisions quotidiennes et 24 heures de prévisions horaires. L'intégration garde les prévisions en cache et retient le lieu trouvé : avec les réglages par défaut, elle fait environ 32 requêtes par jour.

## Configuration

Dans l'onglet **Configuration** de l'intégration :

- **Clé d'API** : la clé du tableau de bord Meteored.
- **Ville** : le lieu des prévisions, par exemple `Strasbourg`.
- **Code postal** (facultatif) : affine la recherche.
- **Région ou pays** (facultatif) : départage plusieurs lieux de même nom ou de même code postal, par exemple `Alsace` ou `France`.
- **Intervalle de rafraîchissement** : minutes entre deux téléchargements des prévisions horaires (60 par défaut, 30 minimum). Les prévisions quotidiennes sont téléchargées trois fois moins souvent.
- **Horizon des alertes** et **seuil de probabilité de pluie** : règlent le déclencheur « Météo prévue » (voir plus bas).

Enregistrez, puis cliquez sur **Tester la connexion** : le message affiche le lieu trouvé, la météo actuelle et le nombre de requêtes du jour. Si le lieu n'est pas le bon, précisez le code postal ou la région.

DasWetter prévoit pour un lieu nommé : les coordonnées de vos maisons dans Gladys ne sont pas utilisées, toutes reçoivent les prévisions du lieu configuré.

## Scènes et tableaux de bord

- **Déclencheur « Météo prévue (DasWetter) »** : se déclenche quand de la pluie, de la neige, un orage ou du gel est prévu dans les prochaines heures (l'horizon des alertes, 3 heures par défaut). Filtrez sur la météo voulue. Variables disponibles : la météo (`rain`, `snow`, `thunderstorm`, `frost`), l'heure prévue, le délai en heures, la probabilité de précipitations, la température, les précipitations et le lieu. Un seul événement est envoyé quand la météo apparaît dans l'horizon, pas à chaque vérification ; après un redémarrage, la première vérification ne déclenche rien.
- **Action « Obtenir les prévisions DasWetter »** : les prévisions d'un jour (aujourd'hui à dans 4 jours) pour les actions suivantes de la scène : condition, description, températures minimale et maximale (°C), précipitations (mm), probabilité de précipitations (%), vent et rafales (km/h), indice UV, lieu. Par exemple : ne pas arroser si la probabilité de pluie du jour dépasse 60 %.
- **Action « Rafraîchir les prévisions DasWetter »** : télécharge les prévisions tout de suite (au plus une fois toutes les 5 minutes).
- **Widget « Prévisions DasWetter »** : la température, la probabilité de pluie du jour et le vent actuels, la courbe des prochaines heures, les 5 prochains jours, un bouton **Actualiser** et un lien vers la page DasWetter.com du lieu.

Le widget météo de Gladys et les actions et déclencheurs météo de Gladys utilisent aussi DasWetter dès que l'intégration est installée.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-daswetter/issues).
