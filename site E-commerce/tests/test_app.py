import re
import sqlite3
import tempfile
import unittest
from pathlib import Path

from app import create_app


class MarketCITestCase(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.app = create_app(
            {
                "TESTING": True,
                "SECRET_KEY": "test-key-not-for-production",
                "DATABASE": str(Path(self.temp.name) / "marketci.sqlite3"),
                "ADMIN_USERNAME": "admin-test",
                "ADMIN_PASSWORD": "secure-test-password",
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        self.temp.cleanup()

    def token(self, path="/"):
        response = self.client.get(path)
        match = re.search(rb'name="_csrf_token" value="([^"]+)"', response.data)
        if match is None:
            match = re.search(rb'name="csrf-token" content="([^"]+)"', response.data)
        self.assertIsNotNone(match)
        return match.group(1).decode()

    def login_admin(self):
        return self.client.post(
            "/admin",
            data={
                "_csrf_token": self.token("/admin"),
                "username": "admin-test",
                "password": "secure-test-password",
            },
            follow_redirects=True,
        )

    def test_home_and_product_pages_follow_marketci_mockup(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"Promotions du moment", response.data)
        self.assertIn(b"MarketCI", response.data)
        self.assertEqual(self.client.get("/produit/1").status_code, 200)
        self.assertIn(b"Ajouter au panier", self.client.get("/produit/1").data)
        self.assertEqual(self.client.get("/api/health").get_json()["payment"], "not_configured")

    def test_seller_registration_and_product_management(self):
        token = self.token("/vendeur/inscription")
        response = self.client.post(
            "/vendeur/inscription",
            data={
                "_csrf_token": token,
                "store_name": "Boutique Awa",
                "full_name": "Awa Koné",
                "email": "awa@example.ci",
                "phone": "0700000000",
                "city": "Abidjan",
                "password": "seller-test-password",
            },
        )
        self.assertEqual(response.status_code, 302)
        dashboard = self.client.get("/vendeur")
        self.assertEqual(dashboard.status_code, 200)
        self.assertIn(b"Boutique Awa", dashboard.data)

        token = self.token("/vendeur")
        added = self.client.post(
            "/vendeur",
            data={
                "_csrf_token": token,
                "name": "Panier artisanal",
                "category": "Maison & Déco",
                "price": "12000",
                "stock": "4",
                "image": "https://example.com/basket.jpg",
                "description": "Fabriqué à la main",
            },
        )
        self.assertEqual(added.status_code, 302)
        self.assertIn(b"Panier artisanal", self.client.get("/").data)

    def test_customer_account_and_private_order_history(self):
        response = self.client.post(
            "/client/inscription",
            data={
                "_csrf_token": self.token("/client/inscription"),
                "full_name": "Aminata Traoré",
                "email": "aminata@example.ci",
                "phone": "0700000000",
                "password": "customer-test-password",
            },
        )
        self.assertEqual(response.status_code, 302)
        self.assertEqual(self.client.get("/client").status_code, 200)

        response = self.client.post(
            "/api/orders",
            headers={"X-CSRF-Token": self.token("/commande")},
            json={
                "customer_name": "Aminata Traoré",
                "phone": "0700000000",
                "email": "aminata@example.ci",
                "city": "Côte d’Ivoire",
                "commune": "Abidjan",
                "address": "Cocody",
                "items": [{"product_id": 1, "quantity": 1}],
            },
        )
        self.assertEqual(response.status_code, 201)
        history = self.client.get("/client")
        self.assertIn(response.get_json()["reference"].encode(), history.data)
        self.client.post("/client/deconnexion", data={"_csrf_token": self.token("/client")})
        self.assertEqual(self.client.get("/client").status_code, 302)

    def test_checkout_persists_order_and_decreases_stock_without_payment(self):
        token = self.token("/commande")
        oversized = self.client.post(
            "/api/orders",
            headers={"X-CSRF-Token": token},
            json={
                "customer_name": "Kouassi Jean",
                "phone": "0701020304",
                "city": "Côte d’Ivoire",
                "commune": "Abidjan",
                "address": "Cocody, Angré",
                "items": [
                    {"product_id": 1, "quantity": 30},
                    {"product_id": 1, "quantity": 20},
                ],
            },
        )
        self.assertEqual(oversized.status_code, 400)
        response = self.client.post(
            "/api/orders",
            headers={"X-CSRF-Token": token},
            json={
                "customer_name": "Kouassi Jean",
                "phone": "0701020304",
                "email": "jean@example.ci",
                "city": "Côte d’Ivoire",
                "commune": "Abidjan",
                "address": "Cocody, Angré",
                "items": [{"product_id": 1, "quantity": 2}],
            },
        )
        self.assertEqual(response.status_code, 201)
        reference = response.get_json()["reference"]
        confirmation = self.client.get(f"/commande/{reference}")
        self.assertEqual(confirmation.status_code, 200)
        self.assertIn(b"aucun paiement n", confirmation.data.lower())

        with self.app.app_context():
            from app import connect_db

            db = connect_db()
            self.assertEqual(db.execute("SELECT stock FROM products WHERE id=1").fetchone()[0], 40)
            self.assertEqual(
                db.execute("SELECT payment_status FROM orders WHERE reference=?", (reference,)).fetchone()[0],
                "Paiement à configurer",
            )

    def test_admin_can_manage_store_and_csrf_is_required(self):
        self.assertEqual(self.client.post("/vendeur/deconnexion").status_code, 400)
        response = self.login_admin()
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"Gestion des produits", response.data)
        with self.client.session_transaction() as session:
            self.assertEqual(session["admin"], "admin-test")

    def test_existing_database_gets_customer_order_link_migration(self):
        legacy_path = Path(self.temp.name) / "legacy.sqlite3"
        connection = sqlite3.connect(legacy_path)
        connection.execute(
            """CREATE TABLE orders (
                id INTEGER PRIMARY KEY,
                reference TEXT NOT NULL UNIQUE,
                customer_name TEXT NOT NULL,
                phone TEXT NOT NULL,
                email TEXT NOT NULL DEFAULT '',
                city TEXT NOT NULL,
                commune TEXT NOT NULL,
                address TEXT NOT NULL,
                instructions TEXT NOT NULL DEFAULT '',
                subtotal INTEGER NOT NULL,
                delivery_fee INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'À confirmer',
                payment_status TEXT NOT NULL DEFAULT 'Paiement à configurer',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )"""
        )
        connection.close()
        migrated = create_app(
            {
                "TESTING": True,
                "SECRET_KEY": "migration-test-key",
                "DATABASE": str(legacy_path),
            }
        )
        with migrated.app_context():
            from app import connect_db

            columns = {
                row["name"] for row in connect_db().execute("PRAGMA table_info(orders)")
            }
        self.assertIn("customer_id", columns)


if __name__ == "__main__":
    unittest.main()
