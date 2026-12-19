import json
import os
import re
import secrets
import sqlite3
from uuid import uuid4

from flask import Flask, abort, g, jsonify, request, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash
from werkzeug.utils import secure_filename

BASE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE, "boutique.db")
UPLOAD_FOLDER = os.path.join(BASE, "uploads")
ALLOWED_IMAGE_EXTENSIONS = {"png", "jpg", "jpeg", "webp", "gif"}
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

app = Flask(__name__)
# Set SECRET_KEY in the deployment environment to keep sessions valid across restarts.
app.secret_key = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "steph2026")
STATUSES = ["En attente", "Payée", "Livrée", "Annulée"]
PAYMENTS = ["Paiement à la livraison"]
CATEGORIES = ["Kits Arduino", "Habits", "Électronique"]


# ---------- Base de données ----------
def db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


def init_db():
    conn = sqlite3.connect(DB_PATH)
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            description TEXT DEFAULT '',
            price INTEGER NOT NULL,
            stock INTEGER NOT NULL DEFAULT 0,
            category TEXT NOT NULL,
            image TEXT DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS customers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL COLLATE NOCASE UNIQUE,
            password_hash TEXT NOT NULL,
            created TEXT DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nom TEXT NOT NULL,
            tel TEXT NOT NULL,
            adr TEXT NOT NULL,
            pay TEXT NOT NULL,
            total INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'En attente',
            items TEXT NOT NULL,
            customer_id INTEGER REFERENCES customers(id),
            created TEXT DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS promo_banner (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            subtitle TEXT DEFAULT '',
            image TEXT DEFAULT '',
            link TEXT DEFAULT '',
            active INTEGER NOT NULL DEFAULT 1
        );
        """
    )
    columns = {row[1] for row in conn.execute("PRAGMA table_info(products)").fetchall()}
    if "image" not in columns:
        conn.execute("ALTER TABLE products ADD COLUMN image TEXT DEFAULT ''")
    if "old_price" not in columns:
        conn.execute("ALTER TABLE products ADD COLUMN old_price INTEGER DEFAULT 0")
    if "promo_price" not in columns:
        conn.execute("ALTER TABLE products ADD COLUMN promo_price INTEGER DEFAULT 0")
    order_columns = {row[1] for row in conn.execute("PRAGMA table_info(orders)").fetchall()}
    if "customer_id" not in order_columns:
        conn.execute("ALTER TABLE orders ADD COLUMN customer_id INTEGER REFERENCES customers(id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders(customer_id)")
    conn.execute("DELETE FROM products WHERE name LIKE '%(exemple)%'")
    conn.commit()
    conn.close()


def product_json(r):
    keys = r.keys()
    promo = int(r["promo_price"] or 0) if "promo_price" in keys else 0
    old = int(r["old_price"] or 0) if "old_price" in keys else 0
    effective_price = promo if promo > 0 else int(r["price"])
    discount = round((old - effective_price) * 100 / old) if old > effective_price and old > 0 else 0
    return {
        "id": r["id"], "name": r["name"], "desc": r["description"],
        "price": effective_price, "stock": r["stock"], "cat": r["category"],
        "image": r["image"] if "image" in keys else "",
        "old_price": old if promo > 0 else 0, "promo_price": promo,
        "discount": discount,
    }


def admin_only():
    if not session.get("admin"):
        abort(401)


def error(msg, code=400):
    return jsonify({"error": msg}), code


# ---------- Pages ----------
@app.route("/")
def index():
    return send_from_directory(BASE, "index.html")


@app.route("/script.js")
def script():
    return send_from_directory(BASE, "script.js")


@app.route("/style.css")
def style():
    return send_from_directory(BASE, "style.css")

@app.route("/logo.png")
def logo():
    logo_path = os.path.join(BASE, "logo.png")
    if os.path.exists(logo_path):
        return send_from_directory(BASE, "logo.png")
    return abort(404)

@app.route("/logo.svg")
def logo_svg():
    logo_path = os.path.join(BASE, "logo.svg")
    if os.path.exists(logo_path):
        return send_from_directory(BASE, "logo.svg")
    return abort(404)

@app.route("/uploads/<path:filename>")
def uploaded_file(filename):
    return send_from_directory(UPLOAD_FOLDER, filename)


# ---------- Connexion admin ----------
@app.get("/api/me")
def me():
    customer = None
    customer_id = session.get("customer_id")
    if customer_id is not None:
        row = db().execute(
            "SELECT id, name, email FROM customers WHERE id=?", (customer_id,)
        ).fetchone()
        if row:
            customer = {"id": row["id"], "name": row["name"], "email": row["email"]}
        else:
            session.pop("customer_id", None)
    return jsonify({"admin": bool(session.get("admin")), "customer": customer})


@app.post("/api/register")
def register_customer():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error("Données de compte invalides.")
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = data.get("password")
    if not name or len(name) > 100:
        return error("Indique un nom valide.")
    if len(email) > 254 or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        return error("Indique une adresse email valide.")
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        return error("Le mot de passe doit contenir entre 8 et 128 caractères.")
    try:
        cursor = db().execute(
            "INSERT INTO customers (name, email, password_hash) VALUES (?,?,?)",
            (name, email, generate_password_hash(password)),
        )
        db().commit()
    except sqlite3.IntegrityError:
        existing = db().execute("SELECT 1 FROM customers WHERE email=?", (email,)).fetchone()
        if existing:
            return error("Un compte existe déjà avec cette adresse email.", 409)
        raise
    session.clear()
    session["customer_id"] = cursor.lastrowid
    return jsonify({"ok": True}), 201


@app.post("/api/customer/login")
def customer_login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error("Données de compte invalides.", 401)
    email = str(data.get("email", "")).strip().lower()
    password = data.get("password")
    if len(email) > 254 or not isinstance(password, str) or not 1 <= len(password) <= 128:
        return error("Email ou mot de passe incorrect.", 401)
    customer = db().execute(
        "SELECT id, password_hash FROM customers WHERE email=?", (email,)
    ).fetchone()
    if (
        not customer
        or not check_password_hash(customer["password_hash"], password)
    ):
        return error("Email ou mot de passe incorrect.", 401)
    session.clear()
    session["customer_id"] = customer["id"]
    return jsonify({"ok": True})


@app.post("/api/login")
def login():
    data = request.get_json(silent=True) or {}
    if data.get("password") == ADMIN_PASSWORD:
        session.clear()
        session["admin"] = True
        return jsonify({"ok": True})
    return error("Mot de passe incorrect.", 401)


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify({"ok": True})

@app.post("/api/upload")
def upload_image():
    admin_only()
    file = request.files.get("image")
    if file is None or not file.filename:
        return error("Choisis une image.")
    extension = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if extension not in ALLOWED_IMAGE_EXTENSIONS:
        return error("Formats acceptés : JPG, PNG, WEBP ou GIF.")
    filename = secure_filename(file.filename)
    filename = f"{uuid4().hex}_{filename}"
    file.save(os.path.join(UPLOAD_FOLDER, filename))
    return jsonify({"url": f"/uploads/{filename}"})


# ---------- Produits ----------
@app.get("/api/products")
def list_products():
    rows = db().execute("SELECT * FROM products ORDER BY id").fetchall()
    return jsonify([product_json(r) for r in rows])


@app.post("/api/products")
def add_product():
    admin_only()
    d = request.get_json(silent=True) or {}
    name = str(d.get("name", "")).strip()
    try:
        price = int(d.get("price"))
        stock = int(d.get("stock") or 0)
        old_price = int(d.get("old_price") or 0)
        promo_price = int(d.get("promo_price") or 0)
    except (TypeError, ValueError):
        return error("Prix ou stock invalide.")
    if not name or price < 0 or stock < 0 or d.get("cat") not in CATEGORIES:
        return error("Nom, prix et catégorie obligatoires.")
    if promo_price > 0 and promo_price >= price:
        return error("Le prix promotionnel doit être inférieur au prix normal.")
    if promo_price == 0:
        old_price = 0
        effective_price = price
    else:
        effective_price = promo_price
        old_price = price
        price = effective_price
    image = str(d.get("image", "")).strip()
    db().execute(
        "INSERT INTO products (name, description, price, stock, category, image, old_price, promo_price) VALUES (?,?,?,?,?,?,?,?)",
        (name, str(d.get("desc", "")).strip(), effective_price, stock, d["cat"], image, old_price, promo_price),
    )
    db().commit()
    return jsonify({"ok": True}), 201


@app.patch("/api/products/<int:pid>")
def update_stock(pid):
    admin_only()
    d = request.get_json(silent=True) or {}
    if any(k in d for k in ("name", "desc", "price", "cat", "image")):
        name = str(d.get("name", "")).strip()
        try:
            price = int(d.get("price"))
            stock = int(d.get("stock", 0))
            old_price = int(d.get("old_price") or 0)
            promo_price = int(d.get("promo_price") or 0)
        except (TypeError, ValueError):
            return error("Prix ou stock invalide.")
        if not name or price < 0 or stock < 0 or d.get("cat") not in CATEGORIES:
            return error("Nom, prix, stock et catégorie obligatoires.")
        if promo_price > 0 and promo_price >= price:
            return error("Le prix promotionnel doit être inférieur au prix normal.")
        if promo_price == 0:
            old_price = 0
            effective_price = price
        else:
            old_price = price
            effective_price = promo_price
        db().execute(
            "UPDATE products SET name=?, description=?, price=?, stock=?, category=?, image=?, old_price=?, promo_price=? WHERE id=?",
            (name, str(d.get("desc", "")).strip(), effective_price, stock, d["cat"], str(d.get("image", "")).strip(), old_price, promo_price, pid),
        )
        db().commit()
        return jsonify({"ok": True})
    try:
        stock = max(0, int(d.get("stock")))
    except (TypeError, ValueError):
        return error("Stock invalide.")
    db().execute("UPDATE products SET stock=? WHERE id=?", (stock, pid))
    db().commit()
    return jsonify({"ok": True})


@app.delete("/api/products/<int:pid>")
def delete_product(pid):
    admin_only()
    db().execute("DELETE FROM products WHERE id=?", (pid,))
    db().commit()
    return jsonify({"ok": True})

# ---------- Bannière publicitaire ----------
@app.get("/api/banner")
def get_banner():
    row = db().execute("SELECT * FROM promo_banner WHERE active=1 ORDER BY id DESC LIMIT 1").fetchone()
    return jsonify(dict(row)) if row else jsonify(None)


@app.post("/api/banner")
def save_banner():
    admin_only()
    d = request.get_json(silent=True) or {}
    title = str(d.get("title", "")).strip()
    subtitle = str(d.get("subtitle", "")).strip()
    image = str(d.get("image", "")).strip()
    link = str(d.get("link", "")).strip()
    if not title:
        return error("Le titre de la bannière est obligatoire.")
    conn = db()
    conn.execute("UPDATE promo_banner SET active=0")
    conn.execute(
        "INSERT INTO promo_banner (title, subtitle, image, link, active) VALUES (?,?,?,?,1)",
        (title, subtitle, image, link),
    )
    conn.commit()
    return jsonify({"ok": True}), 201


@app.delete("/api/banner")
def remove_banner():
    admin_only()
    db().execute("UPDATE promo_banner SET active=0")
    db().commit()
    return jsonify({"ok": True})


# ---------- Commandes ----------
@app.post("/api/orders")
def create_order():
    customer_id = session.get("customer_id")
    if customer_id is None:
        return error("Connecte-toi pour confirmer ta commande.", 401)
    d = request.get_json(silent=True) or {}
    nom, tel, adr = (str(d.get(k, "")).strip() for k in ("nom", "tel", "adr"))
    if not (nom and tel and adr):
        return error("Remplis ton nom, ton téléphone et ton adresse.")
    if d.get("pay") not in PAYMENTS:
        return error("Moyen de paiement invalide.")
    items = d.get("items") or []
    if not items:
        return error("Panier vide.")

    conn = db()
    total, lines = 0, []
    for it in items:
        try:
            pid, qty = int(it["id"]), int(it["q"])
        except (KeyError, TypeError, ValueError):
            return error("Panier invalide.")
        p = conn.execute("SELECT * FROM products WHERE id=?", (pid,)).fetchone()
        if p is None or qty < 1:
            return error("Produit introuvable.")
        if p["stock"] < qty:
            return error(f"Stock insuffisant pour « {p['name']} ».")
        total += p["price"] * qty  # le prix vient de la base, jamais du navigateur
        lines.append({"id": pid, "name": p["name"], "q": qty, "price": p["price"]})

    for l in lines:
        conn.execute("UPDATE products SET stock = stock - ? WHERE id=?", (l["q"], l["id"]))
    cur = conn.execute(
        "INSERT INTO orders (nom, tel, adr, pay, total, items, customer_id) VALUES (?,?,?,?,?,?,?)",
        (nom, tel, adr, d["pay"], total, json.dumps(lines), customer_id),
    )
    conn.commit()
    return jsonify({"ok": True, "id": cur.lastrowid, "total": total}), 201


@app.get("/api/orders")
def list_orders():
    admin_only()
    rows = db().execute("SELECT * FROM orders ORDER BY id DESC").fetchall()
    return jsonify([
        {"id": r["id"], "nom": r["nom"], "tel": r["tel"], "adr": r["adr"], "pay": r["pay"],
         "total": r["total"], "status": r["status"], "items": json.loads(r["items"])}
        for r in rows
    ])


@app.patch("/api/orders/<int:oid>")
def update_order(oid):
    admin_only()
    status = (request.get_json(silent=True) or {}).get("status")
    if status not in STATUSES:
        return error("Statut invalide.")
    db().execute("UPDATE orders SET status=? WHERE id=?", (status, oid))
    db().commit()
    return jsonify({"ok": True})


if __name__ == "__main__":
    init_db()
    app.run(debug=True)