const loginSection = document.getElementById("loginSection");
const adminSection = document.getElementById("adminSection");
const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");
const logoutBtn = document.getElementById("logoutBtn");

const productForm = document.getElementById("productForm");
const dashboardList = document.getElementById("dashboardList");
const imageFileInput = document.getElementById("imageFileInput");
const imageUrlInput = document.getElementById("imageUrlInput");
const imagePreview = document.getElementById("imagePreview");
const imageStatus = document.getElementById("imageStatus");
const refreshMessagesBtn = document.getElementById("refreshMessagesBtn");
const messageSelect = document.getElementById("messageSelect");
const messageViewer = document.getElementById("messageViewer");

let products = [];

function setLoggedIn(loggedIn) {
  loginSection.hidden = loggedIn;
  adminSection.hidden = !loggedIn;
}

function updateImagePreview(value) {
  if (!value || !value.trim()) {
    imagePreview.hidden = true;
    imagePreview.src = "";
    imageStatus.textContent = "No image uploaded yet.";
    return;
  }
  imagePreview.hidden = false;
  imagePreview.src = value.trim();
  imageStatus.textContent = "Image uploaded successfully.";
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    credentials: "same-origin",
    ...options
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Request failed");
  }

  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) return response.json();
  return response.text();
}

async function loadProducts() {
  products = await request("/api/admin/products");
  renderDashboard();
}

async function loadMessages() {
  const files = await request("/api/admin/messages");
  const options = [`<option value="">Select a message</option>`]
    .concat(files.map((name) => `<option value="${name}">${name}</option>`));
  messageSelect.innerHTML = options.join("");
}

async function uploadImageFile(file) {
  const formData = new FormData();
  formData.append("image", file);
  const response = await fetch("/api/admin/upload", {
    method: "POST",
    body: formData,
    credentials: "same-origin"
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || "Image upload failed.");
  }
  const data = await response.json();
  return data.url;
}

function renderDashboard() {
  dashboardList.innerHTML = products
    .map(
      (p) => `
      <div class="dash-item">
        <div>
          <strong>${p.name}</strong>
          <p>${p.discountPrice} EGP | Stock: ${p.stock}</p>
        </div>
        <div class="dash-actions">
          <button class="btn btn-secondary edit-product" data-id="${p.id}" type="button">Edit</button>
          <button class="btn btn-secondary delete-product" data-id="${p.id}" type="button">Delete</button>
        </div>
      </div>`
    )
    .join("");
}

function fillForm(product) {
  productForm.id.value = product.id;
  productForm.name.value = product.name;
  productForm.description.value = product.description;
  productForm.originalPrice.value = product.originalPrice;
  productForm.discountPrice.value = product.discountPrice;
  productForm.stock.value = product.stock;
  productForm.badge.value = product.badge;
  productForm.image.value = product.image;
  updateImagePreview(product.image);
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(loginForm).entries());
  try {
    await request("/api/admin/login", { method: "POST", body: JSON.stringify(data) });
    setLoggedIn(true);
    loginMessage.textContent = "";
    await loadProducts();
    await loadMessages();
  } catch (error) {
    loginMessage.textContent = "Login failed. Check credentials.";
  }
});

logoutBtn.addEventListener("click", async () => {
  await request("/api/admin/logout", { method: "POST" });
  setLoggedIn(false);
});

productForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const values = Object.fromEntries(new FormData(productForm).entries());
  const existing = values.id ? products.find((p) => p.id === values.id) : null;
  const selectedFile = imageFileInput.files && imageFileInput.files[0];
  let imageValue = values.image && values.image.trim() ? values.image.trim() : (existing ? existing.image : "");

  if (selectedFile) {
    try {
      imageStatus.textContent = "Uploading image...";
      imageValue = await uploadImageFile(selectedFile);
      imageUrlInput.value = imageValue;
      updateImagePreview(imageValue);
    } catch (error) {
      imageStatus.textContent = `Image upload failed: ${error.message}`;
      alert(`Image upload failed: ${error.message}`);
      return;
    }
  }

  if (!imageValue) {
    alert("Please upload a t-shirt image first.");
    return;
  }

  const payload = {
    id: values.id,
    name: values.name.trim(),
    description: values.description.trim(),
    originalPrice: Number(values.originalPrice),
    discountPrice: Number(values.discountPrice),
    stock: Number(values.stock),
    badge: values.badge,
    image: imageValue
  };

  if (payload.id) {
    await request(`/api/admin/products/${payload.id}`, { method: "PUT", body: JSON.stringify(payload) });
  } else {
    await request("/api/admin/products", { method: "POST", body: JSON.stringify(payload) });
  }

  productForm.reset();
  imageFileInput.value = "";
  imageUrlInput.value = "";
  updateImagePreview("");
  await loadProducts();
});

dashboardList.addEventListener("click", async (e) => {
  const target = e.target;
  if (!(target instanceof HTMLElement)) return;
  const id = target.dataset.id;
  if (!id) return;

  if (target.classList.contains("edit-product")) {
    const product = products.find((p) => p.id === id);
    if (product) fillForm(product);
  }

  if (target.classList.contains("delete-product")) {
    await request(`/api/admin/products/${id}`, { method: "DELETE" });
    await loadProducts();
  }
});

imageFileInput.addEventListener("change", () => {
  const file = imageFileInput.files && imageFileInput.files[0];
  if (!file) {
    updateImagePreview(imageUrlInput.value);
    return;
  }
  imageStatus.textContent = "Image selected. It will upload when you save.";
  imagePreview.hidden = false;
  imagePreview.src = URL.createObjectURL(file);
});

refreshMessagesBtn.addEventListener("click", async () => {
  await loadMessages();
});

messageSelect.addEventListener("change", async () => {
  const file = messageSelect.value;
  if (!file) {
    messageViewer.value = "";
    return;
  }
  const text = await request(`/api/admin/messages/${encodeURIComponent(file)}`);
  messageViewer.value = String(text || "");
});

request("/api/admin/me")
  .then(async () => {
    setLoggedIn(true);
    await loadProducts();
    await loadMessages();
  })
  .catch(() => setLoggedIn(false));
