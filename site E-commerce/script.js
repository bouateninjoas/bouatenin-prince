// MarketCI cart and checkout interactions.
(() => {
  const storageKey = "marketci-cart-v1";
  const formatMoney = (value) => `${Number(value || 0).toLocaleString("fr-FR")} FCFA`;
  const getCart = () => {
    try {
      const items = JSON.parse(localStorage.getItem(storageKey) || "[]");
      return Array.isArray(items) ? items.filter((item) => item && Number(item.id) > 0) : [];
    } catch {
      return [];
    }
  };
  const saveCart = (items) => {
    localStorage.setItem(storageKey, JSON.stringify(items));
    renderCart();
  };
  const toast = (message) => {
    const element = document.querySelector("[data-toast]");
    if (!element) return;
    element.textContent = message;
    element.classList.add("visible");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => element.classList.remove("visible"), 2500);
  };
  const renderCart = () => {
    const cart = getCart();
    const count = cart.reduce((total, item) => total + Number(item.quantity || 0), 0);
    document.querySelectorAll("[data-cart-count]").forEach((element) => { element.textContent = String(count); });
    const total = cart.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0);
    document.querySelectorAll("[data-cart-total]").forEach((element) => { element.textContent = formatMoney(total); });
    document.querySelectorAll("[data-cart-lines]").forEach((element) => {
      element.innerHTML = cart.length ? cart.map((item) => `
        <div class="cart-line">
          <img src="${escapeHtml(item.image)}" alt="">
          <div><strong>${escapeHtml(item.name)}</strong><small>${formatMoney(item.price)} · Qté ${Number(item.quantity)}</small></div>
          <button type="button" data-remove="${Number(item.id)}" aria-label="Retirer ${escapeHtml(item.name)}">×</button>
        </div>`).join("") : '<p class="empty-state">Votre panier est vide. Découvrez les produits MarketCI.</p>';
    });
    renderCheckout(cart);
  };
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
  const addItem = (button) => {
    const id = Number(button.dataset.id);
    const quantityInput = document.querySelector("[data-quantity]");
    const quantity = quantityInput ? Math.max(1, Number(quantityInput.value) || 1) : 1;
    const cart = getCart();
    const existing = cart.find((item) => Number(item.id) === id);
    if (existing) existing.quantity = Math.min(50, Number(existing.quantity) + quantity);
    else cart.push({
      id,
      name: button.dataset.name,
      price: Number(button.dataset.price),
      image: button.dataset.image,
      quantity,
    });
    saveCart(cart);
    toast(`${button.dataset.name} ajouté au panier.`);
  };
  const openCart = () => {
    const backdrop = document.querySelector("[data-cart-backdrop]");
    if (backdrop) {
      backdrop.hidden = false;
      document.body.style.overflow = "hidden";
    }
  };
  const closeCart = () => {
    const backdrop = document.querySelector("[data-cart-backdrop]");
    if (backdrop) {
      backdrop.hidden = true;
      document.body.style.overflow = "";
    }
  };

  document.addEventListener("click", (event) => {
    const addButton = event.target.closest(".add-cart");
    if (addButton) {
      event.preventDefault();
      addItem(addButton);
      return;
    }
    if (event.target.closest(".cart-open")) { openCart(); return; }
    if (event.target.closest(".drawer-close") || event.target.matches("[data-cart-backdrop]")) { closeCart(); return; }
    const removeButton = event.target.closest("[data-remove]");
    if (removeButton) {
      saveCart(getCart().filter((item) => Number(item.id) !== Number(removeButton.dataset.remove)));
      return;
    }
    if (event.target.closest("[data-quantity-minus]")) {
      const input = document.querySelector("[data-quantity]");
      if (input) input.value = String(Math.max(1, Number(input.value) - 1));
      return;
    }
    if (event.target.closest("[data-quantity-plus]")) {
      const input = document.querySelector("[data-quantity]");
      if (input) input.value = String(Math.min(Number(input.max) || 50, Number(input.value) + 1));
      return;
    }
    const favorite = event.target.closest("[data-favorite]");
    if (favorite) {
      favorite.textContent = favorite.textContent.includes("♡") ? "♥ Ajouté aux favoris" : "♡ Ajouter aux favoris";
      return;
    }
  });

  const renderCheckout = (cart) => {
    const lines = document.querySelector("[data-checkout-lines]");
    if (!lines) return;
    lines.innerHTML = cart.length ? cart.map((item) => `
      <div class="summary-line"><img src="${escapeHtml(item.image)}" alt=""><span>${escapeHtml(item.name)} × ${Number(item.quantity)}</span><strong>${formatMoney(Number(item.price) * Number(item.quantity))}</strong></div>`).join("")
      : '<p class="empty-state">Votre panier est vide.</p>';
    const subtotal = cart.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0);
    const total = document.querySelector("[data-checkout-total]");
    if (total) total.textContent = formatMoney(subtotal + 2000);
    const submit = document.querySelector(".checkout-submit");
    if (submit) submit.disabled = cart.length === 0;
  };

  const checkoutForm = document.querySelector("[data-checkout-form]");
  if (checkoutForm) {
    checkoutForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const error = document.querySelector("[data-checkout-error]");
      const cart = getCart();
      if (!cart.length) {
        error.textContent = "Ajoutez au moins un article à votre panier avant de commander.";
        return;
      }
      const button = checkoutForm.querySelector('button[type="submit"]');
      button.disabled = true;
      button.textContent = "Enregistrement…";
      error.textContent = "";
      const payload = Object.fromEntries(new FormData(checkoutForm).entries());
      payload.items = cart.map((item) => ({ product_id: Number(item.id), quantity: Number(item.quantity) }));
      try {
        const response = await fetch("/api/orders", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": document.querySelector('meta[name="csrf-token"]').content,
          },
          body: JSON.stringify(payload),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "La commande n’a pas pu être enregistrée.");
        localStorage.removeItem(storageKey);
        window.location.assign(`/commande/${encodeURIComponent(result.reference)}`);
      } catch (requestError) {
        error.textContent = requestError.message || "Erreur de connexion. Réessayez.";
        button.disabled = false;
        button.innerHTML = "Confirmer la commande <span>→</span>";
      }
    });
  }
  renderCart();
})();
