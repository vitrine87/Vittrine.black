// --- 1. CONFIGURAÇÕES E BACKEND (FIREBASE) ---
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.17.1/firebase-app.js";
import { getFirestore, collection, addDoc, deleteDoc, doc, onSnapshot, query, orderBy } from "https://www.gstatic.com/firebasejs/9.17.1/firebase-firestore.js";
import { getStorage, ref, uploadString, getDownloadURL } from "https://www.gstatic.com/firebasejs/9.17.1/firebase-storage.js";

// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyAn5-9Y1xkJ_aaiCnq9T4cN5HompWWKAeQ",
  authDomain: "vitrine-black-premium.firebaseapp.com",
  projectId: "vitrine-black-premium",
  storageBucket: "vitrine-black-premium.firebasestorage.app",
  messagingSenderId: "115261820396",
  appId: "1:115261820396:web:2d8a2115def817668f04c9"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);

// Variáveis de Estado
let ADMIN_PASS = localStorage.getItem('v_black_admin_pass') || "admin123";
let currentFileBase64 = "";
let PRODUTOS = []; 
let CAT_CORES = JSON.parse(localStorage.getItem('v_black_colors')) || { 
    "todos": "#D4AF37", "eletronicos": "#00f0ff", "moda": "#ff007f", "casa": "#00ff88" 
};
let WISHLIST = JSON.parse(localStorage.getItem('v_black_wish')) || [];
let USER = JSON.parse(localStorage.getItem('v_black_user')) || null;

// --- 2. HELPERS DE SEGURANÇA E UI ---
function sanitize(text) {
    const div = document.createElement('div');
    div.textContent = text || "";
    return div.innerHTML;
}

window.showToast = (message, icon = 'info-circle') => {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<i class="fas fa-${icon}"></i> <span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.animation = 'slideIn 0.3s ease-in reverse forwards';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
};
// Formata o campo de preço automaticamente (ex: 1500 -> 15,00)
const inputPreco = document.getElementById('p-preco-por');
inputPreco?.addEventListener('input', (e) => {
    let v = e.target.value.replace(/\D/g, "");
    v = (v / 100).toFixed(2).replace(".", ",");
    v = v.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    e.target.value = v;
});
// --- 3. EFEITOS VISUAIS (PARALLAX E 3D) ---
document.addEventListener('mousemove', (e) => {
    const x = (window.innerWidth / 2 - e.pageX) / 45;
    const y = (window.innerHeight / 2 - e.pageY) / 45;
    const particles = document.getElementById('particles-js');
    const glow = document.getElementById('dynamic-glow');
    if(particles) particles.style.transform = `translate(${x}px, ${y}px)`;
    if(glow) glow.style.transform = `translate(${-x * 1.5}px, ${-y * 1.5}px)`;
});

function apply3D(card) {
    const inner = card.querySelector('.card-3d');
    card.onmousemove = (e) => {
        const rect = card.getBoundingClientRect();
        const ax = (e.clientX - rect.left) / rect.width - 0.5;
        const ay = (e.clientY - rect.top) / rect.height - 0.5;
        inner.style.transform = `rotateY(${ax * 25}deg) rotateX(${ay * -25}deg)`;
    };
    card.onmouseleave = () => inner.style.transform = `rotateY(0deg) rotateX(0deg)`;
}

// --- 4. GESTÃO DE CATEGORIAS E BUSCA (ATUALIZAÇÃO PARTE 4) ---
function initCats() {
    const bar = document.getElementById('categoryBar');
    const select = document.getElementById('p-cat-select');
    const cats = Object.keys(CAT_CORES);
    
    if(bar) {
        bar.innerHTML = cats.map(c => `
            <div class="cat-wrapper" style="position:relative; display:inline-block">
                <button class="cat-btn ${c === 'todos' ? 'active' : ''}" 
                        onclick="window.setTheme('${c}', '${CAT_CORES[c]}', this)">
                    ${c.toUpperCase()}
                </button>
                ${(USER?.role === 'admin' && c !== 'todos') ? 
                    `<i class="fas fa-times-circle" onclick="window.deleteCategory('${c}')" 
                       style="position:absolute; top:-5px; right:0; color:#ff4444; cursor:pointer; font-size:12px;"></i>` 
                    : ''}
            </div>
        `).join('');
    }
    if(select) {
        select.innerHTML = cats.filter(c => c !== 'todos').map(c => `<option value="${c}">${c}</option>`).join('');
    }
}

// Busca Inteligente em tempo real
document.getElementById('searchInput')?.addEventListener('input', (e) => {
    const termo = e.target.value.toLowerCase().trim();
    const resultados = PRODUTOS.filter(p => 
        p.nome.toLowerCase().includes(termo) || 
        p.categoria.toLowerCase().includes(termo) ||
        (p.descricao && p.descricao.toLowerCase().includes(termo))
    );

    render(resultados);

    const grid = document.getElementById('productsGrid');
    if (resultados.length === 0 && termo !== "") {
        grid.innerHTML = `
            <div class="no-results" style="grid-column: 1/-1; text-align: center; padding: 40px; opacity: 0.7;">
                <i class="fas fa-search-minus" style="font-size: 3rem; margin-bottom: 10px;"></i>
                <p>Nenhum resultado para "${sanitize(termo)}"</p>
            </div>`;
    }
});

window.setTheme = (cat, color, btn) => {
    document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
    if(btn) btn.classList.add('active');
    document.documentElement.style.setProperty('--accent', color);
    const brandBlack = document.getElementById('brand-black');
    if(brandBlack) {
        brandBlack.style.color = color;
        brandBlack.style.textShadow = `0 0 15px ${color}`;
    }
    if(window.pJSDom && window.pJSDom[0]) {
        window.pJSDom[0].pJS.particles.color.value = color;
        window.pJSDom[0].pJS.particles.line_linked.color = color;
        window.pJSDom[0].pJS.fn.particlesRefresh();
    }
    const filtrados = (cat === 'todos') ? PRODUTOS : PRODUTOS.filter(p => p.categoria === cat);
    render(filtrados);
};

// --- 5. RENDERIZAÇÃO E PRODUTOS ---
function render(lista) {
    const grid = document.getElementById('productsGrid');
    if(!grid) return;
    grid.innerHTML = "";
    
    lista.forEach((p) => {
        const safeNome = sanitize(p.nome);
        const isFav = WISHLIST.some(w => w.nome === p.nome);
        const precoDeHtml = p.precoDe ? `<span class="price-old">R$ ${sanitize(p.precoDe)}</span>` : '';

        const wrap = document.createElement('div');
        wrap.className = 'card-wrap';
        wrap.innerHTML = `
            <div class="card-3d">
                ${p.precoDe ? `<div class="badge-discount">OFERTA</div>` : ''}
                <div class="card-actions">
                    <button class="wish-btn ${isFav ? 'active' : ''}" onclick="window.toggleWish('${safeNome.replace(/'/g, "\\'")}')">
                        <i class="fas fa-heart"></i>
                    </button>
                    ${USER?.role === 'admin' ? `
                        <button onclick="window.deleteProduct('${p.id}')" class="delete-prod-btn">
                            <i class="fas fa-trash"></i>
                        </button>
                    ` : ''}
                </div>
                <div class="card-img" style="background-image: url('${p.imagem}')" loading="lazy"></div>
                <div class="card-info">
                    <h3>${safeNome}</h3>
                    <div class="card-price">
                        ${precoDeHtml}
                        <div class="price-current">R$ ${sanitize(p.precoPor)}</div>
                    </div>
                    <a href="${p.link}" target="_blank" class="btn-buy">EU QUERO</a>
                </div>
            </div>
        `;
        apply3D(wrap);
        grid.appendChild(wrap);
        setTimeout(() => wrap.classList.add('is-visible'), 50);
    });
    const countEl = document.getElementById('wishlist-count');
    if(countEl) countEl.innerText = WISHLIST.length;
}

/* 6  LOGICA DE NEGÓCIO E FIREBASE */

window.toggleWish = (productName) => {
    const index = WISHLIST.findIndex(p => p.nome === productName);
    if (index > -1) {
        WISHLIST.splice(index, 1);
        window.showToast("Removido dos favoritos", "trash");
    } else {
        const prod = PRODUTOS.find(p => p.nome === productName);
        if(prod) {
            WISHLIST.push(prod);
            window.showToast("Adicionado aos favoritos", "heart");
        }
    }
    localStorage.setItem('v_black_wish', JSON.stringify(WISHLIST));
    render(document.querySelector('.wishlist-trigger').classList.contains('active') ? WISHLIST : PRODUTOS);
};

window.syncProducts = () => {
    const q = query(collection(db, "produtos"), orderBy("createdAt", "desc"));
    onSnapshot(q, (snapshot) => {
        PRODUTOS = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        render(PRODUTOS);
        initCats();
    });
}

window.deleteProduct = async (id) => {
    if(confirm("Remover item da nuvem permanentemente?")) {
        await deleteDoc(doc(db, "produtos", id));
        window.showToast("Produto removido", "check");
    }
};

document.getElementById('productForm').onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('.btn-save');
    btn.innerText = "Publicando...";
    btn.disabled = true;

    try {
        let finalImageUrl = document.getElementById('p-url').value;
        if (currentFileBase64) {
            const storageRef = ref(storage, `produtos/${Date.now()}.jpg`);
            await uploadString(storageRef, currentFileBase64, 'data_url');
            finalImageUrl = await getDownloadURL(storageRef);
        }

        const newCat = document.getElementById('new-cat-input').value.trim().toLowerCase();
        if(newCat && !CAT_CORES[newCat]) {
            CAT_CORES[newCat] = document.getElementById('new-cat-color')?.value || "#D4AF37";
            localStorage.setItem('v_black_colors', JSON.stringify(CAT_CORES));
        }

        await addDoc(collection(db, "produtos"), {
            nome: document.getElementById('p-nome').value,
            descricao: document.getElementById('p-desc').value,
            imagem: finalImageUrl,
            link: document.getElementById('p-link').value,
            categoria: newCat || document.getElementById('p-cat-select').value,
            precoDe: document.getElementById('p-preco-de').value,
            precoPor: document.getElementById('p-preco-por').value,
            createdAt: new Date()
        });

        window.showToast("Produto publicado!", "rocket");
        window.closeModal('adminModal');
        e.target.reset();
        currentFileBase64 = "";
        document.getElementById('preview-container').innerHTML = "";
    } catch (err) {
        window.showToast("Erro ao salvar", "exclamation-triangle");
    } finally {
        btn.innerText = "Publicar na Vitrine";
        btn.disabled = false;
    }
};

// --- 7. INICIALIZAÇÃO E PERSISTÊNCIA  ---

window.handleLogin = () => {
    const nome = document.getElementById('user-name').value.trim();
    const pass = document.getElementById('user-pass').value;
    if(!nome) return alert("Insira seu nome");

    if (pass === ADMIN_PASS) USER = { nome: nome, role: "admin" };
    else if (pass === "") USER = { nome: nome, role: "user" };
    else return alert("Senha incorreta!");
    
    localStorage.setItem('v_black_user', JSON.stringify(USER));
    window.showToast(`Bem-vindo, ${nome}!`, "user-check");
    
    // Pequeno delay para o toast aparecer antes do reload
    setTimeout(() => location.reload(), 1000);
};

window.logout = () => {
    localStorage.removeItem('v_black_user');
    window.showToast("Até breve!", "sign-out-alt");
    setTimeout(() => location.reload(), 1000);
};

window.showWishlist = () => {
    const btn = document.querySelector('.wishlist-trigger');
    btn.classList.toggle('active');
    const isFav = btn.classList.contains('active');
    render(isFav ? WISHLIST : PRODUTOS);
    const title = document.querySelector('.brand h1');
    if(title) title.innerHTML = isFav ? 'MEUS <span class="text-gold">FAVORITOS</span>' : 'VITRINE <span id="brand-black">BLACK</span>';
};

window.openModal = (id) => document.getElementById(id).style.display = 'block';
window.closeModal = (id) => document.getElementById(id).style.display = 'none';

function init() {
    //Persistência de Sessão
    if(USER) {
        const authSec = document.getElementById('auth-section');
        if(authSec) {
            authSec.innerHTML = `<div class="user-badge" style="display:flex; align-items:center; gap:10px; background:rgba(255,255,255,0.05); padding:5px 15px; border-radius:20px; border:1px solid rgba(212,175,55,0.3)">
                <i class="fas fa-crown" style="color:var(--gold)"></i>
                <span style="font-size:0.9rem">${USER.nome}</span>
                <button onclick="window.logout()" style="background:none; border:none; color:#ff4444; cursor:pointer; font-size:0.7rem; text-decoration:underline">Sair</button>
            </div>`;
        }
        if(USER.role === 'admin') {
            const adminBtn = document.getElementById('openAdmin');
            if(adminBtn) adminBtn.style.display = 'flex';
        }
    }
    
    window.syncProducts();

    if(document.getElementById('particles-js')) {
        particlesJS("particles-js", {
            "particles": {
                "number": { "value": 90 },
                "size": { "value": 2, "random": true },
                "color": { "value": "#D4AF37" },
                "line_linked": { "enable": true, "color": "#D4AF37", "opacity": 0.1 },
                "move": { "enable": true, "speed": 1 }
            }
        });
    }
}

/*Handler de upload de arquivo*/

const fileInput = document.getElementById('p-file');
if(fileInput) {
    fileInput.onchange = (e) => {
        const reader = new FileReader();
        reader.onload = () => {
            currentFileBase64 = reader.result;
            document.getElementById('preview-container').innerHTML = `<img src="${currentFileBase64}" style="width:100%; border-radius:10px; margin-top:10px; border: 1px solid var(--gold)">`;
        };
        reader.readAsDataURL(e.target.files[0]);
    };
}

// Iniciar app
init();
