const API = '/api';
const $ = (id) => document.getElementById(id);

const state = {
  token: localStorage.getItem('token'),
  user: JSON.parse(localStorage.getItem('user') || 'null'),
  categories: [],
  foods: [],
  activeCategory: '',
  search: '',
  cart: JSON.parse(localStorage.getItem('cart') || '[]'),
  editingFoodId: null,
  authMode: 'login'
};

function esc(text) {
  const div = document.createElement('div');
  div.textContent = text == null ? '' : String(text);
  return div.innerHTML;
}
const money = (n) => '$' + Number(n).toFixed(2);
const statusLabel = (s) => esc(String(s).replace(/_/g, ' '));

function toast(message, isError) {
  const el = document.createElement('div');
  el.className = 'toast' + (isError ? ' err' : '');
  el.textContent = message;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function setLoading(on) { $('loading').hidden = !on; }

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (state.token) headers.Authorization = 'Bearer ' + state.token;
  let res;
  try {
    res = await fetch(API + path, { ...options, headers });
  } catch (e) {
    throw new Error('Cannot reach the server. Is it running on port 3000?');
  }
  const data = await res.json().catch(() => null);
  if (data === null) {
    throw new Error('The server did not return API data (status ' + res.status + '). Open this site at http://localhost:3000 after running "npm start".');
  }
  if (!res.ok) {
    if (res.status === 401 && state.token) logout(true);
    throw new Error(data.message || 'Request failed.');
  }
  return data;
}

function imageHtml(url) {
  if (url && /^(https?:\/\/|\/uploads\/)/i.test(url)) {
    return '<img src="' + esc(url) + '" alt="" loading="lazy" onerror="this.parentNode.textContent=\'\uD83C\uDF7D\uFE0F\'">';
  }
  return '\uD83C\uDF7D\uFE0F';
}

const views = ['menu', 'orders', 'profile', 'dashboard', 'deliveries'];

function showView(name) {
  if (name === 'orders' && !(state.user && state.user.role === 'customer')) name = 'menu';
  if (name === 'dashboard' && !(state.user && state.user.role === 'seller')) name = 'menu';
  if (name === 'deliveries' && !(state.user && state.user.role === 'driver')) name = 'menu';
  if (name === 'profile' && !state.user) name = 'menu';
  views.forEach((v) => { $('view-' + v).hidden = v !== name; });
  document.querySelectorAll('.nav-links button').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  $('navLinks').classList.remove('open');
  window.scrollTo(0, 0);
  if (name === 'menu') loadFoods();
  if (name === 'orders') loadOrders();
  if (name === 'profile') fillProfile();
  if (name === 'dashboard') { loadSellerFoods(); loadSellerOrders(); }
  if (name === 'deliveries') loadDeliveries();
}

function updateNav() {
  const user = state.user;
  const isSeller = user && user.role === 'seller';
  const isDriver = user && user.role === 'driver';
  $('navOrders').hidden = !(user && user.role === 'customer');
  $('navDashboard').hidden = !isSeller;
  $('navDeliveries').hidden = !isDriver;
  $('navProfile').hidden = !user;
  $('loginBtn').hidden = !!user;
  $('registerBtn').hidden = !!user;
  $('logoutBtn').hidden = !user;
  $('cartBtn').hidden = !!(isSeller || isDriver);
  $('cartCount').textContent = state.cart.reduce((sum, i) => sum + i.qty, 0);
}

function openModal(id) { $(id).hidden = false; }
function closeModals() {
  document.querySelectorAll('.modal').forEach((m) => { m.hidden = true; });
  closeCart();
}

function setAuthMode(mode) {
  state.authMode = mode;
  const reg = mode === 'register';
  $('authTitle').textContent = reg ? 'Create account' : 'Log in';
  $('authSubmit').textContent = reg ? 'Sign up' : 'Log in';
  $('registerOnly').hidden = !reg;
  $('aName').required = reg;
  $('authSwitchText').textContent = reg ? 'Already have an account?' : 'No account yet?';
  $('authSwitch').textContent = reg ? 'Log in' : 'Sign up';
  $('authError').textContent = '';
}

function openAuth(mode) { setAuthMode(mode); openModal('authModal'); $('aEmail').focus(); }

function saveSession(data) {
  state.token = data.token;
  state.user = data.user;
  localStorage.setItem('token', data.token);
  localStorage.setItem('user', JSON.stringify(data.user));
}

function logout(expired) {
  state.token = null;
  state.user = null;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  stopNotifications();
  updateNav();
  showView('menu');
  toast(expired ? 'Session expired. Please log in again.' : 'You are logged out.');
}

$('authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('authError').textContent = '';
  const register = state.authMode === 'register';
  const body = { email: $('aEmail').value, password: $('aPassword').value };
  if (register) { body.name = $('aName').value; body.role = $('aRole').value; }
  setLoading(true);
  try {
    const data = await api(register ? '/auth/register' : '/auth/login', { method: 'POST', body: JSON.stringify(body) });
    saveSession(data);
    $('authForm').reset();
    closeModals();
    updateNav();
    startNotifications();
    toast(register ? 'Account created. Welcome!' : 'Welcome back, ' + data.user.name + '!');
    showView({ seller: 'dashboard', driver: 'deliveries' }[data.user.role] || 'menu');
  } catch (err) {
    $('authError').textContent = err.message;
  } finally {
    setLoading(false);
  }
});

async function loadCategories() {
  try {
    state.categories = await api('/categories');
  } catch (err) { toast(err.message, true); }
  renderChips();
  $('fCategory').innerHTML = state.categories.map((c) => '<option value="' + c.id + '">' + esc(c.name) + '</option>').join('');
}

function renderChips() {
  const all = [{ id: '', name: 'All' }, { id: 'popular', name: 'Most Popular' }].concat(state.categories);
  $('chips').innerHTML = all.map((c) =>
    '<button class="chip' + (String(c.id) === String(state.activeCategory) ? ' active' : '') + '" data-cat="' + c.id + '">' + esc(c.name) + '</button>'
  ).join('');
}

async function loadFoods() {
  const params = new URLSearchParams();
  if (state.activeCategory === 'popular') params.set('sort', 'popular');
  else if (state.activeCategory) params.set('category_id', state.activeCategory);
  if (state.search) params.set('search', state.search);
  $('foodGrid').innerHTML = '';
  setLoading(true);
  try {
    state.foods = await api('/foods?' + params.toString());
    renderFoods();
  } catch (err) {
    $('foodGrid').innerHTML = '<p class="empty">' + esc(err.message) + '</p>';
  } finally {
    setLoading(false);
  }
}

function renderFoods() {
  const isSeller = state.user && state.user.role !== 'customer';
  if (state.foods.length === 0) {
    $('foodGrid').innerHTML = '<p class="empty">No food found. Try another category or search. (Most Popular fills up after customers place orders.)</p>';
    return;
  }
  $('foodGrid').innerHTML = state.foods.map((f) =>
    '<article class="food">' +
      '<div class="food-img">' + imageHtml(f.image_url) + '</div>' +
      '<div class="food-body">' +
        '<span class="tag">' + esc(f.category_name) + ' &middot; by ' + esc(f.seller_name) +
          (Number(f.total_sold) > 0 ? ' &middot; ' + Number(f.total_sold) + ' sold' : '') + '</span>' +
        '<h3>' + esc(f.name) + '</h3>' +
        '<p class="food-desc">' + esc(f.description || '') + '</p>' +
        '<div class="food-foot"><span class="price">' + money(f.price) + '</span>' +
        (isSeller ? '' : '<button class="btn btn-primary btn-small" data-add="' + f.id + '">Add to cart</button>') +
        '</div>' +
      '</div>' +
    '</article>'
  ).join('');
}

$('chips').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-cat]');
  if (!chip) return;
  state.activeCategory = chip.dataset.cat;
  renderChips();
  loadFoods();
});

$('searchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  state.search = $('searchInput').value.trim();
  loadFoods();
});

$('foodGrid').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-add]');
  if (!btn) return;
  const food = state.foods.find((f) => f.id === Number(btn.dataset.add));
  if (!food) return;
  const line = state.cart.find((i) => i.id === food.id);
  if (line) { line.qty = Math.min(line.qty + 1, 20); }
  else { state.cart.push({ id: food.id, name: food.name, price: Number(food.price), qty: 1 }); }
  saveCart();
  toast(food.name + ' added to cart.');
});

function saveCart() {
  localStorage.setItem('cart', JSON.stringify(state.cart));
  updateNav();
  renderCart();
}

function openCart() {
  renderCart();
  $('cartAddress').value = $('cartAddress').value || (state.user && state.user.address) || '';
  $('cartDrawer').hidden = false;
  $('backdrop').hidden = false;
}
function closeCart() { $('cartDrawer').hidden = true; $('backdrop').hidden = true; }

function renderCart() {
  const empty = state.cart.length === 0;
  $('cartFoot').hidden = empty;
  if (empty) {
    $('cartItems').innerHTML = '<p class="empty">Your cart is empty.<br>Add something tasty from the menu.</p>';
    return;
  }
  $('cartItems').innerHTML = state.cart.map((i) =>
    '<div class="cart-line">' +
      '<span>' + esc(i.name) + '</span><b>' + money(i.price * i.qty) + '</b>' +
      '<div class="qty"><button data-dec="' + i.id + '" aria-label="Less">&minus;</button><span>' + i.qty +
      '</span><button data-inc="' + i.id + '" aria-label="More">+</button></div>' +
      '<button class="link" data-rm="' + i.id + '">Remove</button>' +
    '</div>'
  ).join('');
  $('cartTotal').textContent = money(state.cart.reduce((s, i) => s + i.price * i.qty, 0));
}

$('cartItems').addEventListener('click', (e) => {
  const t = e.target;
  const id = Number(t.dataset.dec || t.dataset.inc || t.dataset.rm);
  const line = state.cart.find((i) => i.id === id);
  if (!line) return;
  if (t.dataset.inc) line.qty = Math.min(line.qty + 1, 20);
  if (t.dataset.dec) line.qty -= 1;
  if (t.dataset.rm || line.qty < 1) state.cart = state.cart.filter((i) => i.id !== id);
  saveCart();
});

$('checkoutBtn').addEventListener('click', async () => {
  $('cartError').textContent = '';
  if (!state.user) { closeCart(); toast('Please log in to place your order.', true); openAuth('login'); return; }
  const address = $('cartAddress').value.trim();
  if (address.length < 5) { $('cartError').textContent = 'Please enter your delivery address.'; return; }
  setLoading(true);
  try {
    const data = await api('/orders', {
      method: 'POST',
      body: JSON.stringify({ delivery_address: address, items: state.cart.map((i) => ({ food_id: i.id, quantity: i.qty })) })
    });
    state.cart = [];
    saveCart();
    closeCart();
    toast('Order #' + data.order.id + ' placed! Total ' + money(data.order.total_price));
    showView('orders');
  } catch (err) {
    $('cartError').textContent = err.message;
  } finally {
    setLoading(false);
  }
});

async function loadOrders() {
  $('ordersList').innerHTML = '';
  setLoading(true);
  try {
    const orders = await api('/orders/my');
    if (orders.length === 0) {
      $('ordersList').innerHTML = '<p class="empty">You have not placed any orders yet.</p>';
      return;
    }
    $('ordersList').innerHTML = orders.map((o) =>
      '<div class="order">' +
        '<div class="order-head"><b>Order #' + o.id + '</b><span class="status">' + statusLabel(o.status) + '</span></div>' +
        (o.driver_name ? '<div class="tag">Driver: ' + esc(o.driver_name) + '</div>' : '') +
        '<div class="tag">' + new Date(o.created_at).toLocaleString() + ' &middot; ' + esc(o.delivery_address) + '</div>' +
        '<ul>' + o.items.map((i) => '<li>' + i.quantity + ' &times; ' + esc(i.food_name) + ' (' + money(i.unit_price) + ')</li>').join('') + '</ul>' +
        '<p><b>Total: ' + money(o.total_price) + '</b></p>' +
        (o.status === 'pending' ? '<button class="btn btn-danger btn-small" data-cancel-order="' + o.id + '">Cancel order</button>' : '') +
      '</div>'
    ).join('');
  } catch (err) {
    $('ordersList').innerHTML = '<p class="empty">' + esc(err.message) + '</p>';
  } finally {
    setLoading(false);
  }
}


$('ordersList').addEventListener('click', async (e) => {
  const button = e.target.closest('[data-cancel-order]');
  if (!button) return;
  const orderId = button.dataset.cancelOrder;
  if (!confirm('Cancel order #' + orderId + '?')) return;
  button.disabled = true;
  try {
    const data = await api('/orders/' + orderId + '/cancel', { method: 'PUT' });
    toast(data.message);
    await loadOrders();
  } catch (err) {
    toast(err.message, true);
    button.disabled = false;
  }
});

async function fillProfile() {
  try {
    const u = await api('/users/me');
    $('pEmail').value = u.email;
    $('pRole').value = u.role;
    $('pName').value = u.name;
    $('pPhone').value = u.phone || '';
    $('pAddress').value = u.address || '';
  } catch (err) { toast(err.message, true); }
}

$('profileForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  setLoading(true);
  try {
    const data = await api('/users/me', {
      method: 'PUT',
      body: JSON.stringify({ name: $('pName').value, phone: $('pPhone').value, address: $('pAddress').value })
    });
    state.user = data.user;
    localStorage.setItem('user', JSON.stringify(data.user));
    toast(data.message);
  } catch (err) {
    toast(err.message, true);
  } finally {
    setLoading(false);
  }
});

async function loadSellerFoods() {
  $('sellerList').innerHTML = '';
  setLoading(true);
  try {
    const foods = await api('/foods/mine');
    state.myFoods = foods;
    if (foods.length === 0) {
      $('sellerList').innerHTML = '<p class="empty">You have no food listings yet. Click "Add new food".</p>';
      return;
    }
    $('sellerList').innerHTML = foods.map((f) =>
      '<div class="listing">' +
        '<div class="thumb">' + imageHtml(f.image_url) + '</div>' +
        '<div class="info"><b>' + esc(f.name) + '</b><br><span class="tag">' + esc(f.category_name) + ' &middot; ' +
          (f.is_available ? 'Available' : 'Hidden') + '</span></div>' +
        '<span class="price">' + money(f.price) + '</span>' +
        '<div class="actions"><button class="btn btn-outline btn-small" data-edit="' + f.id + '">Edit</button>' +
        '<button class="btn btn-danger btn-small" data-del="' + f.id + '">Delete</button></div>' +
      '</div>'
    ).join('');
  } catch (err) {
    $('sellerList').innerHTML = '<p class="empty">' + esc(err.message) + '</p>';
  } finally {
    setLoading(false);
  }
}

async function loadSellerOrders() {
  $('sellerOrders').innerHTML = '';
  try {
    const orders = await api('/orders/seller');
    if (orders.length === 0) {
      $('sellerOrders').innerHTML = '<p class="empty">No customer orders yet.</p>';
      return;
    }
    const statuses = ['pending', 'preparing', 'ready', 'cancelled'];
    $('sellerOrders').innerHTML = orders.map((o) =>
      '<div class="order">' +
        '<div class="order-head"><b>Order #' + o.id + ' &middot; ' + esc(o.customer_name) + '</b>' +
        (o.driver_id
          ? '<span class="status">' + statusLabel(o.status) + ' &middot; Driver: ' + esc(o.driver_name) + '</span>'
          : '<select data-status="' + o.id + '" aria-label="Order status">' +
            statuses.map((s) => '<option value="' + s + '"' + (s === o.status ? ' selected' : '') + '>' + s + '</option>').join('') +
            '</select>') + '</div>' +
        '<div class="tag">' + new Date(o.created_at).toLocaleString() + ' &middot; ' + esc(o.delivery_address) +
          (o.customer_phone ? ' &middot; ' + esc(o.customer_phone) : '') + '</div>' +
        '<ul>' + o.items.map((i) => '<li>' + i.quantity + ' &times; ' + esc(i.food_name) + '</li>').join('') + '</ul>' +
        '<p><b>Your items: ' + money(o.seller_total) + '</b></p>' +
      '</div>'
    ).join('');
  } catch (err) {
    $('sellerOrders').innerHTML = '<p class="empty">' + esc(err.message) + '</p>';
  }
}

$('sellerOrders').addEventListener('change', async (e) => {
  const id = e.target.dataset.status;
  if (!id) return;
  try {
    const data = await api('/orders/' + id + '/status', { method: 'PUT', body: JSON.stringify({ status: e.target.value }) });
    toast(data.message);
  } catch (err) {
    toast(err.message, true);
    loadSellerOrders();
  }
});

function showPreview(url) {
  $('fPreview').hidden = !url;
  $('fPreview').innerHTML = url ? imageHtml(url) : '';
}

$('fImage').addEventListener('change', () => {
  const file = $('fImage').files[0];
  if (!file) { showPreview(state.currentImage); return; }
  if (file.size > 2 * 1024 * 1024) {
    $('foodError').textContent = 'The image must be smaller than 2 MB.';
    $('fImage').value = '';
    return;
  }
  $('foodError').textContent = '';
  $('fPreview').hidden = false;
  $('fPreview').innerHTML = '';
  const img = document.createElement('img');
  img.alt = '';
  img.src = URL.createObjectURL(file);
  $('fPreview').appendChild(img);
});

async function readAsDataUrl(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch (err) {
    throw new Error('Could not open this image file.');
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image resizing is not supported by this browser.');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 800, 800);

    const scale = Math.min(800 / bitmap.width, 800 / bitmap.height);
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const x = Math.floor((800 - width) / 2);
    const y = Math.floor((800 - height) / 2);
    ctx.drawImage(bitmap, x, y, width, height);

    return canvas.toDataURL('image/jpeg', 0.92);
  } finally {
    bitmap.close();
  }
}

function openFoodForm(food) {
  state.editingFoodId = food ? food.id : null;
  $('foodModalTitle').textContent = food ? 'Edit food' : 'Add food';
  $('foodError').textContent = '';
  $('fName').value = food ? food.name : '';
  $('fCategory').value = food ? food.category_id : (state.categories[0] ? state.categories[0].id : '');
  $('fPrice').value = food ? food.price : '';
  $('fDesc').value = food ? (food.description || '') : '';
  $('fImage').value = '';
  state.currentImage = food ? food.image_url : null;
  showPreview(state.currentImage);
  $('fAvailable').checked = food ? !!food.is_available : true;
  openModal('foodModal');
}

$('addFoodBtn').addEventListener('click', () => openFoodForm(null));

$('sellerList').addEventListener('click', async (e) => {
  const editId = e.target.dataset.edit;
  const delId = e.target.dataset.del;
  if (editId) openFoodForm(state.myFoods.find((f) => f.id === Number(editId)));
  if (delId && confirm('Delete this food listing?')) {
    setLoading(true);
    try {
      const data = await api('/foods/' + delId, { method: 'DELETE' });
      toast(data.message);
      loadSellerFoods();
    } catch (err) {
      toast(err.message, true);
    } finally {
      setLoading(false);
    }
  }
});

$('foodForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('foodError').textContent = '';
  const body = {
    name: $('fName').value,
    category_id: Number($('fCategory').value),
    price: Number($('fPrice').value),
    description: $('fDesc').value,
    image_url: state.currentImage || '',
    is_available: $('fAvailable').checked
  };
  const editing = state.editingFoodId;
  setLoading(true);
  try {
    const file = $('fImage').files[0];
    if (file) {
      const upload = await api('/foods/image', { method: 'POST', body: JSON.stringify({ image: await readAsDataUrl(file) }) });
      body.image_url = upload.image_url;
    }
    const data = await api(editing ? '/foods/' + editing : '/foods', { method: editing ? 'PUT' : 'POST', body: JSON.stringify(body) });
    closeModals();
    toast(data.message);
    loadSellerFoods();
  } catch (err) {
    $('foodError').textContent = err.message;
  } finally {
    setLoading(false);
  }
});

function deliveryCard(o, mine) {
  const shops = [...new Set(o.items.map((i) => i.seller_name).filter(Boolean))];
  let button = '';
  if (!mine) button = '<button class="btn btn-primary btn-small" data-accept="' + o.id + '">Accept delivery</button>';
  else if (o.status === 'ready') button = '<button class="btn btn-primary btn-small" data-go="on_the_way" data-id="' + o.id + '">Picked up, on the way</button>';
  else if (o.status === 'on_the_way') button = '<button class="btn btn-accent btn-small" data-go="delivered" data-id="' + o.id + '">Mark delivered</button>';
  return '<div class="order">' +
    '<div class="order-head"><b>Order #' + o.id + '</b><span class="status">' + statusLabel(o.status) + '</span></div>' +
    '<div class="tag">Pick up from: ' + esc(shops.join(', ') || 'shop') + '</div>' +
    '<div class="tag">Deliver to: ' + esc(o.customer_name) + ' &middot; ' + esc(o.delivery_address) +
      (o.customer_phone ? ' &middot; ' + esc(o.customer_phone) : '') + '</div>' +
    '<ul>' + o.items.map((i) => '<li>' + i.quantity + ' &times; ' + esc(i.food_name) + '</li>').join('') + '</ul>' +
    '<div class="row-between"><b>Order total: ' + money(o.total_price) + '</b>' + button + '</div>' +
  '</div>';
}

async function loadDeliveries() {
  $('availableList').innerHTML = '';
  $('myDeliveries').innerHTML = '';
  setLoading(true);
  try {
    const available = await api('/orders/driver/available');
    const mine = await api('/orders/driver/mine');
    $('availableList').innerHTML = available.length
      ? available.map((o) => deliveryCard(o, false)).join('')
      : '<p class="empty">No orders are ready for delivery right now.</p>';
    $('myDeliveries').innerHTML = mine.length
      ? mine.map((o) => deliveryCard(o, true)).join('')
      : '<p class="empty">You have not accepted any deliveries yet.</p>';
  } catch (err) {
    toast(err.message, true);
  } finally {
    setLoading(false);
  }
}

$('view-deliveries').addEventListener('click', async (e) => {
  const accept = e.target.dataset.accept;
  const go = e.target.dataset.go;
  if (!accept && !go) return;
  setLoading(true);
  try {
    const data = accept
      ? await api('/orders/' + accept + '/accept', { method: 'PUT' })
      : await api('/orders/' + e.target.dataset.id + '/driver-status', { method: 'PUT', body: JSON.stringify({ status: go }) });
    toast(data.message);
  } catch (err) {
    toast(err.message, true);
  } finally {
    setLoading(false);
    loadDeliveries();
  }
});

let notifTimer = null;
let lastNotifId = 0;

function renderNotifications(list) {
  $('notifList').innerHTML = list.length
    ? list.map((n) =>
        '<button type="button" class="notif-item' + (n.is_read ? '' : ' unread') + '" data-notification-open>' + esc(n.message) +
        '<small>' + new Date(n.created_at).toLocaleString() + '</small></button>').join('')
    : '<p class="empty">No notifications yet.</p>';
}

async function loadNotifications() {
  if (!state.user) return;
  try {
    const data = await api('/notifications');
    $('bellCount').textContent = data.unread;
    $('bellCount').hidden = data.unread === 0;
    renderNotifications(data.notifications);
    const newest = data.notifications[0];
    if (newest && newest.id > lastNotifId) {
      if (lastNotifId !== 0 && !newest.is_read) toast(newest.message);
      lastNotifId = newest.id;
    }
  } catch (err) { /* ignore: the next check will try again */ }
}

function startNotifications() {
  stopNotifications();
  if (!state.user) return;
  $('bellWrap').hidden = false;
  lastNotifId = 0;
  loadNotifications();
  notifTimer = setInterval(loadNotifications, 15000);
}

function stopNotifications() {
  clearInterval(notifTimer);
  notifTimer = null;
  $('bellWrap').hidden = true;
  $('notifPanel').hidden = true;
}

$('bellBtn').addEventListener('click', () => { $('notifPanel').hidden = !$('notifPanel').hidden; });
$('notifList').addEventListener('click', async (e) => {
  const item = e.target.closest('[data-notification-open]');
  if (!item || !state.user) return;
  try {
    await api('/notifications/read-all', { method: 'PUT' });
  } catch (err) {
    toast(err.message, true);
  }
  $('notifPanel').hidden = true;
  const destination = { seller: 'dashboard', driver: 'deliveries', customer: 'orders' }[state.user.role] || 'menu';
  showView(destination);
  loadNotifications();
});
$('markRead').addEventListener('click', async () => {
  try {
    await api('/notifications/read-all', { method: 'PUT' });
    loadNotifications();
  } catch (err) { toast(err.message, true); }
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('#bellWrap')) $('notifPanel').hidden = true;
});

document.querySelectorAll('[data-view]').forEach((el) => {
  el.addEventListener('click', (e) => { e.preventDefault(); showView(el.dataset.view); });
});
document.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', closeModals));
$('backdrop').addEventListener('click', closeCart);
$('loginBtn').addEventListener('click', () => openAuth('login'));
$('registerBtn').addEventListener('click', () => openAuth('register'));
$('logoutBtn').addEventListener('click', () => logout(false));
$('cartBtn').addEventListener('click', openCart);
$('authSwitch').addEventListener('click', () => setAuthMode(state.authMode === 'login' ? 'register' : 'login'));
$('burger').addEventListener('click', () => $('navLinks').classList.toggle('open'));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModals(); });

(async function init() {
  updateNav();
  startNotifications();
  await loadCategories();
  showView('menu');
})();
