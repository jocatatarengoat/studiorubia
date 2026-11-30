const menosMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- SMOOTH SCROLL (Lenis) ----------
// Desligado para quem prefere menos movimento ou se o CDN não carregar
const lenis = !menosMovimento && window.Lenis
  ? new Lenis({
      autoRaf: true,
      lerp: 0.09,
      anchors: { offset: -70 }, // links do menu param abaixo do topo fixo
    })
  : null;

// ---------- SPLASH ----------
const splash = document.getElementById('splash');
let splashFechado = false;

function fecharSplash() {
  if (splashFechado) return;
  splashFechado = true;
  splash.classList.add('saindo');
  document.body.classList.remove('carregando');
  lenis?.start();
  sessionStorage.setItem('splashVisto', '1');
  setTimeout(() => splash.remove(), 1000);
}

// Mostra a splash só uma vez por visita
if (sessionStorage.getItem('splashVisto') || menosMovimento) {
  splash.remove();
  document.body.classList.remove('carregando');
  splashFechado = true;
} else {
  lenis?.stop(); // trava a rolagem enquanto a splash aparece
  splash.addEventListener('click', fecharSplash);
  document.addEventListener('keydown', fecharSplash, { once: true });
  setTimeout(fecharSplash, 3400);
}

// ---------- APARECER AO ROLAR ----------
const observador = new IntersectionObserver((entradas) => {
  entradas.forEach((entrada) => {
    if (entrada.isIntersecting) {
      const el = entrada.target;
      el.classList.add('visivel');
      observador.unobserve(el);
      // tira o atraso depois que aparece, para o hover responder na hora
      setTimeout(() => { el.style.transitionDelay = ''; }, 1500);
    }
  });
}, { threshold: 0.15 });

document.querySelectorAll('.revelar').forEach((el, i) => {
  el.style.transitionDelay = `${(i % 4) * 0.12}s`;
  observador.observe(el);
});

// ---------- BRILHOS DOURADOS (topo e contato) ----------
// Qualquer <canvas class="brilhos"> ganha os pontinhos. Só anima quando está na tela.
function iniciarBrilhos(canvas) {
  const ctx = canvas.getContext('2d');
  let brilhos = [];
  let larg = 0, alt = 0;
  let ativo = false;

  function novoBrilho(emQualquerLugar) {
    return {
      x: Math.random() * larg,
      y: emQualquerLugar ? Math.random() * alt : alt + 10,
      raio: Math.random() * 2.2 + 0.6,
      vel: Math.random() * 0.35 + 0.1,
      fase: Math.random() * Math.PI * 2,
      cor: Math.random() > 0.5 ? '217,173,124' : '168,104,58',
    };
  }

  function ajustar() {
    const r = canvas.getBoundingClientRect();
    larg = r.width; alt = r.height;
    canvas.width = larg * devicePixelRatio;
    canvas.height = alt * devicePixelRatio;
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    const qtd = Math.min(70, Math.round(larg / 18));
    brilhos = Array.from({ length: qtd }, () => novoBrilho(true));
  }

  function desenhar(t) {
    if (!ativo) return;
    ctx.clearRect(0, 0, larg, alt);
    brilhos.forEach((b, i) => {
      b.y -= b.vel;
      b.x += Math.sin(t / 1500 + b.fase) * 0.25;
      if (b.y < -10) brilhos[i] = novoBrilho(false);
      const alfa = 0.35 + Math.sin(t / 500 + b.fase) * 0.3;
      ctx.beginPath();
      ctx.fillStyle = `rgba(${b.cor},${alfa})`;
      ctx.shadowColor = `rgba(${b.cor},.8)`;
      ctx.shadowBlur = 8;
      ctx.arc(b.x, b.y, b.raio, 0, Math.PI * 2);
      ctx.fill();
    });
    requestAnimationFrame(desenhar);
  }

  ajustar();
  window.addEventListener('resize', ajustar);
  // a seção de contato muda de altura quando o mapa carrega
  new ResizeObserver(ajustar).observe(canvas.parentElement);
  new IntersectionObserver(([e]) => {
    const antes = ativo;
    ativo = e.isIntersecting;
    if (ativo && !antes) requestAnimationFrame(desenhar);
  }).observe(canvas);
}

if (!menosMovimento) document.querySelectorAll('.brilhos').forEach(iniciarBrilhos);

// ---------- INCLINAÇÃO 3D E LUZ QUE SEGUE O MOUSE NOS CARDS ----------
if (!menosMovimento && window.matchMedia('(hover: hover)').matches) {
  document.querySelectorAll('.servicos article').forEach((card) => {
    const alvo = card;
    card.addEventListener('pointermove', (e) => {
      const r = alvo.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;  // 0 a 1
      const y = (e.clientY - r.top) / r.height;
      alvo.style.setProperty('--mx', `${x * 100}%`);
      alvo.style.setProperty('--my', `${y * 100}%`);
      alvo.style.setProperty('--ry', `${(x - 0.5) * 12}deg`);
      alvo.style.setProperty('--rx', `${(0.5 - y) * 12}deg`);
    });
    card.addEventListener('pointerleave', () => {
      alvo.style.setProperty('--rx', '0deg');
      alvo.style.setProperty('--ry', '0deg');
    });
  });
}

// ---------- GALERIA: CARROSSEL CURVO (inspirado no "Reelmark") ----------
// Os cards correm sozinhos em loop, dá pra arrastar (mouse ou dedo) e usar as setas.
// Os da ponta giram e crescem, como se estivessem por dentro de um cilindro.
const reel = document.querySelector('.reel');
const trilho = reel.querySelector('.reel-trilho');
const originais = [...trilho.children];

// Duplica as fotos antes e depois, para o loop não ter fim visível
const copiar = () => originais.map((c) => {
  const k = c.cloneNode(true);
  k.setAttribute('aria-hidden', 'true');
  k.tabIndex = -1;
  return k;
});
trilho.prepend(...copiar());
trilho.append(...copiar());
const cards = [...trilho.children];

let larguraSet = 0;   // largura de um conjunto de fotos
let passo = 0;        // largura de um card + espaço
let pos = 0;          // posição atual
let alvo = 0;         // para onde a posição está indo (suaviza setas e arrasto)
let pausado = false;
const velocidade = menosMovimento ? 0 : 0.035; // px por ms

function medir() {
  const gap = parseFloat(getComputedStyle(trilho).columnGap) || 0;
  passo = originais[0].offsetWidth + gap;
  larguraSet = passo * originais.length;
}

function desenharReel() {
  const x = ((pos % larguraSet) + larguraSet) % larguraSet;
  trilho.style.transform = `translate3d(${-(larguraSet + x)}px,0,0)`;
  const r = reel.getBoundingClientRect();
  const meio = r.left + r.width / 2;
  const meiaLargura = r.width / 2;
  cards.forEach((c, i) => {
    // posição do centro do card calculada sem ler o layout (mais leve)
    const centro = r.left + i * passo + passo / 2 - (larguraSet + x);
    const d = Math.max(-1.3, Math.min(1.3, (centro - meio) / meiaLargura));
    c.style.setProperty('--rot', `${(-d * 24).toFixed(2)}deg`);
    c.style.setProperty('--esc', (1 + d * d * 0.13).toFixed(3));
  });
}

let ultimo = performance.now();
function animarReel(t) {
  const dt = Math.min(50, t - ultimo);
  ultimo = t;
  if (!pausado && !arrastando) alvo += velocidade * dt;
  pos += (alvo - pos) * 0.12;
  desenharReel();
  requestAnimationFrame(animarReel);
}

// Arrastar
let arrastando = false, inicioX = 0, inicioAlvo = 0, moveu = false;
reel.addEventListener('pointerdown', (e) => {
  arrastando = true; moveu = false;
  inicioX = e.clientX; inicioAlvo = alvo;
});
reel.addEventListener('pointermove', (e) => {
  if (!arrastando) return;
  const dx = e.clientX - inicioX;
  if (!moveu && Math.abs(dx) > 6) {
    moveu = true;
    reel.classList.add('arrastando');
    reel.setPointerCapture(e.pointerId); // só captura quando vira arrasto, para o clique abrir a foto
  }
  alvo = inicioAlvo - dx;
  pos = alvo;
});
const soltar = () => { arrastando = false; reel.classList.remove('arrastando'); };
reel.addEventListener('pointerup', soltar);
reel.addEventListener('pointercancel', soltar);

// Pausa com o mouse em cima ou com foco no teclado
reel.addEventListener('mouseenter', () => { pausado = true; });
reel.addEventListener('mouseleave', () => { pausado = false; });
reel.addEventListener('focusin', () => { pausado = true; });
reel.addEventListener('focusout', () => { pausado = false; });

// Setas: anda um card (arredondado para encaixar)
document.querySelectorAll('.reel-seta').forEach((b) => {
  b.addEventListener('click', () => {
    alvo = Math.round(alvo / passo) * passo + Number(b.dataset.dir) * passo;
  });
});

medir();
window.addEventListener('resize', medir);
requestAnimationFrame(animarReel);

// ---------- AMPLIAR FOTO DA GALERIA ----------
const zoom = document.getElementById('zoom');
const zoomImg = zoom.querySelector('img');

trilho.addEventListener('click', (e) => {
  const card = e.target.closest('.reel-card');
  if (!card || moveu) return; // foi arrasto, não clique
  const img = card.querySelector('img');
  zoomImg.src = img.src;
  zoomImg.alt = img.alt;
  zoom.showModal();
  lenis?.stop(); // a página não rola atrás da foto ampliada
});

zoom.addEventListener('click', (e) => {
  if (e.target === zoom) zoom.close();
});
zoom.addEventListener('close', () => lenis?.start());
