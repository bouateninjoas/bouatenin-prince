# MarketCI

MarketCI est une marketplace pour la Côte d’Ivoire. La maquette est reprise avec son interface sombre et orange, ses catégories, ses promotions, son catalogue, son panier, la livraison, l’espace vendeur et le tableau de bord administrateur.

## Lancer le site sous Windows

Depuis le dossier `site E-commerce` :

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
$env:MARKETCI_SECRET_KEY = (& python -c "import secrets; print(secrets.token_urlsafe(32))").Trim()
python app.py
```

Ouvrir ensuite http://127.0.0.1:5000. La base SQLite est créée dans `instance\marketci.sqlite3`. Pour les déploiements, fournir `MARKETCI_SECRET_KEY` (32 caractères minimum), `MARKETCI_ENV=production`, `MARKETCI_ADMIN_USERNAME`, `MARKETCI_ADMIN_PASSWORD` (16 caractères minimum) et un stockage persistant. En développement local uniquement, si aucun compte administrateur n’est préconfiguré, le premier visiteur de `/admin` peut effectuer la configuration initiale.

## Parcours disponibles

- **Acheteur :** créer un compte client, retrouver son historique, filtrer le catalogue, consulter les fiches produits, ajouter ou retirer des articles du panier et enregistrer une commande avec son adresse. L’achat invité est aussi possible.
- **Vendeur :** créer un compte dans **Vendre sur MarketCI**, ajouter des produits, mettre à jour le stock et suivre les commandes et leur livraison.
- **Administration :** gérer les comptes vendeurs, publier ou masquer les produits et modifier le statut des commandes depuis `/admin`.
- **Aide :** le bouton « Aide » explique les étapes pour acheter, vendre et livrer. Le paiement CinetPay n’est volontairement pas intégré : les commandes sont enregistrées mais aucun paiement n’est effectué.

Les images de démonstration sont servies par Unsplash. Les frais de livraison affichés (2 000 FCFA) sont une valeur à adapter avant toute utilisation réelle.

## Vérification

```powershell
python -m unittest discover -s tests -v
```
