import os
import re
import secrets
import sqlite3
from decimal import Decimal, ROUND_HALF_UP
from functools import wraps
from pathlib import Path

from flask import (
    Flask,
    abort,
    current_app,
    flash,
    g,
    jsonify,
    redirect,
    render_template,
    request,
    send_from_directory,
    session,
    url_for,
)
from jinja2 import ChoiceLoader, FileSystemLoader
from werkzeug.security import check_password_hash, generate_password_hash


ROOT = Path(__file__).resolve().parent

COMMISSION_RATE = Decimal("0.05")
DELIVERY_FEE = 2000

CATEGORIES = [
    ("Téléphones & Accessoires", "▣"),
    ("Informatique & Tech", "▱"),
    ("Maison & Déco", "⌂"),
    ("Mode & Beauté", "♧"),
    ("Sport & Loisirs", "◉"),
    ("Électronique", "⌁"),
    ("Jouets & Jeux", "♧"),
    ("Santé & Bien-être", "✚"),
    ("Automobile", "▰"),
    ("Autres catégories", "✦"),
]

PRODUCTS = [
    ("Écouteurs sans fil Pro", CATEGORIES[5][0], 29990, 49990,
     "photo-1606220945770-b5b6c2c55bf1", 42,
     "Un son immersif et une autonomie longue durée."),
    ("Smartphone 128Go", CATEGORIES[0][0], 139990, 199990,
     "photo-1511707171634-5f897ff02aa9", 30,
     "Un smartphone rapide, élégant et prêt pour le quotidien."),
    ("Montre connectée", CATEGORIES[1][0], 59990, 84990,
     "photo-1523275335684-37898b6baf30", 25,
     "Suivez votre activité et restez connecté toute la journée."),
    ("Baskets Nike", CATEGORIES[3][0], 58990, 89990,
     "photo-1542291026-7eec264c27ff", 35,
     "Des baskets confortables au style intemporel."),
    ("Friteuse sans huile", CATEGORIES[5][0], 79990, 99990,
     "photo-1585515320310-259814833e62", 20,
     "Cuisinez vos plats préférés avec moins d'huile."),
    ("Sac à main élégant", CATEGORIES[3][0], 24500, 35000,
     "photo-1584917865442-de89df76afd3", 15,
     "Un sac pratique pour accompagner toutes vos sorties."),
    ("Lampe déco moderne", CATEGORIES[2][0], 18500, 25000,
     "photo-1507473885765-e6ed057f782c", 12,
     "Une lumière douce pour donner du caractère à votre intérieur."),
    ("Ballon de football", CATEGORIES[4][0], 15000, 20000,
     "photo-1574629810360-7efbbe195018", 18,
     "Un ballon résistant pour vos matchs et entraînements."),
]


def calculate_commission(amount):
    """Calcule la commission de la plateforme et le net du vendeur."""
    gross = Decimal(str(amount))
    commission = (gross * COMMISSION_RATE).quantize(
        Decimal("1"), rounding=ROUND_HALF_UP
    )
    seller_net = gross - commission
    return int(gross), int(commission), int(seller_net)


def connect_db():
    if "db" not in g:
        db_path = Path(current_app.config["DATABASE"])
        db_path.parent.mkdir(parents=True, exist_ok=True)

        db = sqlite3.connect(str(db_path), timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        g.db = db

    return g.db


def close_db(_error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db(app):
    with app.app_context():
        db = connect_db()

        db.executescript(
            """
            CREATE TABLE IF NOT EXISTS categories (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL UNIQUE,
                icon TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sellers (
                id INTEGER PRIMARY KEY,
                store_name TEXT NOT NULL,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                phone TEXT NOT NULL,
                city TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS customers (
                id INTEGER PRIMARY KEY,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                phone TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS products (
                id INTEGER PRIMARY KEY,
                seller_id INTEGER REFERENCES sellers(id) ON DELETE SET NULL,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                price INTEGER NOT NULL CHECK(price > 0),
                old_price INTEGER NOT NULL DEFAULT 0,
                image TEXT NOT NULL,
                stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
                description TEXT NOT NULL DEFAULT '',
                active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS orders (
                id INTEGER PRIMARY KEY,
                reference TEXT NOT NULL UNIQUE,
                customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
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
            );

            CREATE TABLE IF NOT EXISTS order_items (
                id INTEGER PRIMARY KEY,
                order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
                product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
                seller_id INTEGER REFERENCES sellers(id) ON DELETE SET NULL,
                product_name TEXT NOT NULL,
                image TEXT NOT NULL,
                unit_price INTEGER NOT NULL,
                quantity INTEGER NOT NULL CHECK(quantity > 0),
                commission_amount INTEGER NOT NULL DEFAULT 0,
                seller_net INTEGER NOT NULL DEFAULT 0,
                commission_rate REAL NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS admins (
                username TEXT PRIMARY KEY,
                password_hash TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_products_active
                ON products(active, category);

            CREATE INDEX IF NOT EXISTS idx_order_items_seller
                ON order_items(seller_id, order_id);

            CREATE INDEX IF NOT EXISTS idx_orders_customer
                ON orders(customer_id, id DESC);
            """
        )

        # Migrations pour les anciennes bases de données.
        order_columns = {
            row["name"] for row in db.execute("PRAGMA table_info(orders)")
        }

        if "customer_id" not in order_columns:
            db.execute(
                """
                ALTER TABLE orders
                ADD COLUMN customer_id INTEGER
                REFERENCES customers(id) ON DELETE SET NULL
                """
            )

        item_columns = {
            row["name"] for row in db.execute("PRAGMA table_info(order_items)")
        }

        if "commission_amount" not in item_columns:
            db.execute(
                """
                ALTER TABLE order_items
                ADD COLUMN commission_amount INTEGER NOT NULL DEFAULT 0
                """
            )

        if "seller_net" not in item_columns:
            db.execute(
                """
                ALTER TABLE order_items
                ADD COLUMN seller_net INTEGER NOT NULL DEFAULT 0
                """
            )

        if "commission_rate" not in item_columns:
            db.execute(
                """
                ALTER TABLE order_items
                ADD COLUMN commission_rate REAL NOT NULL DEFAULT 0
                """
            )

        # Les anciennes commandes ne sont pas commissionnées rétroactivement.
        db.execute(
            """
            UPDATE order_items
            SET seller_net = unit_price * quantity
            WHERE seller_id IS NOT NULL
              AND commission_amount = 0
              AND seller_net = 0
            """
        )

        db.execute(
            """
            UPDATE products
            SET image = ?
            WHERE name = ?
              AND image = ?
              AND seller_id IS NULL
            """,
            (
                "photo-1574629810360-7efbbe195018",
                "Ballon de football",
                "photo-1614632537423-1e6c2e7e0f8e",
            ),
        )

        db.executemany(
            "INSERT OR IGNORE INTO categories(name, icon) VALUES (?, ?)",
            CATEGORIES,
        )

        if db.execute(
            "SELECT COUNT(*) FROM products WHERE seller_id IS NULL"
        ).fetchone()[0] == 0:
            db.executemany(
                """
                INSERT INTO products(
                    name, category, price, old_price,
                    image, stock, description
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                PRODUCTS,
            )

        username = app.config.get("ADMIN_USERNAME")
        password = app.config.get("ADMIN_PASSWORD")

        if username and password and not db.execute(
            "SELECT 1 FROM admins LIMIT 1"
        ).fetchone():
            db.execute(
                "INSERT INTO admins(username, password_hash) VALUES (?, ?)",
                (username, generate_password_hash(password)),
            )

        db.commit()


def create_app(test_config=None):
    app = Flask(
        __name__,
        template_folder="templates",
        static_folder="static",
    )

    app.jinja_loader = ChoiceLoader(
        [FileSystemLoader(str(ROOT)), app.jinja_loader]
    )

    app.config.update(
        SECRET_KEY=os.environ.get("MARKETCI_SECRET_KEY") or secrets.token_hex(32),
        DATABASE=os.environ.get(
            "MARKETCI_DATABASE",
            str(ROOT / "instance" / "marketci.sqlite3"),
        ),
        ADMIN_USERNAME=os.environ.get("MARKETCI_ADMIN_USERNAME"),
        ADMIN_PASSWORD=os.environ.get("MARKETCI_ADMIN_PASSWORD"),
        MARKETCI_ENV=os.environ.get("MARKETCI_ENV", "development"),
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
    )

    if test_config:
        app.config.update(test_config)

    if app.config.get("MARKETCI_ENV") == "production":
        if (
            not os.environ.get("MARKETCI_SECRET_KEY")
            or len(app.config["SECRET_KEY"]) < 32
        ):
            raise RuntimeError(
                "Définissez une MARKETCI_SECRET_KEY de 32 caractères minimum en production."
            )

        if (
            not app.config["ADMIN_USERNAME"]
            or len(app.config.get("ADMIN_PASSWORD") or "") < 16
        ):
            raise RuntimeError(
                "Définissez MARKETCI_ADMIN_USERNAME et un "
                "MARKETCI_ADMIN_PASSWORD de 16 caractères minimum avant le déploiement."
            )

        app.config["SESSION_COOKIE_SECURE"] = True

    app.teardown_appcontext(close_db)
    init_db(app)

    @app.before_request
    def csrf_protection():
        if request.method == "POST":
            token = (
                request.form.get("_csrf_token")
                or request.headers.get("X-CSRF-Token")
            )

            if not token or not secrets.compare_digest(
                token, session.get("_csrf_token", "")
            ):
                abort(
                    400,
                    description="Formulaire expiré. Rechargez la page puis réessayez.",
                )

    @app.context_processor
    def inject_template_values():
        if "_csrf_token" not in session:
            session["_csrf_token"] = secrets.token_urlsafe(32)

        return {
            "csrf_token": session["_csrf_token"],
            "current_seller": session.get("seller_id"),
            "current_customer": session.get("customer_id"),
            "current_admin": session.get("admin"),
        }

    @app.template_filter("image_url")
    def image_url(product):
        image = product["image"]

        if image.startswith(("https://", "/")):
            return image

        return (
            f"https://images.unsplash.com/{image}"
            "?auto=format&fit=crop&w=800&q=85"
        )

    @app.template_filter("money")
    def money(value):
        return f"{int(value):,}".replace(",", " ")

    @app.after_request
    def add_security_headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["X-Frame-Options"] = "SAMEORIGIN"
        return response

    def seller_required(view):
        @wraps(view)
        def wrapped(*args, **kwargs):
            if not session.get("seller_id"):
                return redirect(
                    url_for("seller_login", next=request.path)
                )

            seller = connect_db().execute(
                "SELECT * FROM sellers WHERE id = ? AND active = 1",
                (session["seller_id"],),
            ).fetchone()

            if seller is None:
                session.pop("seller_id", None)
                return redirect(url_for("seller_login"))

            g.seller = seller
            return view(*args, **kwargs)

        return wrapped

    def admin_required(view):
        @wraps(view)
        def wrapped(*args, **kwargs):
            if not session.get("admin"):
                return redirect(url_for("admin_login"))

            return view(*args, **kwargs)

        return wrapped

    @app.get("/")
    def home():
        db = connect_db()
        category = request.args.get("category", "")
        query = request.args.get("q", "").strip()

        sql = "SELECT * FROM products WHERE active = 1 AND stock > 0"
        params = []

        if category and category != "all":
            sql += " AND category = ?"
            params.append(category)

        if query:
            sql += " AND (name LIKE ? OR description LIKE ?)"
            params.extend((f"%{query}%", f"%{query}%"))

        products = db.execute(
            sql + " ORDER BY id LIMIT 16", params
        ).fetchall()

        deals = db.execute(
            """
            SELECT * FROM products
            WHERE active = 1 AND stock > 0 AND old_price > price
            ORDER BY id LIMIT 5
            """
        ).fetchall()

        categories = db.execute(
            "SELECT * FROM categories ORDER BY id"
        ).fetchall()

        return render_template(
            "index.html",
            products=products,
            deals=deals,
            categories=categories,
            selected_category=category,
            search_query=query,
        )

    @app.get("/produit/<int:product_id>")
    def product_detail(product_id):
        product = connect_db().execute(
            """
            SELECT * FROM products
            WHERE id = ? AND active = 1
            """,
            (product_id,),
        ).fetchone()

        if product is None:
            abort(404)

        return render_template("product.html", product=product)

    @app.get("/commande")
    def checkout():
        customer = None

        if session.get("customer_id"):
            customer = connect_db().execute(
                "SELECT * FROM customers WHERE id = ?",
                (session["customer_id"],),
            ).fetchone()

        return render_template(
            "checkout.html",
            delivery_fee=DELIVERY_FEE,
            customer=customer,
        )

    @app.post("/api/orders")
    def place_order():
        data = request.get_json(silent=True) or {}

        required = (
            "customer_name",
            "phone",
            "city",
            "commune",
            "address",
        )

        if not isinstance(data, dict) or any(
            not isinstance(data.get(field), str)
            or not data[field].strip()
            for field in required
        ):
            return jsonify(
                error="Veuillez remplir tous les champs obligatoires."
            ), 400

        email = data.get("email", "")

        if not isinstance(email, str):
            return jsonify(error="Adresse e-mail invalide."), 400

        if email and not re.fullmatch(
            r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}",
            email,
        ):
            return jsonify(error="Adresse e-mail invalide."), 400

        items = data.get("items")

        if (
            not isinstance(items, list)
            or not items
            or len(items) > 40
            or any(not isinstance(entry, dict) for entry in items)
        ):
            return jsonify(
                error="Votre panier est vide ou invalide."
            ), 400

        db = connect_db()

        try:
            db.execute("BEGIN IMMEDIATE")

            order_items = []
            subtotal = 0
            quantities = {}

            for entry in items:
                try:
                    product_id = int(entry["product_id"])
                    quantity = int(entry["quantity"])
                except (KeyError, TypeError, ValueError):
                    raise ValueError(
                        "Un produit du panier est invalide."
                    )

                if product_id < 1 or quantity < 1:
                    raise ValueError(
                        "La quantité choisie est invalide."
                    )

                quantities[product_id] = (
                    quantities.get(product_id, 0) + quantity
                )

                if quantities[product_id] > 50:
                    raise ValueError(
                        "La quantité choisie est invalide."
                    )

            for product_id, quantity in quantities.items():
                product = db.execute(
                    """
                    SELECT * FROM products
                    WHERE id = ? AND active = 1
                    """,
                    (product_id,),
                ).fetchone()

                if product is None or product["stock"] < quantity:
                    raise ValueError(
                        "Un produit n’est plus disponible dans la quantité demandée."
                    )

                subtotal += product["price"] * quantity
                order_items.append((product, quantity))

            reference = "MC-" + secrets.token_hex(4).upper()
            customer_id = session.get("customer_id")

            cursor = db.execute(
                """
                INSERT INTO orders(
                    reference, customer_id, customer_name, phone,
                    email, city, commune, address, instructions,
                    subtotal, delivery_fee
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    reference,
                    customer_id,
                    data["customer_name"].strip()[:100],
                    data["phone"].strip()[:30],
                    email.strip()[:254],
                    data["city"].strip()[:80],
                    data["commune"].strip()[:80],
                    data["address"].strip()[:300],
                    str(data.get("instructions", "")).strip()[:500],
                    subtotal,
                    DELIVERY_FEE,
                ),
            )

            order_id = cursor.lastrowid

            for product, quantity in order_items:
                line_gross = product["price"] * quantity

                if product["seller_id"] is not None:
                    _, commission, seller_net = calculate_commission(
                        line_gross
                    )
                    commission_rate = float(COMMISSION_RATE)
                else:
                    commission = 0
                    seller_net = line_gross
                    commission_rate = 0

                db.execute(
                    """
                    INSERT INTO order_items(
                        order_id, product_id, seller_id,
                        product_name, image, unit_price, quantity,
                        commission_amount, seller_net, commission_rate
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        order_id,
                        product["id"],
                        product["seller_id"],
                        product["name"],
                        product["image"],
                        product["price"],
                        quantity,
                        commission,
                        seller_net,
                        commission_rate,
                    ),
                )

                db.execute(
                    """
                    UPDATE products
                    SET stock = stock - ?
                    WHERE id = ?
                    """,
                    (quantity, product["id"]),
                )

            db.commit()

        except ValueError as error:
            db.rollback()
            return jsonify(error=str(error)), 400

        except sqlite3.Error:
            db.rollback()
            app.logger.exception(
                "Échec de création d'une commande"
            )
            return jsonify(
                error="Impossible d’enregistrer votre commande. Réessayez."
            ), 500

        return jsonify(
            reference=reference,
            total=subtotal + DELIVERY_FEE,
        ), 201

    @app.get("/commande/<reference>")
    def order_confirmation(reference):
        order = connect_db().execute(
            "SELECT * FROM orders WHERE reference = ?",
            (reference,),
        ).fetchone()

        if order is None:
            abort(404)

        lines = connect_db().execute(
            "SELECT * FROM order_items WHERE order_id = ?",
            (order["id"],),
        ).fetchall()

        return render_template(
            "order_confirmation.html",
            order=order,
            lines=lines,
        )

    @app.route("/client/inscription", methods=["GET", "POST"])
    def customer_register():
        if request.method == "POST":
            data = request.form
            required = ("full_name", "email", "phone", "password")

            if any(
                not data.get(field, "").strip()
                for field in required
            ):
                flash("Tous les champs sont obligatoires.", "error")

            elif not re.fullmatch(
                r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}",
                data["email"].strip(),
            ):
                flash(
                    "Saisissez une adresse e-mail valide.",
                    "error",
                )

            elif len(data["password"]) < 10:
                flash(
                    "Choisissez un mot de passe de 10 caractères minimum.",
                    "error",
                )

            else:
                try:
                    db = connect_db()

                    cursor = db.execute(
                        """
                        INSERT INTO customers(
                            full_name, email, phone, password_hash
                        )
                        VALUES (?, ?, ?, ?)
                        """,
                        (
                            data["full_name"].strip()[:100],
                            data["email"].strip().lower()[:254],
                            data["phone"].strip()[:30],
                            generate_password_hash(data["password"]),
                        ),
                    )

                    db.commit()
                    session.clear()
                    session["customer_id"] = cursor.lastrowid

                    flash(
                        "Votre compte client est créé.",
                        "success",
                    )
                    return redirect(url_for("customer_dashboard"))

                except sqlite3.IntegrityError:
                    flash(
                        "Cette adresse e-mail possède déjà un compte client.",
                        "error",
                    )

            return render_template(
                "customer_auth.html",
                mode="register",
                values=request.form,
            )

        return render_template(
            "customer_auth.html",
            mode="register",
            values={},
        )

    @app.route("/client/connexion", methods=["GET", "POST"])
    def customer_login():
        if request.method == "POST":
            customer = connect_db().execute(
                "SELECT * FROM customers WHERE email = ?",
                (request.form.get("email", "").strip().lower(),),
            ).fetchone()

            if customer and check_password_hash(
                customer["password_hash"],
                request.form.get("password", ""),
            ):
                session.clear()
                session["customer_id"] = customer["id"]
                return redirect(url_for("customer_dashboard"))

            flash(
                "E-mail ou mot de passe incorrect.",
                "error",
            )

        return render_template(
            "customer_auth.html",
            mode="login",
            values={},
        )

    @app.post("/client/deconnexion")
    def customer_logout():
        session.pop("customer_id", None)
        return redirect(url_for("home"))

    @app.get("/client")
    def customer_dashboard():
        customer_id = session.get("customer_id")

        if not customer_id:
            return redirect(url_for("customer_login"))

        db = connect_db()

        customer = db.execute(
            "SELECT * FROM customers WHERE id = ?",
            (customer_id,),
        ).fetchone()

        if customer is None:
            session.pop("customer_id", None)
            return redirect(url_for("customer_login"))

        orders = db.execute(
            """
            SELECT * FROM orders
            WHERE customer_id = ?
            ORDER BY id DESC
            """,
            (customer_id,),
        ).fetchall()

        items_by_order = {}

        if orders:
            order_ids = [order["id"] for order in orders]
            placeholders = ",".join("?" * len(order_ids))

            lines = db.execute(
                f"""
                SELECT * FROM order_items
                WHERE order_id IN ({placeholders})
                ORDER BY id
                """,
                order_ids,
            ).fetchall()

            for line in lines:
                items_by_order.setdefault(line["order_id"], []).append(line)

        return render_template(
            "customer_dashboard.html",
            customer=customer,
            orders=orders,
            items_by_order=items_by_order,
        )

    @app.route("/vendeur/inscription", methods=["GET", "POST"])
    def seller_register():
        if request.method == "POST":
            data = request.form
            required = (
                "store_name",
                "full_name",
                "email",
                "phone",
                "city",
                "password",
            )

            if any(
                not data.get(field, "").strip()
                for field in required
            ):
                flash(
                    "Tous les champs marqués d’un astérisque sont obligatoires.",
                    "error",
                )

            elif not re.fullmatch(
                r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}",
                data["email"].strip(),
            ):
                flash(
                    "Saisissez une adresse e-mail valide.",
                    "error",
                )

            elif len(data["password"]) < 10:
                flash(
                    "Choisissez un mot de passe de 10 caractères minimum.",
                    "error",
                )

            else:
                try:
                    db = connect_db()

                    cursor = db.execute(
                        """
                        INSERT INTO sellers(
                            store_name, full_name, email,
                            phone, city, password_hash
                        )
                        VALUES (?, ?, ?, ?, ?, ?)
                        """,
                        (
                            data["store_name"].strip()[:100],
                            data["full_name"].strip()[:100],
                            data["email"].strip().lower()[:254],
                            data["phone"].strip()[:30],
                            data["city"].strip()[:80],
                            generate_password_hash(data["password"]),
                        ),
                    )

                    db.commit()
                    session.clear()
                    session["seller_id"] = cursor.lastrowid

                    flash(
                        "Votre espace vendeur est prêt. Ajoutez votre premier produit.",
                        "success",
                    )
                    return redirect(url_for("seller_dashboard"))

                except sqlite3.IntegrityError:
                    flash(
                        "Cette adresse e-mail possède déjà un compte vendeur.",
                        "error",
                    )

            return render_template(
                "seller_auth.html",
                mode="register",
                values=request.form,
            )

        return render_template(
            "seller_auth.html",
            mode="register",
            values={},
        )

    @app.route("/vendeur/connexion", methods=["GET", "POST"])
    def seller_login():
        if request.method == "POST":
            seller = connect_db().execute(
                """
                SELECT * FROM sellers
                WHERE email = ? AND active = 1
                """,
                (request.form.get("email", "").strip().lower(),),
            ).fetchone()

            if seller and check_password_hash(
                seller["password_hash"],
                request.form.get("password", ""),
            ):
                session.clear()
                session["seller_id"] = seller["id"]
                return redirect(url_for("seller_dashboard"))

            flash(
                "E-mail ou mot de passe incorrect.",
                "error",
            )

        return render_template(
            "seller_auth.html",
            mode="login",
            values={},
        )

    @app.post("/vendeur/deconnexion")
    def seller_logout():
        session.pop("seller_id", None)
        return redirect(url_for("home"))

    @app.route("/vendeur", methods=["GET", "POST"])
    @seller_required
    def seller_dashboard():
        db = connect_db()

        if request.method == "POST":
            name = request.form.get("name", "").strip()
            category = request.form.get("category", "").strip()
            image = request.form.get("image", "").strip()

            try:
                price = int(request.form.get("price", ""))
                stock = int(request.form.get("stock", ""))
            except ValueError:
                flash(
                    "Le prix et le stock doivent être des nombres valides.",
                    "error",
                )
            else:
                categories = {
                    row["name"]
                    for row in db.execute("SELECT name FROM categories")
                }

                if (
                    not name
                    or len(name) > 120
                    or category not in categories
                    or price < 1
                    or stock < 0
                ):
                    flash(
                        "Vérifiez le nom, la catégorie, le prix et le stock.",
                        "error",
                    )

                elif not image.startswith(("https://", "/static/")):
                    flash(
                        "L’image doit utiliser une URL HTTPS.",
                        "error",
                    )

                else:
                    db.execute(
                        """
                        INSERT INTO products(
                            seller_id, name, category, price,
                            image, stock, description
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            g.seller["id"],
                            name,
                            category,
                            price,
                            image[:500],
                            stock,
                            request.form.get("description", "").strip()[:1000],
                        ),
                    )

                    db.commit()
                    flash("Produit ajouté à la boutique.", "success")
                    return redirect(url_for("seller_dashboard"))

        seller_id = g.seller["id"]

        products = db.execute(
            """
            SELECT * FROM products
            WHERE seller_id = ?
            ORDER BY id DESC
            """,
            (seller_id,),
        ).fetchall()

        orders = db.execute(
            """
            SELECT DISTINCT
                o.*,
                group_concat(
                    oi.product_name || ' × ' || oi.quantity,
                    ', '
                ) AS items
            FROM orders o
            JOIN order_items oi ON oi.order_id = o.id
            WHERE oi.seller_id = ?
            GROUP BY o.id
            ORDER BY o.id DESC
            """,
            (seller_id,),
        ).fetchall()

        categories = db.execute(
            "SELECT * FROM categories ORDER BY id"
        ).fetchall()

        seller_stats = db.execute(
            """
            SELECT
                COALESCE(SUM(oi.unit_price * oi.quantity), 0) AS gross_sales,
                COALESCE(SUM(oi.commission_amount), 0) AS commission_total,
                COALESCE(SUM(oi.seller_net), 0) AS seller_net,
                COUNT(DISTINCT oi.order_id) AS order_count
            FROM order_items oi
            JOIN orders o ON o.id = oi.order_id
            WHERE oi.seller_id = ?
              AND o.status != 'Annulée'
            """,
            (seller_id,),
        ).fetchone()

        return render_template(
            "seller_dashboard.html",
            seller=g.seller,
            products=products,
            orders=orders,
            categories=categories,
            seller_stats=seller_stats,
            commission_rate=float(COMMISSION_RATE),
        )

    @app.post("/vendeur/produit/<int:product_id>/stock")
    @seller_required
    def seller_update_stock(product_id):
        try:
            stock = int(request.form.get("stock", ""))
        except ValueError:
            abort(400, description="Le stock doit être un nombre.")

        if stock < 0 or stock > 100000:
            abort(400, description="Valeur de stock invalide.")

        db = connect_db()
        cursor = db.execute(
            """
            UPDATE products
            SET stock = ?
            WHERE id = ? AND seller_id = ?
            """,
            (stock, product_id, g.seller["id"]),
        )

        db.commit()

        if cursor.rowcount == 0:
            abort(404)

        flash("Stock mis à jour.", "success")
        return redirect(url_for("seller_dashboard") + "#products")

    @app.post("/vendeur/commande/<int:order_id>")
    @seller_required
    def seller_update_order(order_id):
        status = request.form.get("status", "")

        if status not in {
            "En préparation",
            "Expédiée",
            "Livrée",
        }:
            abort(400)

        db = connect_db()

        # Une commande contenant plusieurs vendeurs ne peut pas
        # être modifiée globalement par un seul vendeur.
        allowed = db.execute(
            """
            SELECT
                COUNT(*) AS total_lines,
                SUM(CASE WHEN seller_id = ? THEN 1 ELSE 0 END) AS seller_lines
            FROM order_items
            WHERE order_id = ?
            """,
            (g.seller["id"], order_id),
        ).fetchone()

        if (
            not allowed
            or not allowed["total_lines"]
            or allowed["total_lines"] != allowed["seller_lines"]
        ):
            abort(404)

        db.execute(
            "UPDATE orders SET status = ? WHERE id = ?",
            (status, order_id),
        )
        db.commit()

        flash(
            "Statut de livraison mis à jour.",
            "success",
        )
        return redirect(url_for("seller_dashboard") + "#orders")

    @app.post("/vendeur/produit/<int:product_id>/supprimer")
    @seller_required
    def seller_delete_product(product_id):
        db = connect_db()

        cursor = db.execute(
            """
            DELETE FROM products
            WHERE id = ? AND seller_id = ?
            """,
            (product_id, g.seller["id"]),
        )

        db.commit()

        if cursor.rowcount == 0:
            abort(404)

        flash("Produit supprimé.", "success")
        return redirect(url_for("seller_dashboard") + "#products")

    @app.route("/admin", methods=["GET", "POST"])
    def admin_login():
        db = connect_db()
        admin = db.execute(
            "SELECT * FROM admins LIMIT 1"
        ).fetchone()

        if session.get("admin"):
            return redirect(url_for("admin_dashboard"))

        if request.method == "POST":
            if admin is None and len(
                request.form.get("password", "")
            ) >= 12:
                username = request.form.get("username", "").strip()

                if re.fullmatch(
                    r"[A-Za-z0-9._-]{3,50}",
                    username,
                ):
                    db.execute(
                        """
                        INSERT INTO admins(username, password_hash)
                        VALUES (?, ?)
                        """,
                        (
                            username,
                            generate_password_hash(
                                request.form["password"]
                            ),
                        ),
                    )

                    db.commit()
                    session.clear()
                    session["admin"] = username

                    flash(
                        "Compte administrateur créé.",
                        "success",
                    )
                    return redirect(url_for("admin_dashboard"))

            elif (
                admin
                and request.form.get("username", "") == admin["username"]
                and check_password_hash(
                    admin["password_hash"],
                    request.form.get("password", ""),
                )
            ):
                session.clear()
                session["admin"] = admin["username"]
                return redirect(url_for("admin_dashboard"))

            flash(
                "Identifiants invalides. Le mot de passe de première configuration doit contenir 12 caractères.",
                "error",
            )

        return render_template(
            "admin_login.html",
            setup=admin is None,
        )

    @app.route("/admin/tableau-de-bord")
    @admin_required
    def admin_dashboard():
        db = connect_db()

        metrics = {
            "products": db.execute(
                "SELECT COUNT(*) FROM products"
            ).fetchone()[0],

            "sellers": db.execute(
                "SELECT COUNT(*) FROM sellers"
            ).fetchone()[0],

            "orders": db.execute(
                "SELECT COUNT(*) FROM orders"
            ).fetchone()[0],

            "revenue": db.execute(
                """
                SELECT COALESCE(
                    SUM(subtotal + delivery_fee), 0
                )
                FROM orders
                WHERE status != 'Annulée'
                """
            ).fetchone()[0],

            "commission": db.execute(
                """
                SELECT COALESCE(SUM(oi.commission_amount), 0)
                FROM order_items oi
                JOIN orders o ON o.id = oi.order_id
                WHERE oi.seller_id IS NOT NULL
                  AND o.status != 'Annulée'
                """
            ).fetchone()[0],
        }

        products = db.execute(
            """
            SELECT p.*, s.store_name
            FROM products p
            LEFT JOIN sellers s ON s.id = p.seller_id
            ORDER BY p.id DESC
            """
        ).fetchall()

        sellers = db.execute(
            "SELECT * FROM sellers ORDER BY id DESC"
        ).fetchall()

        orders = db.execute(
            "SELECT * FROM orders ORDER BY id DESC"
        ).fetchall()

        return render_template(
            "admin_dashboard.html",
            metrics=metrics,
            products=products,
            sellers=sellers,
            orders=orders,
            commission_rate=float(COMMISSION_RATE),
        )

    @app.post("/admin/deconnexion")
    @admin_required
    def admin_logout():
        session.pop("admin", None)
        return redirect(url_for("admin_login"))

    @app.post("/admin/vendeur/<int:seller_id>/statut")
    @admin_required
    def admin_toggle_seller(seller_id):
        db = connect_db()

        cursor = db.execute(
            """
            UPDATE sellers
            SET active = 1 - active
            WHERE id = ?
            """,
            (seller_id,),
        )

        db.commit()

        if cursor.rowcount == 0:
            abort(404)

        flash("Statut vendeur mis à jour.", "success")
        return redirect(url_for("admin_dashboard") + "#sellers")

    @app.post("/admin/produit/<int:product_id>/statut")
    @admin_required
    def admin_toggle_product(product_id):
        db = connect_db()

        cursor = db.execute(
            """
            UPDATE products
            SET active = 1 - active
            WHERE id = ?
            """,
            (product_id,),
        )

        db.commit()

        if cursor.rowcount == 0:
            abort(404)

        flash(
            "Visibilité du produit mise à jour.",
            "success",
        )
        return redirect(url_for("admin_dashboard") + "#products")

    @app.post("/admin/commande/<int:order_id>")
    @admin_required
    def admin_update_order(order_id):
        status = request.form.get("status", "")

        if status not in {
            "À confirmer",
            "En préparation",
            "Expédiée",
            "Livrée",
            "Annulée",
        }:
            abort(400)

        db = connect_db()

        cursor = db.execute(
            """
            UPDATE orders
            SET status = ?
            WHERE id = ?
            """,
            (status, order_id),
        )

        db.commit()

        if cursor.rowcount == 0:
            abort(404)

        flash(
            "Statut de la commande mis à jour.",
            "success",
        )
        return redirect(url_for("admin_dashboard") + "#orders")

    @app.get("/aide")
    def help_page():
        return render_template("help.html")

    @app.get("/api/health")
    def health():
        count = connect_db().execute(
            """
            SELECT COUNT(*)
            FROM products
            WHERE active = 1
            """
        ).fetchone()[0]

        return jsonify(
            status="ok",
            products=count,
            payment="not_configured",
        )

    @app.get("/style.css")
    def style_asset():
        return send_from_directory(ROOT, "style.css")

    @app.get("/script.js")
    def script_asset():
        return send_from_directory(ROOT, "script.js")

    return app


app = create_app()


if __name__ == "__main__":
    app.run(
        debug=os.environ.get("MARKETCI_DEBUG") == "1"
    )