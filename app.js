const fallbackProducts = [];

const ORDER_KEY = "erb_latest_order";

const productGrid = document.getElementById("productGrid");
const orderForm = document.getElementById("orderForm");
const orderExport = document.getElementById("orderExport");
const copyOrderBtn = document.getElementById("copyOrder");
const orderProduct = document.getElementById("orderProduct");
const heroStock = document.getElementById("heroStock");
const urgencyStock = document.getElementById("urgencyStock");
const heroImage = document.getElementById("heroImage");

let currentProducts = [];

async function getProducts() {
  try {
    const response = await fetch("/api/products");
    if (!response.ok) throw new Error("Product fetch failed.");
    const data = await response.json();
    if (!Array.isArray(data)) return fallbackProducts;
    return data;
  } catch (error) {
    return fallbackProducts;
  }
}

async function renderProducts() {
  const products = await getProducts();
  currentProducts = products;

  if (products.length === 0) {
    productGrid.innerHTML = `<article class="card"><h3>No products yet</h3><p>New products will be added soon.</p></article>`;
    orderProduct.innerHTML = `<option value="Pending product update">Pending product update</option>`;
    heroStock.textContent = "0";
    urgencyStock.textContent = "0";
    return;
  }

  productGrid.innerHTML = products
    .map(
      (p) => `
      <article class="product-card">
        <span class="badge">${p.badge}</span>
        <img src="${p.image}" alt="${p.name}" class="zoomable" />
        <div class="product-body">
          <h3>${p.name}</h3>
          <p>${p.description}</p>
          <div class="price">
            <span class="old-price">${p.originalPrice} EGP</span>
            <span class="new-price">${p.discountPrice} EGP</span>
          </div>
          <div class="sizes"><span>S</span><span>M</span><span>L</span><span>XL</span></div>
          <button class="btn btn-primary quick-order" data-id="${p.id}">Order Now</button>
        </div>
      </article>`
    )
    .join("");

  orderProduct.innerHTML = products.map((p) => `<option value="${p.name}">${p.name}</option>`).join("");
  updateStockViews(products);
  if (products[0]) heroImage.src = products[0].image;
}

function updateStockViews(products) {
  const totalStock = products.reduce((sum, p) => sum + Number(p.stock || 0), 0);
  heroStock.textContent = totalStock;
  urgencyStock.textContent = totalStock;
}

document.body.addEventListener("click", (e) => {
  const target = e.target;
  if (!(target instanceof HTMLElement)) return;

  if (target.classList.contains("scroll-order")) {
    e.preventDefault();
    document.getElementById("order").scrollIntoView({ behavior: "smooth" });
  }

  if (target.classList.contains("quick-order")) {
    const product = currentProducts.find((p) => p.id === target.dataset.id);
    if (product) orderProduct.value = product.name;
    document.getElementById("order").scrollIntoView({ behavior: "smooth" });
  }
});

orderForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(orderForm).entries());
  const formatted = [
    `Order Time: ${new Date().toLocaleString()}`,
    `Full Name: ${data.fullName}`,
    `Phone: ${data.phone}`,
    `Governorate: ${data.governorate}`,
    `Address: ${data.address}`,
    `Size: ${data.size}`,
    `Product: ${data.productName}`
  ].join("\n");

  localStorage.setItem(ORDER_KEY, formatted);
  orderExport.value = formatted;

  fetch("/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  }).catch(() => null);

  alert("Order confirmed! Our team will contact you shortly.");
});

copyOrderBtn.addEventListener("click", async () => {
  if (!orderExport.value.trim()) return;
  await navigator.clipboard.writeText(orderExport.value);
  copyOrderBtn.textContent = "Copied!";
  setTimeout(() => {
    copyOrderBtn.textContent = "Copy Order Data";
  }, 1200);
});

function loadLatestOrder() {
  orderExport.value = localStorage.getItem(ORDER_KEY) || "";
}

function startCountdown(hours = 24) {
  const countEl = document.getElementById("countdown");
  let end = Date.now() + hours * 60 * 60 * 1000;
  setInterval(() => {
    const diff = Math.max(0, end - Date.now());
    const h = String(Math.floor(diff / 1000 / 60 / 60)).padStart(2, "0");
    const m = String(Math.floor((diff / 1000 / 60) % 60)).padStart(2, "0");
    const s = String(Math.floor((diff / 1000) % 60)).padStart(2, "0");
    countEl.textContent = `Offer ends in: ${h}:${m}:${s}`;
    if (diff <= 0) end = Date.now() + hours * 60 * 60 * 1000;
  }, 1000);
}

function setupExitIntentPopup() {
  const popup = document.getElementById("exitPopup");
  const closePopup = document.getElementById("closePopup");
  let shown = false;

  document.addEventListener("mouseleave", (e) => {
    if (e.clientY > 10 || shown) return;
    shown = true;
    popup.classList.remove("hidden");
    popup.setAttribute("aria-hidden", "false");
  });

  closePopup.addEventListener("click", () => {
    popup.classList.add("hidden");
    popup.setAttribute("aria-hidden", "true");
  });

  popup.addEventListener("click", (e) => {
    if (e.target === popup) {
      popup.classList.add("hidden");
      popup.setAttribute("aria-hidden", "true");
    }
  });
}

renderProducts();
loadLatestOrder();
startCountdown();
setupExitIntentPopup();
