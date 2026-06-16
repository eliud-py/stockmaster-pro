// CONFIGURACIÓN GLOBAL
const API_URL = 'http://localhost:3000/api';
let currentUser = null;
let currentStore = null;
let currentPage = 'dashboard';
let cart = [];

let data = {
    users: [], stores: [], categories: [], products: [],
    sales: [], purchases: [], expenses: [], suppliers: [], logs: [], stock: {},
    alerts: []
};

// SESSION
function saveLocalData() {
    localStorage.setItem('smp_session', JSON.stringify({
        currentUserId: currentUser?.id,
        currentStoreId: currentStore?.id,
        expiresAt: Date.now() + 8 * 60 * 60 * 1000
    }));
}

function loadLocalSession() {
    try {
        const session = JSON.parse(localStorage.getItem('smp_session'));
        if (!session) return null;
        if (session.expiresAt && session.expiresAt < Date.now()) {
            localStorage.removeItem('smp_session');
            localStorage.removeItem('smp_token');
            return null;
        }
        return session;
    } catch { return null; }
}
// Escapa HTML para prevenir XSS
function safe(str) {
    if (str == null) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function safeImg(src) {
    if (!src) return '';
    const s = String(src).trim();
    if (s.startsWith('data:image/')) return s;
    if (/^https?:\/\//i.test(s)) return safe(s);
    return '';
}

// API
async function apiCall(endpoint, method = 'GET', body = null) {
    const config = {
        method,
        credentials: 'include',   // envía la cookie smp_token automáticamente
        headers: { 'Content-Type': 'application/json' }
    };
    if (body) config.body = JSON.stringify(body);
    try {
        const response = await fetch(`${API_URL}/${endpoint}`, config);
        if (response.status === 401) {
            logout();
            throw new Error('Sesion expirada. Por favor inicia sesion de nuevo.');
        }
        if (!response.ok) { const e = await response.json(); throw new Error(e.message || 'Error'); }
        return await response.json();
    } catch (error) {
        console.error(`Error en ${endpoint}:`, error);
        showToast(error.message, 'error');
        throw error;
    }
}
async function loadData() {
    try {
        const [users, stores, categories, products, suppliers, logs] = await Promise.all([
            apiCall('users'), apiCall('stores'), apiCall('categories'),
            apiCall('products'), apiCall('suppliers'), apiCall('logs')
        ]);
        data.users = users; data.stores = stores; data.categories = categories;
        data.products = products; data.suppliers = suppliers; data.logs = logs;
        // Cargar alertas
        try { data.alerts = await apiCall('alerts'); } catch { data.alerts = []; }

        const session = loadLocalSession();
        if (session?.currentUserId) {
            const user = data.users.find(u => u.id === session.currentUserId);
            if (user) {
                currentUser = user;
                currentStore = session.currentStoreId
                    ? data.stores.find(s => s.id === session.currentStoreId)
                    : (user.storeId ? data.stores.find(s => s.id === user.storeId) : data.stores[0]);
                return true;
            }
        }
        return false;
    } catch (error) {
        showToast('Error conectando con el servidor', 'error');
        return false;
    }
}

// UTILIDADES
function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast ${type}`;
    toast.style.display = 'block';
    setTimeout(() => { toast.style.display = 'none'; }, 3000);
}

async function addLog(action, detail) {
    try {
        const saved = await apiCall('logs', 'POST', {
            date: new Date().toISOString(), user: currentUser?.name,
            role: currentUser?.role, store: currentStore?.name, action, detail
        });
        data.logs.unshift(saved);
    } catch {}
}

function getStock(storeId, productId) {
    return data.stock[`${storeId}_${productId}`] || 0;
}

function formatNumber(num) {
    return new Intl.NumberFormat('es-NI', { style: 'currency', currency: 'NIO' }).format(num || 0);
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    const part = String(dateStr).split('T')[0];
    const [y, m, d] = part.split('-');
    return `${d}/${m}/${y}`;
}

function can(permission) {
    if (!currentUser) return false;
    if (currentUser.role === 'admin') return true;
    if (currentUser.role === 'store_admin' && permission !== 'delete') return true;
    if (currentUser.role === 'seller' && permission === 'sell') return true;
    return false;
}

// LOGIN
document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    try {
        const response = await apiCall('auth/login', 'POST', { email, password });
        if (response.user) {
            currentUser = response.user;
            
            currentStore = currentUser.storeId
                ? data.stores.find(s => s.id === currentUser.storeId)
                : data.stores[0];
            saveLocalData();
            await addLog('LOGIN', `Inicio de sesion - ${currentUser.name}`);
            document.getElementById('loginScreen').style.display = 'none';
            document.getElementById('mainSystem').style.display = 'block';
            initUI();
            // Redirigir según rol
            if (currentUser.role === 'seller') loadPage('pos');
            else loadPage('dashboard');
            showToast(`Bienvenido ${currentUser.name}!`);
        }
    } catch {}
});

function logout() {
    const wasLoggedIn = !!currentUser;
    if (wasLoggedIn) {
        addLog('LOGOUT', `Cierre de sesion - ${currentUser?.name}`);
        apiCall('auth/logout', 'POST').catch(() => {});
    }
    currentUser = null; currentStore = null; cart = [];
    localStorage.removeItem('smp_session');
    document.getElementById('loginScreen').style.display = 'flex';
    document.getElementById('mainSystem').style.display = 'none';
    if (wasLoggedIn) showToast('Sesion cerrada');
}
// INTERFAZ
function initUI() {
    document.getElementById('sidebarUserName').textContent = currentUser.name;
    document.getElementById('sidebarUserRole').textContent =
        currentUser.role === 'admin' ? 'Administrador' :
        currentUser.role === 'store_admin' ? 'Admin de Tienda' : 'Vendedor';
    document.getElementById('userStoreDisplay').textContent = currentStore?.name || 'Todas las tiendas';

    const avatar = document.querySelector('.avatar');
    if (avatar) {
        if (currentUser.photo) {
           avatar.innerHTML = `<img src="${safeImg(currentUser.photo)}" style="width:60px;height:60px;border-radius:50%;object-fit:cover;cursor:pointer;" onclick="triggerPhotoUpload()" title="Cambiar foto">`;
        } else {
            avatar.innerHTML = `<i class="fas fa-user-circle" style="cursor:pointer;" onclick="triggerPhotoUpload()" title="Agregar foto"></i>`;
        }
    }

    const storeSelect = document.getElementById('tiendaActualSelect');
    storeSelect.innerHTML = '';
    if (currentUser.role === 'admin') {
        data.stores.forEach(s => {
            const opt = document.createElement('option');
            opt.value = s.id; opt.textContent = s.name;
            if (currentStore && s.id === currentStore.id) opt.selected = true;
            storeSelect.appendChild(opt);
        });
        document.getElementById('storeSelector').style.display = 'flex';
        document.getElementById('currentStoreDisplay').style.display = 'none';
    } else {
        document.getElementById('storeSelector').style.display = 'none';
        document.getElementById('currentStoreDisplay').style.display = 'flex';
        document.getElementById('userStoreDisplay').textContent = currentStore?.name || '';
    }

    const nav = document.getElementById('sidebarNav');
    nav.innerHTML = '';

    const menuItems = [
        { id: 'dashboard', icon: 'fas fa-chart-line', name: 'Dashboard', roles: ['admin', 'store_admin'] },
        { id: 'pos', icon: 'fas fa-cash-register', name: 'Punto de Venta', roles: ['seller', 'store_admin'] },
        { id: 'categories', icon: 'fas fa-tags', name: 'Categorias', roles: ['admin', 'store_admin'] },
        { id: 'products', icon: 'fas fa-boxes', name: 'Productos', roles: ['admin', 'store_admin'] },
        { id: 'purchases', icon: 'fas fa-truck', name: 'Compras', roles: ['admin', 'store_admin'] },
        { id: 'sales', icon: 'fas fa-receipt', name: 'Ventas', roles: ['admin', 'store_admin'] },
        { id: 'expenses', icon: 'fas fa-wallet', name: 'Gastos', roles: ['admin', 'store_admin'] },
        { id: 'suppliers', icon: 'fas fa-handshake', name: 'Proveedores', roles: ['admin', 'store_admin'] },
        { id: 'stores', icon: 'fas fa-store', name: 'Tiendas', roles: ['admin'] },
        { id: 'users', icon: 'fas fa-users', name: 'Usuarios', roles: ['admin'] },
        { id: 'reports', icon: 'fas fa-chart-bar', name: 'Reportes', roles: ['admin', 'store_admin'] },
        { id: 'logs', icon: 'fas fa-scroll', name: 'Logs', roles: ['admin'] }
    ];

    menuItems.forEach(item => {
        if (item.roles.includes(currentUser.role)) {
            const el = document.createElement('div');
            el.className = 'nav-item';
            el.innerHTML = `<i class="${item.icon}"></i><span>${item.name}</span>`;
            el.onclick = () => loadPage(item.id);
            nav.appendChild(el);
        }
    });

    document.getElementById('menuToggle').onclick = () => {
        document.getElementById('sidebar').classList.toggle('mobile-open');
    };

    // Actualizar campana de alertas
    renderAlertBell();
}

async function cambiarTienda() {
    const id = parseInt(document.getElementById('tiendaActualSelect').value);
    currentStore = data.stores.find(s => s.id === id);
    saveLocalData();
    loadPage(currentPage);
}

function loadPage(page) {
    currentPage = page;
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
        if (item.querySelector('span')?.textContent === getPageName(page)) item.classList.add('active');
    });
    document.getElementById('sidebar').classList.remove('mobile-open');
    switch(page) {
        case 'dashboard': renderDashboard(); break;
        case 'pos': renderPOS(); break;
        case 'categories': renderCategories(); break;
        case 'products': renderProducts(); break;
        case 'purchases': renderPurchases(); break;
        case 'sales': renderSales(); break;
        case 'expenses': renderExpenses(); break;
        case 'suppliers': renderSuppliers(); break;
        case 'stores': renderStores(); break;
        case 'users': renderUsers(); break;
        case 'reports': renderReports(); break;
        case 'logs': renderLogs(); break;
    }
}

function getPageName(page) {
    const names = {
        dashboard: 'Dashboard', pos: 'Punto de Venta', categories: 'Categorias',
        products: 'Productos', purchases: 'Compras', sales: 'Ventas',
        expenses: 'Gastos', suppliers: 'Proveedores', stores: 'Tiendas',
        users: 'Usuarios', reports: 'Reportes', logs: 'Logs'
    };
    return names[page] || page;
}

// DASHBOARD (Admin y Store Admin)
async function renderDashboard() {
    const container = document.getElementById('pageContent');
    try {
        const params = new URLSearchParams();
        if (currentUser.role !== 'admin' && currentStore) params.append('storeId', currentStore.id);

        const [sales, purchases, expenses, stockData] = await Promise.all([
            apiCall(`sales?${params}`), apiCall(`purchases?${params}`),
           apiCall(`expenses?${params}`), apiCall(currentStore?.id ? `stock?storeId=${currentStore.id}` : 'stock')
        ]);

        data.sales = sales; data.purchases = purchases; data.expenses = expenses;
        stockData.forEach(item => { data.stock[`${item.storeId}_${item.productId}`] = item.quantity; });

        const totalSales = sales.reduce((s, i) => s + i.total, 0);
        const totalPurchases = purchases.reduce((s, i) => s + i.total, 0);
        const totalExpenses = expenses.reduce((s, i) => s + i.amount, 0);
        const profit = totalSales - totalPurchases - totalExpenses;

        // Ventas de hoy
        const today = new Date().toISOString().split('T')[0];
        const todaySales = sales.filter(s => String(s.date).split('T')[0] === today);
        const todayTotal = todaySales.reduce((s, i) => s + i.total, 0);

        const lowStock = currentStore ? data.products.filter(p => {
            const stock = getStock(currentStore.id, p.id);
            return p.active && stock < p.minStock;
        }).map(p => ({ ...p, stock: getStock(currentStore.id, p.id) })) : [];

        // Top productos
        const productSales = {};
        sales.forEach(s => { productSales[s.product] = (productSales[s.product] || 0) + s.qty; });
        const topProducts = Object.entries(productSales).sort((a,b) => b[1]-a[1]).slice(0,5);

        container.innerHTML = `
            <div class="dashboard-grid">
                <div class="stat-card">
                    <div class="stat-icon"><i class="fas fa-chart-line"></i></div>
                    <div class="stat-info"><h3>${formatNumber(totalSales)}</h3><p>Ventas Totales</p></div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon"><i class="fas fa-calendar-day"></i></div>
                    <div class="stat-info"><h3>${formatNumber(todayTotal)}</h3><p>Ventas de Hoy (${todaySales.length})</p></div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon"><i class="fas fa-shopping-cart"></i></div>
                    <div class="stat-info"><h3>${formatNumber(totalPurchases)}</h3><p>Compras Totales</p></div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon"><i class="fas fa-receipt"></i></div>
                    <div class="stat-info"><h3>${formatNumber(totalExpenses)}</h3><p>Gastos Totales</p></div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon"><i class="fas fa-chart-pie"></i></div>
                    <div class="stat-info"><h3 style="color:${profit>=0?'#28a745':'#dc3545'}">${formatNumber(profit)}</h3><p>Utilidad Neta</p></div>
                </div>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;">
                <div class="card">
                    <h3><i class="fas fa-trophy"></i> Top Productos Vendidos</h3>
                    <table class="data-table">
                        <thead><tr><th>#</th><th>Producto</th><th>Unidades</th></tr></thead>
                        <tbody>
                            ${topProducts.length > 0 ? topProducts.map((p,i) => `
                                <tr><td>${i+1}</td><td><strong>${p[0]}</strong></td><td>${p[1]}</td></tr>
                            `).join('') : '<tr><td colspan="3" style="text-align:center;color:#999">Sin datos</td></tr>'}
                        </tbody>
                    </table>
                </div>
                <div class="card">
                    <h3><i class="fas fa-exclamation-triangle"></i> Alertas de Stock</h3>
                    <div class="alert-list">
                        ${lowStock.length > 0 ? lowStock.map(p => `
                            <div class="alert-item ${p.stock===0?'danger':''}">
                                <span><strong>${p.name}</strong> - Stock: ${p.stock} ${p.unit} (Min: ${p.minStock})</span>
                                <span class="badge ${p.stock===0?'badge-danger':'badge-warning'}">${p.stock===0?'Agotado':'Stock Bajo'}</span>
                            </div>
                        `).join('') : '<p style="text-align:center;color:#666;padding:20px">Sin alertas de stock</p>'}
                    </div>
                </div>
            </div>

            <div class="card">
                <h3><i class="fas fa-history"></i> Ultimas Ventas del Dia</h3>
                <div class="table-container">
                    <table class="data-table">
                        <thead><tr><th>Hora</th><th>Producto</th><th>Cantidad</th><th>Total</th><th>Vendedor</th></tr></thead>
                        <tbody>
                            ${todaySales.slice(0,10).map(s => `
                                <tr>
                                    <td>${new Date(s.date).toLocaleTimeString('es-NI') || formatDate(s.date)}</td>
                                    <td>${s.product}</td><td>${s.qty}</td>
                                    <td><strong>${formatNumber(s.total)}</strong></td><td>${s.user}</td>
                                </tr>
                            `).join('') || '<tr><td colspan="5" style="text-align:center;color:#999">Sin ventas hoy</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    } catch (error) {
        container.innerHTML = `<p>Error cargando dashboard</p>`;
    }
}

// PUNTO DE VENTA (POS) - Con carrito y factura
async function renderPOS() {
    const container = document.getElementById('pageContent');
    const storeId = currentUser.role === 'seller' ? currentUser.storeId : currentStore?.id;

    // Cargar stock de la tienda
    try {
        const stockData = await apiCall(`stock?storeId=${storeId}`);
        stockData.forEach(item => { data.stock[`${item.storeId}_${item.productId}`] = item.quantity; });
    } catch {}

    const products = data.products.filter(p => p.active && getStock(storeId, p.id) > 0);

    container.innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 380px;gap:20px;">
            <!-- PRODUCTOS -->
            <div>
                <div class="card" style="margin-bottom:15px;">
                    <div style="display:flex;gap:10px;align-items:center;">
                        <input type="text" id="searchProduct" placeholder="Buscar producto..." 
                            style="flex:1;padding:10px;border:2px solid #e0e0e0;border-radius:8px;font-size:14px;"
                            oninput="filterProducts()">
                    </div>
                </div>
                <div id="productsGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:15px;">
                    ${products.map(p => renderProductCard(p, storeId)).join('')}
                </div>
            </div>

            <!-- CARRITO -->
            <div>
                <div class="card" style="position:sticky;top:80px;">
                    <h3><i class="fas fa-shopping-cart"></i> Carrito</h3>
                    <div id="cartItems" style="min-height:200px;max-height:350px;overflow-y:auto;">
                        <p id="emptyCart" style="text-align:center;color:#999;padding:40px 0;">
                            <i class="fas fa-cart-plus" style="font-size:40px;display:block;margin-bottom:10px;opacity:0.3;"></i>
                            Selecciona productos
                        </p>
                    </div>
                    <div style="border-top:2px solid #e0e0e0;padding-top:15px;margin-top:10px;">
                        <div style="display:flex;justify-content:space-between;font-size:18px;font-weight:700;margin-bottom:15px;">
                            <span>Total:</span>
                            <span id="cartTotal" style="color:#667eea;">C$ 0.00</span>
                        </div>
                        <button onclick="processSale()" class="btn-primary" style="width:100%;padding:14px;font-size:16px;" id="btnFacturar" disabled>
                            <i class="fas fa-receipt"></i> Facturar
                        </button>
                        <button onclick="clearCart()" class="btn-secondary" style="width:100%;margin-top:8px;">
                            <i class="fas fa-trash"></i> Limpiar
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;

    renderCart();
}

function renderProductCard(p, storeId) {
    const stock = getStock(storeId, p.id);
    return `
        <div onclick="addToCart(${p.id})" style="background:white;border-radius:12px;padding:15px;cursor:pointer;
            box-shadow:0 2px 10px rgba(0,0,0,0.08);transition:transform 0.2s;text-align:center;
            border:2px solid transparent;" 
            onmouseover="this.style.transform='translateY(-3px)';this.style.borderColor='#667eea'"
            onmouseout="this.style.transform='';this.style.borderColor='transparent'"
            class="product-card" data-id="${p.id}" data-name="${p.name.toLowerCase()}">
            ${p.image
                ? `<img src="${safeImg(p.image)}" style="width:100%;height:100px;object-fit:cover;border-radius:8px;margin-bottom:8px;">`
                : `<div style="width:100%;height:100px;background:linear-gradient(135deg,#667eea,#764ba2);border-radius:8px;margin-bottom:8px;display:flex;align-items:center;justify-content:center;">
                    <i class="fas fa-box" style="font-size:36px;color:white;opacity:0.7;"></i>
                   </div>`
            }
            <div style="font-weight:600;font-size:13px;margin-bottom:4px;">${p.name}</div>
            <div style="color:#667eea;font-weight:700;font-size:15px;">C$ ${p.price}</div>
            <div style="font-size:11px;color:#999;margin-top:4px;">Stock: ${stock} ${p.unit}</div>
            ${stock === 0 ? `<button onclick="event.stopPropagation();sendRestockAlert(${p.id},'${p.name.replace(/'/g,'')}')" 
                style="margin-top:6px;width:100%;padding:4px;background:#ffc107;color:#333;border:none;border-radius:4px;cursor:pointer;font-size:11px;">
                <i class='fas fa-truck'></i> Solicitar
            </button>` : ''}
        </div>
    `;
}

function filterProducts() {
    const q = document.getElementById('searchProduct').value.toLowerCase();
    document.querySelectorAll('.product-card').forEach(card => {
        card.style.display = card.dataset.name.includes(q) ? 'block' : 'none';
    });
}

function addToCart(productId) {
    const storeId = currentUser.role === 'seller' ? currentUser.storeId : currentStore?.id;
    const product = data.products.find(p => p.id === productId);
    if (!product) return;

    const stock = getStock(storeId, productId);
    const existing = cart.find(i => i.productId === productId);
    const currentQty = existing ? existing.qty : 0;

    if (currentQty >= stock) return showToast(`Stock maximo: ${stock}`, 'warning');

    if (existing) {
        existing.qty++;
    } else {
        cart.push({ productId, name: product.name, price: product.price, qty: 1, unit: product.unit });
    }
    renderCart();
    showToast(`${product.name} agregado`, 'success');
}

function removeFromCart(productId) {
    cart = cart.filter(i => i.productId !== productId);
    renderCart();
}

function updateCartQty(productId, qty) {
    const storeId = currentUser.role === 'seller' ? currentUser.storeId : currentStore?.id;
    const stock = getStock(storeId, productId);
    qty = parseInt(qty);
    if (qty <= 0) return removeFromCart(productId);
    if (qty > stock) { showToast(`Stock maximo: ${stock}`, 'warning'); qty = stock; }
    const item = cart.find(i => i.productId === productId);
    if (item) item.qty = qty;
    renderCart();
}

function clearCart() {
    cart = [];
    renderCart();
}

function renderCart() {
    const cartDiv = document.getElementById('cartItems');
    const totalEl = document.getElementById('cartTotal');
    const btnFacturar = document.getElementById('btnFacturar');
    if (!cartDiv) return;

    if (cart.length === 0) {
        cartDiv.innerHTML = `<p id="emptyCart" style="text-align:center;color:#999;padding:40px 0;">
            <i class="fas fa-cart-plus" style="font-size:40px;display:block;margin-bottom:10px;opacity:0.3;"></i>
            Selecciona productos</p>`;
        if (totalEl) totalEl.textContent = 'C$ 0.00';
        if (btnFacturar) btnFacturar.disabled = true;
        return;
    }

    const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
    cartDiv.innerHTML = cart.map(item => `
        <div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid #f0f0f0;">
            <div style="flex:1;">
                <div style="font-weight:600;font-size:13px;">${item.name}</div>
                <div style="color:#667eea;font-size:12px;">C$ ${item.price} c/u</div>
            </div>
            <div style="display:flex;align-items:center;gap:4px;">
                <button onclick="updateCartQty(${item.productId}, ${item.qty-1})" 
                    style="width:24px;height:24px;border:1px solid #ddd;border-radius:4px;cursor:pointer;background:white;">-</button>
                <input type="number" value="${item.qty}" min="1"
                    onchange="updateCartQty(${item.productId}, this.value)"
                    style="width:40px;text-align:center;border:1px solid #ddd;border-radius:4px;padding:2px;">
                <button onclick="updateCartQty(${item.productId}, ${item.qty+1})"
                    style="width:24px;height:24px;border:1px solid #ddd;border-radius:4px;cursor:pointer;background:white;">+</button>
            </div>
            <div style="font-weight:700;font-size:13px;min-width:60px;text-align:right;">C$ ${(item.price*item.qty).toFixed(2)}</div>
            <button onclick="removeFromCart(${item.productId})"
                style="background:none;border:none;color:#dc3545;cursor:pointer;padding:4px;">
                <i class="fas fa-times"></i>
            </button>
        </div>
    `).join('');

    if (totalEl) totalEl.textContent = `C$ ${total.toFixed(2)}`;
    if (btnFacturar) btnFacturar.disabled = false;
}

async function processSale() {
    if (cart.length === 0) return showToast('El carrito esta vacio', 'warning');
    const storeId = currentUser.role === 'seller' ? currentUser.storeId : currentStore?.id;
    if (!storeId) return showToast('No hay tienda seleccionada', 'error');

    const total = cart.reduce((s, i) => s + i.price * i.qty, 0);

    // Mostrar modal de cobro
    openModal('Cobro - Efectivo', `
        <div style="text-align:center;margin-bottom:20px;">
            <div style="font-size:14px;color:#666;margin-bottom:5px;">Total a cobrar</div>
            <div style="font-size:36px;font-weight:900;color:#667eea;">C$ ${total.toFixed(2)}</div>
        </div>
        <div class="form-group" style="margin-bottom:15px;">
            <label>Monto recibido (C$)</label>
            <input type="number" id="montoRecibido" placeholder="0.00" step="0.01" min="${total.toFixed(2)}"
                style="font-size:22px;text-align:center;font-weight:700;"
                oninput="calcularCambio(${total.toFixed(2)})">
        </div>
        <div style="background:#f0fdf4;border:2px solid #28a745;border-radius:10px;padding:15px;text-align:center;display:none;" id="cambioBox">
            <div style="font-size:13px;color:#666;">Cambio</div>
            <div id="cambioAmount" style="font-size:32px;font-weight:900;color:#28a745;">C$ 0.00</div>
        </div>
        <div style="background:#fff3cd;border:2px solid #ffc107;border-radius:10px;padding:10px;text-align:center;display:none;margin-top:10px;" id="cambioError">
            <span style="color:#856404;font-size:13px;">El monto recibido es menor al total</span>
        </div>
    `, () => confirmSale(total, storeId));
}

function calcularCambio(total) {
    const recibido = parseFloat(document.getElementById('montoRecibido').value) || 0;
    const cambio = recibido - total;
    const cambioBox = document.getElementById('cambioBox');
    const cambioError = document.getElementById('cambioError');
    const cambioAmount = document.getElementById('cambioAmount');

    if (recibido >= total) {
        cambioBox.style.display = 'block';
        cambioError.style.display = 'none';
        cambioAmount.textContent = `C$ ${cambio.toFixed(2)}`;
    } else if (recibido > 0) {
        cambioBox.style.display = 'none';
        cambioError.style.display = 'block';
    } else {
        cambioBox.style.display = 'none';
        cambioError.style.display = 'none';
    }
}

async function confirmSale(total, storeId) {
    const recibido = parseFloat(document.getElementById('montoRecibido').value) || 0;
    if (recibido < total) return showToast('El monto recibido es insuficiente', 'error');
    const cambio = recibido - total;

    closeModal();

    try {
        const invoiceItems = [];
        for (const item of cart) {
            const sale = await apiCall('sales', 'POST', {
                productId: item.productId, qty: item.qty, client: 'Cliente General',
                storeId, userId: currentUser.id, userName: currentUser.name, price: item.price
            });
            data.stock[`${storeId}_${item.productId}`] -= item.qty;
            invoiceItems.push({ ...item, saleId: sale.id });
        }

        const invoiceNumber = Date.now().toString().slice(-6);
        await addLog('VENTA', `Factura #${invoiceNumber} - C$ ${total.toFixed(2)}`);

        printInvoice(invoiceItems, total, invoiceNumber, recibido, cambio);
        clearCart();
        showToast('Venta registrada exitosamente!');
    } catch (error) {}
}

function printInvoice(items, total, invoiceNumber, recibido = 0, cambio = 0) {
    const date = new Date();
    const storeName = currentStore?.name || data.stores.find(s => s.id === currentUser.storeId)?.name || 'SMP';
    const storeAddress = currentStore?.address || '';

    const invoiceHTML = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>Factura #${invoiceNumber}</title>
            <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body { font-family: 'Courier New', monospace; font-size: 13px; padding: 20px; max-width: 320px; margin: 0 auto; }
                .header { text-align: center; margin-bottom: 15px; border-bottom: 2px dashed #000; padding-bottom: 10px; }
                .header h1 { font-size: 22px; font-weight: 900; letter-spacing: 2px; }
                .header h2 { font-size: 14px; font-weight: 600; margin-top: 4px; }
                .header p { font-size: 11px; color: #555; margin-top: 4px; }
                .info { margin: 10px 0; font-size: 11px; }
                .info div { display: flex; justify-content: space-between; }
                table { width: 100%; border-collapse: collapse; margin: 10px 0; }
                th { border-bottom: 1px solid #000; padding: 4px 0; font-size: 11px; text-align: left; }
                td { padding: 5px 0; font-size: 12px; vertical-align: top; }
                .total-row { border-top: 2px dashed #000; margin-top: 10px; padding-top: 8px; }
                .total-row .label { font-size: 14px; font-weight: 700; }
                .total-row .amount { font-size: 18px; font-weight: 900; }
                .footer { text-align: center; margin-top: 15px; border-top: 1px dashed #000; padding-top: 10px; font-size: 11px; color: #555; }
                @media print { body { padding: 0; } button { display: none; } }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>SMP</h1>
                <h2>StockMaster PRO</h2>
                <p>${storeName}</p>
                ${storeAddress ? `<p>${storeAddress}</p>` : ''}
            </div>
            <div class="info">
                <div><span><strong>Factura #:</strong> ${invoiceNumber}</span></div>
                <div><span><strong>Fecha:</strong> ${date.toLocaleDateString('es-NI')}</span></div>
                <div><span><strong>Hora:</strong> ${date.toLocaleTimeString('es-NI')}</span></div>
                <div><span><strong>Vendedor:</strong> ${currentUser.name}</span></div>
                <div><span><strong>Tienda:</strong> ${storeName}</span></div>
            </div>
            <table>
                <thead>
                    <tr>
                        <th>Producto</th>
                        <th style="text-align:center;">Cant.</th>
                        <th style="text-align:right;">P.U.</th>
                        <th style="text-align:right;">Total</th>
                    </tr>
                </thead>
                <tbody>
                    ${items.map(item => `
                        <tr>
                            <td>${item.name}</td>
                            <td style="text-align:center;">${item.qty}</td>
                            <td style="text-align:right;">C$ ${item.price.toFixed(2)}</td>
                            <td style="text-align:right;">C$ ${(item.price*item.qty).toFixed(2)}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
            <div class="total-row" style="display:flex;justify-content:space-between;align-items:center;">
                <span class="label">TOTAL:</span>
                <span class="amount">C$ ${total.toFixed(2)}</span>
            </div>
            ${recibido > 0 ? `
            <div style="display:flex;justify-content:space-between;padding:5px 0;font-size:13px;">
                <span>Efectivo recibido:</span>
                <span>C$ ${recibido.toFixed(2)}</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:5px 0;font-size:15px;font-weight:bold;border-top:1px dashed #000;margin-top:4px;">
                <span>Cambio:</span>
                <span>C$ ${cambio.toFixed(2)}</span>
            </div>` : ''}
            <div class="footer">
                <p>Gracias por su compra!</p>
                <p>Powered by StockMaster PRO</p>
            </div>
            <br>
            <button onclick="window.print()" style="width:100%;padding:10px;background:#667eea;color:white;border:none;border-radius:8px;cursor:pointer;font-size:14px;">
                Imprimir Factura
            </button>
        </body>
        </html>
    `;

    const win = window.open('', '_blank', 'width=400,height=600');
    win.document.write(invoiceHTML);
    win.document.close();
}

// CATEGORIAS
function renderCategories() {
    document.getElementById('pageContent').innerHTML = `
        <div class="card">
            <h3><i class="fas fa-plus-circle"></i> Nueva Categoria</h3>
            <div class="form-row">
                <div class="form-group"><label>Nombre</label><input type="text" id="newCategoryName" placeholder="Ej: Bebidas"></div>
                <button onclick="addCategory()" class="btn-primary"><i class="fas fa-save"></i> Agregar</button>
            </div>
        </div>
        <div class="card">
            <h3><i class="fas fa-tags"></i> Lista de Categorias</h3>
            <div class="table-container">
                <table class="data-table"><thead><tr><th>ID</th><th>Nombre</th><th>Productos</th><th>Acciones</th></tr></thead>
                <tbody id="categoriesTable"></tbody></table>
            </div>
        </div>`;
    refreshCategoriesTable();
}

function refreshCategoriesTable() {
    const tbody = document.getElementById('categoriesTable');
    if (!tbody) return;
    tbody.innerHTML = '';
    data.categories.forEach(cat => {
        const count = data.products.filter(p => p.category === cat.name).length;
        tbody.innerHTML += `<tr>
            <td>${cat.id}</td><td>${cat.name}</td><td>${count}</td>
            <td>
                <button class="btn-warning" onclick="editCategory(${cat.id})"><i class="fas fa-edit"></i></button>
                ${count === 0 ? `<button class="btn-danger" onclick="deleteCategory(${cat.id})"><i class="fas fa-trash"></i></button>` : ''}
            </td></tr>`;
    });
}

async function addCategory() {
    const name = document.getElementById('newCategoryName').value.trim();
    if (!name) return showToast('Ingrese un nombre', 'warning');
    try {
        const c = await apiCall('categories', 'POST', { name });
        data.categories.push(c);
        await addLog('ADD_CATEGORY', name);
        renderCategories(); showToast('Categoria agregada');
    } catch {}
}

function editCategory(id) {
    const cat = data.categories.find(c => c.id === id);
    openModal('Editar Categoria', `<div class="form-group"><label>Nombre</label><input type="text" id="editCategoryName" value="${cat.name}"></div>`,
        async () => {
            const name = document.getElementById('editCategoryName').value.trim();
            if (!name) return showToast('Nombre requerido', 'warning');
            try {
                const u = await apiCall(`categories/${id}`, 'PUT', { name });
                const idx = data.categories.findIndex(c => c.id === id);
                if (idx !== -1) data.categories[idx] = u;
                renderCategories(); closeModal(); showToast('Actualizada');
            } catch {}
        });
}

async function deleteCategory(id) {
    if (confirm('Eliminar esta categoria?')) {
        try {
            await apiCall(`categories/${id}`, 'DELETE');
            data.categories = data.categories.filter(c => c.id !== id);
            renderCategories(); showToast('Eliminada');
        } catch {}
    }
}

// PRODUCTOS (con imagen)
function renderProducts() {
    const catOptions = data.categories.map(c => `<option value="${c.name}">${c.name}</option>`).join('');
    document.getElementById('pageContent').innerHTML = `
        <div class="card">
            <h3><i class="fas fa-plus-circle"></i> Nuevo Producto</h3>
            <div class="form-row">
                <div class="form-group"><label>Nombre</label><input type="text" id="productName"></div>
                <div class="form-group"><label>Categoria</label><select id="productCategory">${catOptions}</select></div>
                <div class="form-group"><label>Unidad</label>
                    <select id="productUnit">
                        <option value="unidad">Unidad</option><option value="kilo">Kilo</option>
                        <option value="libra">Libra</option><option value="paquete">Paquete</option>
                        <option value="litro">Litro</option>
                    </select>
                </div>
                <div class="form-group"><label>Precio (C$)</label><input type="number" id="productPrice" step="0.01"></div>
                <div class="form-group"><label>Stock Minimo</label><input type="number" id="productMinStock" value="5"></div>
                <div class="form-group"><label>Imagen del producto</label><input type="file" id="productImage" accept="image/*"></div>
                <button onclick="addProduct()" class="btn-primary"><i class="fas fa-save"></i> Agregar</button>
            </div>
        </div>
        <div class="card">
            <h3><i class="fas fa-boxes"></i> Lista de Productos</h3>
            <div class="table-container">
                <table class="data-table">
                    <thead><tr><th>Imagen</th><th>Nombre</th><th>Categoria</th><th>Unidad</th><th>Stock</th><th>Precio</th><th>Acciones</th></tr></thead>
                    <tbody id="productsTable"></tbody>
                </table>
            </div>
        </div>`;
    refreshProductsTable();
}

function refreshProductsTable() {
    const tbody = document.getElementById('productsTable');
    if (!tbody) return;
    tbody.innerHTML = '';
    data.products.filter(p => p.active).forEach(p => {
        const stock = currentStore ? getStock(currentStore.id, p.id) : 'N/A';
        const lowStock = currentStore && typeof stock === 'number' && stock < p.minStock;
        tbody.innerHTML += `<tr>
            <td>${p.image ? `<img src="${p.image}" style="width:45px;height:45px;object-fit:cover;border-radius:8px;">` : '<div style="width:45px;height:45px;background:#f0f0f0;border-radius:8px;display:flex;align-items:center;justify-content:center;"><i class="fas fa-box" style="color:#ccc;"></i></div>'}</td>
            <td><strong>${p.name}</strong></td>
            <td>${p.category}</td><td>${p.unit}</td>
            <td style="${lowStock?'color:#dc3545;font-weight:bold':''}">${stock}</td>
            <td>${formatNumber(p.price)}</td>
            <td>
                <button class="btn-warning" onclick="editProduct(${p.id})"><i class="fas fa-edit"></i></button>
                <button class="btn-danger" onclick="deleteProduct(${p.id})"><i class="fas fa-trash"></i></button>
            </td></tr>`;
    });
}

async function addProduct() {
    const name = document.getElementById('productName').value.trim();
    const category = document.getElementById('productCategory').value;
    const unit = document.getElementById('productUnit').value;
    const price = parseFloat(document.getElementById('productPrice').value);
    const minStock = parseInt(document.getElementById('productMinStock').value);
    const imageFile = document.getElementById('productImage').files[0];
    if (!name || !category || !price) return showToast('Complete los campos', 'error');

    let image = null;
if (imageFile) {
    try {
        image = await compressImage(imageFile, 300);
        console.log('Imagen comprimida:', image ? image.substring(0, 50) : 'null');
    } catch(e) {
        console.error('Error comprimiendo imagen:', e);
    }
}
}

function editProduct(id) {
    const p = data.products.find(p => p.id === id);
    if (!p) return;
    const catOptions = data.categories.map(c => `<option value="${c.name}" ${c.name===p.category?'selected':''}>${c.name}</option>`).join('');
    openModal('Editar Producto', `
        <div class="form-group"><label>Nombre</label><input type="text" id="eProductName" value="${p.name}"></div>
        <div class="form-group"><label>Categoria</label><select id="eProductCategory">${catOptions}</select></div>
        <div class="form-group"><label>Unidad</label>
            <select id="eProductUnit">
                <option value="unidad" ${p.unit==='unidad'?'selected':''}>Unidad</option>
                <option value="kilo" ${p.unit==='kilo'?'selected':''}>Kilo</option>
                <option value="libra" ${p.unit==='libra'?'selected':''}>Libra</option>
                <option value="paquete" ${p.unit==='paquete'?'selected':''}>Paquete</option>
                <option value="litro" ${p.unit==='litro'?'selected':''}>Litro</option>
            </select>
        </div>
        <div class="form-group"><label>Precio (C$)</label><input type="number" id="eProductPrice" value="${p.price}" step="0.01"></div>
        <div class="form-group"><label>Stock Minimo</label><input type="number" id="eProductMinStock" value="${p.minStock}"></div>
        <div class="form-group"><label>Nueva imagen (opcional)</label><input type="file" id="eProductImage" accept="image/*"></div>
        ${p.image ? `<img src="${p.image}" style="width:80px;height:80px;object-fit:cover;border-radius:8px;margin-top:8px;">` : ''}
    `, async () => {
        const name = document.getElementById('eProductName').value.trim();
        const category = document.getElementById('eProductCategory').value;
        const unit = document.getElementById('eProductUnit').value;
        const price = parseFloat(document.getElementById('eProductPrice').value);
        const minStock = parseInt(document.getElementById('eProductMinStock').value);
        const imageFile = document.getElementById('eProductImage').files[0];
        if (!name || !price) return showToast('Complete los campos', 'warning');

        let image = p.image;
        if (imageFile) image = await compressImage(imageFile, 300);

        try {
            const updated = await apiCall(`products/${id}`, 'PUT', { name, category, unit, price, minStock, image });
            const idx = data.products.findIndex(p => p.id === id);
            if (idx !== -1) data.products[idx] = updated;
            renderProducts(); closeModal(); showToast('Producto actualizado');
        } catch {}
    });
}

async function deleteProduct(id) {
    if (confirm('Eliminar este producto?')) {
        try {
            await apiCall(`products/${id}`, 'DELETE');
            const p = data.products.find(p => p.id === id);
            if (p) p.active = false;
            renderProducts(); showToast('Producto eliminado');
        } catch {}
    }
}

// COMPRAS
async function renderPurchases() {
    const supplierOptions = data.suppliers.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
    const productOptions = data.products.filter(p => p.active).map(p => `<option value="${p.id}">${p.name}</option>`).join('');
    const storeOptions = data.stores.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
    document.getElementById('pageContent').innerHTML = `
        <div class="card">
            <h3><i class="fas fa-truck"></i> Registrar Compra</h3>
            <div class="form-row">
                <div class="form-group"><label>Proveedor</label><select id="purchaseSupplier">${supplierOptions}</select></div>
                <div class="form-group"><label>Producto</label><select id="purchaseProduct">${productOptions}</select></div>
                <div class="form-group"><label>Tienda</label><select id="purchaseStore">${storeOptions}</select></div>
                <div class="form-group"><label>Cantidad</label><input type="number" id="purchaseQty" min="1" value="1"></div>
                <div class="form-group"><label>Precio Unitario</label><input type="number" id="purchasePrice" step="0.01"></div>
                <button onclick="addPurchase()" class="btn-primary"><i class="fas fa-save"></i> Registrar</button>
            </div>
        </div>
        <div class="card">
            <h3><i class="fas fa-history"></i> Historial de Compras</h3>
            <div class="table-container">
                <table class="data-table">
                    <thead><tr><th>Fecha</th><th>Proveedor</th><th>Producto</th><th>Cantidad</th><th>Precio</th><th>Total</th><th>Tienda</th></tr></thead>
                    <tbody id="purchasesTable"></tbody>
                </table>
            </div>
        </div>`;
    await refreshPurchasesTable();
}

async function refreshPurchasesTable() {
    const tbody = document.getElementById('purchasesTable');
    if (!tbody) return;
    try {
        const params = (currentUser.role !== 'admin' && currentStore) ? `?storeId=${currentStore.id}` : '';
        data.purchases = await apiCall(`purchases${params}`);
        tbody.innerHTML = '';
        data.purchases.forEach(p => {
            const store = data.stores.find(s => s.id === p.storeId);
            tbody.innerHTML += `<tr>
                <td>${formatDate(p.date)}</td><td>${p.supplier}</td><td>${p.product}</td>
                <td>${p.qty}</td><td>${formatNumber(p.price)}</td><td><strong>${formatNumber(p.total)}</strong></td>
                <td>${store?.name || ''}</td></tr>`;
        });
    } catch {}
}

async function addPurchase() {
    const supplierId = parseInt(document.getElementById('purchaseSupplier').value);
    const productId = parseInt(document.getElementById('purchaseProduct').value);
    const storeId = parseInt(document.getElementById('purchaseStore').value);
    const qty = parseInt(document.getElementById('purchaseQty').value);
    const price = parseFloat(document.getElementById('purchasePrice').value);
    if (!supplierId || !productId || !storeId || !qty || !price) return showToast('Complete todos los campos', 'error');
    try {
        const purchase = await apiCall('purchases', 'POST', { supplierId, productId, storeId, qty, price, userId: currentUser.id, userName: currentUser.name });
        data.stock[`${storeId}_${productId}`] = (data.stock[`${storeId}_${productId}`] || 0) + qty;
        await addLog('ADD_PURCHASE', `${purchase.product} x${qty}`);
        renderPurchases(); showToast('Compra registrada');
    } catch {}
}

// VENTAS (lista para admin/store_admin)
async function renderSales() {
    document.getElementById('pageContent').innerHTML = `
        <div class="card">
            <h3><i class="fas fa-receipt"></i> Historial de Ventas</h3>
            <div class="table-container">
                <table class="data-table">
                    <thead><tr><th>Fecha</th><th>Producto</th><th>Cantidad</th><th>Precio</th><th>Total</th><th>Vendedor</th><th>Tienda</th></tr></thead>
                    <tbody id="salesTable"></tbody>
                </table>
            </div>
        </div>`;
    const params = (currentUser.role !== 'admin' && currentStore) ? `?storeId=${currentStore.id}` : '';
    data.sales = await apiCall(`sales${params}`);
    const tbody = document.getElementById('salesTable');
    tbody.innerHTML = '';
    data.sales.forEach(s => {
        const store = data.stores.find(st => st.id === s.storeId);
        tbody.innerHTML += `<tr>
            <td>${formatDate(s.date)}</td><td>${s.product}</td><td>${s.qty}</td>
            <td>${formatNumber(s.price)}</td><td><strong>${formatNumber(s.total)}</strong></td>
            <td>${s.user}</td><td>${store?.name || ''}</td></tr>`;
    });
}

// GASTOS
async function renderExpenses() {
    document.getElementById('pageContent').innerHTML = `
        <div class="card">
            <h3><i class="fas fa-plus-circle"></i> Registrar Gasto</h3>
            <div class="form-row">
                <div class="form-group"><label>Tipo</label>
                    <select id="expenseType">
                        <option>Gasolina</option><option>Electricidad</option><option>Agua</option>
                        <option>Alquiler</option><option>Mantenimiento</option><option>Salarios</option><option>Otros</option>
                    </select>
                </div>
                <div class="form-group"><label>Descripcion</label><input type="text" id="expenseDesc"></div>
                <div class="form-group"><label>Monto (C$)</label><input type="number" id="expenseAmount" step="0.01"></div>
                <button onclick="addExpense()" class="btn-primary"><i class="fas fa-save"></i> Registrar</button>
            </div>
        </div>
        <div class="card">
            <h3><i class="fas fa-list"></i> Historial de Gastos</h3>
            <div class="table-container">
                <table class="data-table">
                    <thead><tr><th>Fecha</th><th>Tipo</th><th>Descripcion</th><th>Monto</th></tr></thead>
                    <tbody id="expensesTable"></tbody>
                </table>
            </div>
        </div>`;
    await refreshExpensesTable();
}

async function refreshExpensesTable() {
    const tbody = document.getElementById('expensesTable');
    if (!tbody) return;
    try {
        const params = (currentUser.role !== 'admin' && currentStore) ? `?storeId=${currentStore.id}` : '';
        data.expenses = await apiCall(`expenses${params}`);
        tbody.innerHTML = '';
        data.expenses.forEach(e => {
            tbody.innerHTML += `<tr>
                <td>${formatDate(e.date)}</td><td>${e.type}</td>
                <td>${e.description}</td><td><strong>${formatNumber(e.amount)}</strong></td></tr>`;
        });
    } catch {}
}

async function addExpense() {
    const type = document.getElementById('expenseType').value;
    const desc = document.getElementById('expenseDesc').value.trim();
    const amount = parseFloat(document.getElementById('expenseAmount').value);
    if (!desc || !amount) return showToast('Complete los campos', 'error');
    try {
        const e = await apiCall('expenses', 'POST', { type, description: desc, amount, storeId: currentStore?.id, userId: currentUser.id, userName: currentUser.name });
        data.expenses.push(e);
        await addLog('ADD_EXPENSE', `${type}: ${formatNumber(amount)}`);
        renderExpenses(); showToast('Gasto registrado');
    } catch {}
}

// PROVEEDORES
function renderSuppliers() {
    document.getElementById('pageContent').innerHTML = `
        <div class="card">
            <h3><i class="fas fa-plus-circle"></i> Nuevo Proveedor</h3>
            <div class="form-row">
                <div class="form-group"><label>Nombre</label><input type="text" id="supName"></div>
                <div class="form-group"><label>Contacto</label><input type="text" id="supContact"></div>
                <div class="form-group"><label>Telefono</label><input type="text" id="supPhone"></div>
                <div class="form-group"><label>Email</label><input type="email" id="supEmail"></div>
                <div class="form-group"><label>NIT/RUC</label><input type="text" id="supNit"></div>
                <button onclick="addSupplier()" class="btn-primary"><i class="fas fa-save"></i> Agregar</button>
            </div>
        </div>
        <div class="card">
            <h3><i class="fas fa-list"></i> Lista de Proveedores</h3>
            <div class="table-container">
                <table class="data-table">
                    <thead><tr><th>Nombre</th><th>Contacto</th><th>Telefono</th><th>Email</th><th>NIT</th><th>Acciones</th></tr></thead>
                    <tbody id="suppliersTable"></tbody>
                </table>
            </div>
        </div>`;
    refreshSuppliersTable();
}

function refreshSuppliersTable() {
    const tbody = document.getElementById('suppliersTable');
    if (!tbody) return;
    tbody.innerHTML = '';
    data.suppliers.forEach(s => {
        tbody.innerHTML += `<tr>
            <td><strong>${s.name}</strong></td><td>${s.contact||''}</td>
            <td>${s.phone||''}</td><td>${s.email||''}</td><td>${s.nit||''}</td>
            <td>
                <button class="btn-warning" onclick="editSupplier(${s.id})"><i class="fas fa-edit"></i></button>
                <button class="btn-danger" onclick="deleteSupplier(${s.id})"><i class="fas fa-trash"></i></button>
            </td></tr>`;
    });
}

async function addSupplier() {
    const name = document.getElementById('supName').value.trim();
    if (!name) return showToast('Ingrese un nombre', 'warning');
    try {
        const s = await apiCall('suppliers', 'POST', {
            name, contact: document.getElementById('supContact').value,
            phone: document.getElementById('supPhone').value,
            email: document.getElementById('supEmail').value,
            nit: document.getElementById('supNit').value
        });
        data.suppliers.push(s);
        await addLog('ADD_SUPPLIER', name);
        renderSuppliers(); showToast('Proveedor agregado');
    } catch {}
}

function editSupplier(id) {
    const s = data.suppliers.find(s => s.id === id);
    if (!s) return;
    openModal('Editar Proveedor', `
        <div class="form-group"><label>Nombre</label><input type="text" id="eSupName" value="${s.name}"></div>
        <div class="form-group"><label>Contacto</label><input type="text" id="eSupContact" value="${s.contact||''}"></div>
        <div class="form-group"><label>Telefono</label><input type="text" id="eSupPhone" value="${s.phone||''}"></div>
        <div class="form-group"><label>Email</label><input type="email" id="eSupEmail" value="${s.email||''}"></div>
        <div class="form-group"><label>NIT/RUC</label><input type="text" id="eSupNit" value="${s.nit||''}"></div>
    `, async () => {
        const name = document.getElementById('eSupName').value.trim();
        if (!name) return showToast('Nombre requerido', 'warning');
        try {
            const updated = await apiCall(`suppliers/${id}`, 'PUT', {
                name, contact: document.getElementById('eSupContact').value,
                phone: document.getElementById('eSupPhone').value,
                email: document.getElementById('eSupEmail').value,
                nit: document.getElementById('eSupNit').value
            });
            const idx = data.suppliers.findIndex(s => s.id === id);
            if (idx !== -1) data.suppliers[idx] = updated;
            renderSuppliers(); closeModal(); showToast('Proveedor actualizado');
        } catch {}
    });
}

async function deleteSupplier(id) {
    if (confirm('Eliminar este proveedor?')) {
        try {
            await apiCall(`suppliers/${id}`, 'DELETE');
            data.suppliers = data.suppliers.filter(s => s.id !== id);
            renderSuppliers(); showToast('Eliminado');
        } catch {}
    }
}

// TIENDAS
function renderStores() {
    document.getElementById('pageContent').innerHTML = `
        <div class="card">
            <h3><i class="fas fa-plus-circle"></i> Nueva Tienda</h3>
            <div class="form-row">
                <div class="form-group"><label>Nombre</label><input type="text" id="storeName"></div>
                <div class="form-group"><label>Codigo</label><input type="text" id="storeCode"></div>
                <div class="form-group"><label>Direccion</label><input type="text" id="storeAddress"></div>
                <div class="form-group"><label>Telefono</label><input type="text" id="storePhone"></div>
                <div class="form-group"><label>Email</label><input type="email" id="storeEmail"></div>
                <button onclick="addStore()" class="btn-primary"><i class="fas fa-save"></i> Agregar</button>
            </div>
        </div>
        <div class="card">
            <h3><i class="fas fa-list"></i> Lista de Tiendas</h3>
            <div class="table-container">
                <table class="data-table">
                    <thead><tr><th>Nombre</th><th>Codigo</th><th>Direccion</th><th>Acciones</th></tr></thead>
                    <tbody id="storesTable"></tbody>
                </table>
            </div>
        </div>`;
    refreshStoresTable();
}

function refreshStoresTable() {
    const tbody = document.getElementById('storesTable');
    if (!tbody) return;
    tbody.innerHTML = '';
    data.stores.forEach(s => {
        tbody.innerHTML += `<tr>
            <td><strong>${s.name}</strong></td><td>${s.code||''}</td><td>${s.address||''}</td>
            <td>
                <button class="btn-warning" onclick="editStore(${s.id})"><i class="fas fa-edit"></i></button>
                <button class="btn-danger" onclick="deleteStore(${s.id})"><i class="fas fa-trash"></i></button>
            </td></tr>`;
    });
}

async function addStore() {
    const name = document.getElementById('storeName').value.trim();
    const code = document.getElementById('storeCode').value.trim();
    if (!name || !code) return showToast('Nombre y codigo requeridos', 'warning');
    try {
        const s = await apiCall('stores', 'POST', {
            name, code, address: document.getElementById('storeAddress').value,
            phone: document.getElementById('storePhone').value,
            email: document.getElementById('storeEmail').value
        });
        data.stores.push(s);
        renderStores(); showToast('Tienda agregada');
    } catch {}
}

function editStore(id) {
    const s = data.stores.find(s => s.id === id);
    if (!s) return;
    openModal('Editar Tienda', `
        <div class="form-group"><label>Nombre</label><input type="text" id="eStoreName" value="${s.name}"></div>
        <div class="form-group"><label>Codigo</label><input type="text" id="eStoreCode" value="${s.code||''}"></div>
        <div class="form-group"><label>Direccion</label><input type="text" id="eStoreAddress" value="${s.address||''}"></div>
        <div class="form-group"><label>Telefono</label><input type="text" id="eStorePhone" value="${s.phone||''}"></div>
        <div class="form-group"><label>Email</label><input type="email" id="eStoreEmail" value="${s.email||''}"></div>
    `, async () => {
        const name = document.getElementById('eStoreName').value.trim();
        if (!name) return showToast('Nombre requerido', 'warning');
        try {
            const updated = await apiCall(`stores/${id}`, 'PUT', {
                name, code: document.getElementById('eStoreCode').value,
                address: document.getElementById('eStoreAddress').value,
                phone: document.getElementById('eStorePhone').value,
                email: document.getElementById('eStoreEmail').value
            });
            const idx = data.stores.findIndex(s => s.id === id);
            if (idx !== -1) data.stores[idx] = updated;
            renderStores(); closeModal(); showToast('Tienda actualizada');
        } catch {}
    });
}

async function deleteStore(id) {
    if (confirm('Eliminar esta tienda?')) {
        try {
            await apiCall(`stores/${id}`, 'DELETE');
            data.stores = data.stores.filter(s => s.id !== id);
            renderStores(); showToast('Eliminada');
        } catch {}
    }
}

// USUARIOS
function renderUsers() {
    const storeOptions = data.stores.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
    document.getElementById('pageContent').innerHTML = `
        <div class="card">
            <h3><i class="fas fa-plus-circle"></i> Nuevo Usuario</h3>
            <div class="form-row">
                <div class="form-group"><label>Nombre</label><input type="text" id="userName"></div>
                <div class="form-group"><label>Email</label><input type="email" id="userEmail"></div>
                <div class="form-group"><label>Contrasena</label><input type="password" id="userPassword"></div>
                <div class="form-group"><label>Rol</label>
                    <select id="userRole">
                        <option value="admin">Administrador</option>
                        <option value="store_admin">Admin Tienda</option>
                        <option value="seller">Vendedor</option>
                    </select>
                </div>
                <div class="form-group"><label>Tienda</label>
                    <select id="userStoreId"><option value="">Sin asignar</option>${storeOptions}</select>
                </div>
                <button onclick="addUser()" class="btn-primary"><i class="fas fa-save"></i> Crear</button>
            </div>
        </div>
        <div class="card">
            <h3><i class="fas fa-list"></i> Lista de Usuarios</h3>
            <div class="table-container">
                <table class="data-table">
                    <thead><tr><th>Foto</th><th>Nombre</th><th>Email</th><th>Rol</th><th>Tienda</th><th>Acciones</th></tr></thead>
                    <tbody id="usersTable"></tbody>
                </table>
            </div>
        </div>`;
    refreshUsersTable();
}

function refreshUsersTable() {
    const tbody = document.getElementById('usersTable');
    if (!tbody) return;
    tbody.innerHTML = '';
    data.users.forEach(u => {
        const store = data.stores.find(s => s.id === u.storeId);
        const roleLabel = u.role === 'admin' ? 'Admin' : u.role === 'store_admin' ? 'Admin Tienda' : 'Vendedor';
        tbody.innerHTML += `<tr>
            <td>${u.photo ? `<img src="${safeImg(u.photo)}" style="width:35px;height:35px;border-radius:50%;object-fit:cover;">` : '<i class="fas fa-user-circle" style="font-size:30px;color:#ccc;"></i>'}</td>
            <td><strong>${u.name}</strong></td><td>${u.email}</td>
            <td>${roleLabel}</td><td>${store?.name||'-'}</td>
            <td>
                <button class="btn-warning" onclick="editUser(${u.id})"><i class="fas fa-edit"></i></button>
                <button class="btn-danger" onclick="deleteUser(${u.id})"><i class="fas fa-trash"></i></button>
            </td></tr>`;
    });
}

async function addUser() {
    const name = document.getElementById('userName').value.trim();
    const email = document.getElementById('userEmail').value.trim();
    const password = document.getElementById('userPassword').value;
    const role = document.getElementById('userRole').value;
    const storeId = parseInt(document.getElementById('userStoreId').value) || null;
    if (!name || !email || !password) return showToast('Complete los campos', 'warning');
    try {
        const u = await apiCall('users', 'POST', { name, email, password, role, storeId });
        data.users.push(u);
        renderUsers(); showToast('Usuario creado');
    } catch {}
}

function editUser(id) {
    const u = data.users.find(u => u.id === id);
    if (!u) return;
    const storeOptions = data.stores.map(s => `<option value="${s.id}" ${s.id===u.storeId?'selected':''}>${s.name}</option>`).join('');
    openModal('Editar Usuario', `
        <div class="form-group"><label>Nombre</label><input type="text" id="eUserName" value="${u.name}"></div>
        <div class="form-group"><label>Email</label><input type="email" id="eUserEmail" value="${u.email}"></div>
        <div class="form-group"><label>Rol</label>
            <select id="eUserRole">
                <option value="admin" ${u.role==='admin'?'selected':''}>Administrador</option>
                <option value="store_admin" ${u.role==='store_admin'?'selected':''}>Admin Tienda</option>
                <option value="seller" ${u.role==='seller'?'selected':''}>Vendedor</option>
            </select>
        </div>
        <div class="form-group"><label>Tienda</label>
            <select id="eUserStoreId"><option value="">Sin asignar</option>${storeOptions}</select>
        </div>
    `, async () => {
        const name = document.getElementById('eUserName').value.trim();
        const email = document.getElementById('eUserEmail').value.trim();
        const role = document.getElementById('eUserRole').value;
        const storeId = parseInt(document.getElementById('eUserStoreId').value) || null;
        if (!name || !email) return showToast('Campos requeridos', 'warning');
        try {
            const updated = await apiCall(`users/${id}`, 'PUT', { name, email, role, storeId });
            const idx = data.users.findIndex(u => u.id === id);
            if (idx !== -1) data.users[idx] = updated;
            renderUsers(); closeModal(); showToast('Usuario actualizado');
        } catch {}
    });
}

async function deleteUser(id) {
    if (confirm('Eliminar este usuario?')) {
        try {
            await apiCall(`users/${id}`, 'DELETE');
            data.users = data.users.filter(u => u.id !== id);
            renderUsers(); showToast('Eliminado');
        } catch {}
    }
}

// REPORTES
function renderReports() {
    const totalSales = data.sales.reduce((s, i) => s + i.total, 0);
    const totalPurchases = data.purchases.reduce((s, i) => s + i.total, 0);
    const totalExpenses = data.expenses.reduce((s, i) => s + i.amount, 0);
    const profit = totalSales - totalPurchases - totalExpenses;
    const productSales = {};
    data.sales.forEach(s => { productSales[s.product] = (productSales[s.product] || 0) + s.qty; });
    const topProducts = Object.entries(productSales).sort((a,b) => b[1]-a[1]).slice(0,10);

    // Ventas por vendedor
    const sellerSales = {};
    data.sales.forEach(s => { sellerSales[s.user] = (sellerSales[s.user] || 0) + s.total; });
    const topSellers = Object.entries(sellerSales).sort((a,b) => b[1]-a[1]);

    document.getElementById('pageContent').innerHTML = `
        <div class="dashboard-grid">
            <div class="stat-card"><div class="stat-icon"><i class="fas fa-chart-line"></i></div>
                <div class="stat-info"><h3>${formatNumber(totalSales)}</h3><p>Ventas Totales</p></div></div>
            <div class="stat-card"><div class="stat-icon"><i class="fas fa-shopping-cart"></i></div>
                <div class="stat-info"><h3>${formatNumber(totalPurchases)}</h3><p>Compras Totales</p></div></div>
            <div class="stat-card"><div class="stat-icon"><i class="fas fa-receipt"></i></div>
                <div class="stat-info"><h3>${formatNumber(totalExpenses)}</h3><p>Gastos Totales</p></div></div>
            <div class="stat-card"><div class="stat-icon"><i class="fas fa-chart-pie"></i></div>
                <div class="stat-info"><h3 style="color:${profit>=0?'#28a745':'#dc3545'}">${formatNumber(profit)}</h3><p>Utilidad Neta</p></div></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;">
            <div class="card">
                <h3><i class="fas fa-trophy"></i> Top Productos Vendidos</h3>
                <table class="data-table"><thead><tr><th>#</th><th>Producto</th><th>Unidades</th></tr></thead>
                <tbody>${topProducts.map((p,i) => `<tr><td>${i+1}</td><td><strong>${p[0]}</strong></td><td>${p[1]}</td></tr>`).join('') || '<tr><td colspan="3" style="text-align:center;color:#999">Sin datos</td></tr>'}</tbody></table>
            </div>
            <div class="card">
                <h3><i class="fas fa-users"></i> Ventas por Vendedor</h3>
                <table class="data-table"><thead><tr><th>Vendedor</th><th>Total Vendido</th></tr></thead>
                <tbody>${topSellers.map(s => `<tr><td><strong>${s[0]}</strong></td><td>${formatNumber(s[1])}</td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;color:#999">Sin datos</td></tr>'}</tbody></table>
            </div>
        </div>`;
}

// LOGS
function renderLogs() {
    document.getElementById('pageContent').innerHTML = `
        <div class="card">
            <h3><i class="fas fa-scroll"></i> Registro de Actividad</h3>
            <div class="table-container">
                <table class="data-table">
                    <thead><tr><th>Fecha</th><th>Usuario</th><th>Rol</th><th>Tienda</th><th>Accion</th><th>Detalle</th></tr></thead>
                    <tbody id="logsTableBody"></tbody>
                </table>
            </div>
        </div>`;
    const tbody = document.getElementById('logsTableBody');
    data.logs.forEach(l => {
        tbody.innerHTML += `<tr>
            <td>${new Date(l.date).toLocaleString('es-NI')}</td>
            <td>${l.user||''}</td><td>${l.role||''}</td><td>${l.store||''}</td>
            <td><span class="badge badge-success">${l.action}</span></td>
            <td>${l.detail||''}</td></tr>`;
    });
}

// MODAL
let _modalSaveCallback = null;
function openModal(title, bodyHTML, onSave) {
    document.getElementById('modalTitle').innerHTML = `<i class="fas fa-edit"></i> ${title}`;
    document.getElementById('modalBody').innerHTML = bodyHTML;
    _modalSaveCallback = onSave;
    document.getElementById('modal').style.display = 'flex';
}
function closeModal() {
    document.getElementById('modal').style.display = 'none';
    _modalSaveCallback = null;
}
function saveModal() { if (_modalSaveCallback) _modalSaveCallback(); }

// FOTO DE PERFIL
function triggerPhotoUpload() {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*';
    input.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const base64 = await compressImage(file, 200);
        try {
            await apiCall(`users/${currentUser.id}/photo`, 'PUT', { photo: base64 });
            currentUser.photo = base64;
            const idx = data.users.findIndex(u => u.id === currentUser.id);
            if (idx !== -1) data.users[idx].photo = base64;
            initUI(); showToast('Foto actualizada');
        } catch { showToast('Error al guardar la foto', 'error'); }
    };
    input.click();
}

// COMPRIMIR IMAGEN
function compressImage(file, maxSize) {
    return new Promise((resolve) => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const img = new Image();
        img.onload = () => {
            let w = img.width, h = img.height;
            if (w > h) { h = h * maxSize / w; w = maxSize; }
            else { w = w * maxSize / h; h = maxSize; }
            canvas.width = w; canvas.height = h;
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/jpeg', 0.7));
        };
        img.src = URL.createObjectURL(file);
    });
}

// SISTEMA DE ALERTAS
function renderAlertBell() {
    const topBar = document.querySelector('.top-bar');
    if (!topBar) return;

    // Remover campana existente
    const existing = document.getElementById('alertBell');
    if (existing) existing.remove();

    // Solo para admin y store_admin
    if (!currentUser || currentUser.role === 'seller') return;

    // Filtrar alertas no leidas
    const unread = data.alerts.filter(a => !a.isRead);

    // Alertas automaticas de stock bajo
    const storeId = currentUser.role === 'store_admin' ? currentUser.storeId : currentStore?.id;
    const stockAlerts = [];
    if (storeId) {
        data.products.filter(p => p.active).forEach(p => {
            const stock = data.stock[`${storeId}_${p.id}`] || 0;
            if (stock === 0) stockAlerts.push({ product: p.name, stock, type: 'agotado' });
            else if (stock < p.minStock) stockAlerts.push({ product: p.name, stock, min: p.minStock, type: 'bajo' });
        });
    }

    const totalAlerts = unread.length + stockAlerts.length;

    const bell = document.createElement('div');
    bell.id = 'alertBell';
    bell.style.cssText = 'position:relative;cursor:pointer;padding:8px;border-radius:10px;background:#f5f5f5;display:flex;align-items:center;gap:6px;';
    bell.innerHTML = `
        <i class="fas fa-bell" style="font-size:20px;color:${totalAlerts > 0 ? '#dc3545' : '#666'};"></i>
        ${totalAlerts > 0 ? `<span style="position:absolute;top:-4px;right:-4px;background:#dc3545;color:white;border-radius:50%;width:18px;height:18px;font-size:11px;display:flex;align-items:center;justify-content:center;font-weight:700;">${totalAlerts > 9 ? '9+' : totalAlerts}</span>` : ''}
    `;
    bell.onclick = () => showAlertsPanel(unread, stockAlerts);
    topBar.appendChild(bell);
}

function showAlertsPanel(unread, stockAlerts) {
    const allAlerts = [
        ...stockAlerts.map(a => ({
            type: a.type === 'agotado' ? 'danger' : 'warning',
            icon: a.type === 'agotado' ? 'fas fa-times-circle' : 'fas fa-exclamation-triangle',
            title: a.type === 'agotado' ? 'Producto Agotado' : 'Stock Bajo',
            message: a.type === 'agotado'
                ? `<strong>${a.product}</strong> esta agotado`
                : `<strong>${a.product}</strong> - Stock: ${a.stock} (Min: ${a.min})`,
            auto: true
        })),
        ...unread.map(a => ({
            type: 'info',
            icon: 'fas fa-bell',
            title: a.title || 'Alerta',
            message: a.message,
            id: a.id,
            from: a.fromUser,
            auto: false
        }))
    ];

    const body = allAlerts.length > 0 ? allAlerts.map(a => `
        <div style="padding:12px;border-left:4px solid ${a.type==='danger'?'#dc3545':a.type==='warning'?'#ffc107':'#667eea'};
            background:${a.type==='danger'?'#f8d7da':a.type==='warning'?'#fff3cd':'#e8f0fe'};
            border-radius:0 8px 8px 0;margin-bottom:10px;">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
                <i class="${a.icon}" style="color:${a.type==='danger'?'#dc3545':a.type==='warning'?'#856404':'#667eea'};"></i>
                <strong style="font-size:13px;">${a.title}</strong>
                ${a.from ? `<span style="font-size:11px;color:#666;margin-left:auto;">de: ${a.from}</span>` : ''}
            </div>
            <div style="font-size:13px;">${a.message}</div>
            ${!a.auto && a.id ? `<button onclick="markAlertRead(${a.id})" style="margin-top:6px;font-size:11px;padding:3px 8px;background:#667eea;color:white;border:none;border-radius:4px;cursor:pointer;">Marcar leida</button>` : ''}
        </div>
    `).join('') : '<p style="text-align:center;color:#999;padding:20px;">Sin alertas pendientes</p>';

    openModal('Alertas del Sistema', body, null);

    // Ocultar botones del modal
    const footer = document.querySelector('.modal-footer');
    if (footer) footer.style.display = 'none';
}

async function markAlertRead(id) {
    try {
        await apiCall(`alerts/${id}/read`, 'PUT');
        const alert = data.alerts.find(a => a.id === id);
        if (alert) alert.isRead = true;
        closeModal();
        renderAlertBell();
        showToast('Alerta marcada como leida');
    } catch {}
}

async function sendRestockAlert(productId, productName) {
    const storeId = currentUser.role === 'seller' ? currentUser.storeId : currentStore?.id;
    const storeName = data.stores.find(s => s.id === storeId)?.name || '';
    try {
        await apiCall('alerts', 'POST', {
            title: 'Solicitud de Reabastecimiento',
            message: `<strong>${productName}</strong> necesita reabastecimiento en <strong>${storeName}</strong>`,
            fromUser: currentUser.name,
            fromRole: currentUser.role,
            storeId,
            productId,
            isRead: false
        });
        showToast('Alerta enviada al administrador');
        data.alerts = await apiCall('alerts');
    } catch { showToast('Error al enviar alerta', 'error'); }
}

// INICIALIZACIÓN
document.addEventListener('DOMContentLoaded', async () => {
    const sessionRestored = await loadData();
    if (sessionRestored) {
        document.getElementById('loginScreen').style.display = 'none';
        document.getElementById('mainSystem').style.display = 'block';
        initUI();
        if (currentUser.role === 'seller') loadPage('pos');
        else loadPage('dashboard');
    }
    console.log('StockMaster PRO v4.0');
});
