(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
const main = $('main'), dock = $('.dock'), topnav = $('nav');
const insp = $('#inspect'), scrim = $('.scrim'), lb = $('#lb');
let openPanel = null, lbOpen = false, lastFocus = null, lastLb = null, cur = null, group = [], gi = 0;

/* theme */
const isDark = () => (root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
function toggleTheme() {
  const t = isDark() ? 'light' : 'dark';
  root.dataset.theme = t;
  try { localStorage.setItem('theme', t); } catch (e) {}
}
$('#theme').addEventListener('click', toggleTheme);

/* scroll progress and section spy */
const bar = $('.progress');
const onScroll = () => {
  const h = root.scrollHeight - innerHeight;
  bar.style.setProperty('--p', h > 0 ? Math.min(1, scrollY / h) : 0);
};
addEventListener('scroll', onScroll, { passive: true });
onScroll();
const links = $$('.dock a');
const spyIO = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  const id = e.target.dataset.spyId;
  links.forEach(a => {
    const on = a.dataset.spy.split(' ').includes(id);
    a.classList.toggle('on', on);
    on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  });
}), { rootMargin: '-45% 0px -50% 0px' });
Object.entries({ top: $('header.hero'), about: $('#about'), projects: $('#projects'), experience: $('#experience'), skills: $('#skills'), education: $('#education'), contact: $('#contact') })
  .forEach(([id, el]) => { if (el) { el.dataset.spyId = id; spyIO.observe(el); } });

/* reveal on scroll */
const rio = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); }
}), { threshold: 0.1 });
$$('.stat,.fact,.panel,.project,.timeline-item,.skill,.cert').forEach(el => {
  el.classList.add('reveal');
  reduce ? el.classList.add('in') : rio.observe(el);
});

/* count up numbers */
$$('.stat strong').forEach(el => {
  const m = el.textContent.match(/^(\d+)(.*)$/);
  if (!m || reduce) return;
  const n = +m[1], suf = m[2];
  el.textContent = '0' + suf;
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    const t0 = performance.now();
    (function f(t) {
      const k = Math.min(1, (t - t0) / 900);
      el.textContent = Math.round(n * (1 - Math.pow(1 - k, 3))) + suf;
      if (k < 1) requestAnimationFrame(f);
    })(t0);
  });
  io.observe(el);
});

/* project filters */
const projects = $$('.project'), chips = $$('.fchip'), fcount = $('.fcount');
function applyFilter(f) {
  projects.forEach(p => { p.hidden = !(f === 'all' || p.dataset.cat === f); });
  chips.forEach(c => c.setAttribute('aria-pressed', String(c.dataset.f === f)));
  fcount.textContent = 'Showing ' + projects.filter(p => !p.hidden).length + ' of ' + projects.length;
}
chips.forEach(c => {
  const f = c.dataset.f;
  c.querySelector('b').textContent = f === 'all' ? projects.length : projects.filter(p => p.dataset.cat === f).length;
  c.addEventListener('click', () => applyFilter(f));
});
applyFilter('all');

/* frame size labels */
if ('ResizeObserver' in window) {
  const ro = new ResizeObserver(es => es.forEach(e => {
    const r = e.target.getBoundingClientRect();
    e.target.dataset.size = Math.round(r.width) + ' × ' + Math.round(r.height);
  }));
  projects.forEach(p => ro.observe(p));
}

/* inspector panel */
const visible = () => projects.filter(p => !p.hidden);
const setInert = v => [main, dock, topnav].forEach(el => { if (el) el.inert = v; });
function fill(p) {
  cur = p;
  $('.i-frame', insp).textContent = p.dataset.frame;
  $('.i-title', insp).textContent = p.querySelector('h3').textContent;
  const body = $('.i-body', insp);
  body.replaceChildren();
  const para = html => { const d = document.createElement('p'); d.innerHTML = html; return d; };
  const sec = (title, ...nodes) => {
    const s = document.createElement('div'); s.className = 'i-sec';
    const h = document.createElement('h4'); h.textContent = title;
    s.append(h, ...nodes); body.append(s); return s;
  };
  const type = Array.from(p.querySelector('.project-type').children).map(c => c.textContent).join(', ');
  sec('Overview', para(type), para(p.querySelector('.project-lead').innerHTML));
  const ft = p.querySelector('.feature-text');
  if (ft) sec(ft.querySelector('h4').textContent, para(ft.querySelector('p').innerHTML));
  sec('Tools', p.querySelector('.chips').cloneNode(true));
  const cg = p.querySelector('.case-grid');
  if (cg) {
    const s = sec('Case study', cg.cloneNode(true));
    const note = p.querySelector('.project-note');
    if (note) s.append(para(note.innerHTML));
  }
  const figs = $$('figure', p);
  if (figs.length) {
    const a = document.createElement('div'); a.className = 'i-assets';
    figs.forEach(f => a.append(f.cloneNode(true)));
    sec('Assets', a);
  }
  body.scrollTop = 0;
}
function openInspect(p) {
  lastFocus = document.activeElement;
  fill(p);
  scrim.hidden = false; insp.hidden = false;
  setInert(true);
  requestAnimationFrame(() => { scrim.classList.add('open'); insp.classList.add('open'); });
  $('[data-close]', insp).focus();
  openPanel = 'inspect';
}
function closeInspect() {
  insp.classList.remove('open'); scrim.classList.remove('open');
  const done = () => { insp.hidden = true; scrim.hidden = true; setInert(false); openPanel = null; if (lastFocus) lastFocus.focus(); };
  reduce ? done() : setTimeout(done, 280);
}
function step(d) {
  const v = visible(); if (!v.length) return;
  fill(v[(v.indexOf(cur) + d + v.length) % v.length]);
}

/* image viewer */
function showImg() {
  const im = group[gi], big = $('img', lb), fig = im.closest('figure');
  big.src = im.currentSrc || im.src; big.alt = im.alt;
  $('figcaption', lb).textContent = fig && fig.querySelector('figcaption') ? fig.querySelector('figcaption').textContent : im.alt;
  $$('[data-lb]', lb).forEach(b => { b.hidden = group.length < 2; });
}
function openLb(img) {
  group = $$('img', img.closest('.gallery,.feature,.i-assets'));
  gi = group.indexOf(img);
  lastLb = document.activeElement;
  showImg();
  lb.hidden = false; lbOpen = true; insp.inert = true;
  if (openPanel !== 'inspect') setInert(true);
  $('.lb-close', lb).focus();
}
function closeLb() {
  lb.hidden = true; lbOpen = false; insp.inert = false;
  if (openPanel !== 'inspect') setInert(false);
  if (lastLb) lastLb.focus();
}
const moveLb = d => { gi = (gi + d + group.length) % group.length; showImg(); };

/* toast and copy */
function toast(msg) {
  const t = $('.toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.id); toast.id = setTimeout(() => t.classList.remove('show'), 1800);
}

document.addEventListener('click', e => {
  const t = e.target;
  const img = t.closest('.gallery img,.feature img,.i-assets img');
  if (img) { openLb(img); return; }
  const btn = t.closest('.inspect-btn');
  if (btn) { openInspect(btn.closest('.project')); return; }
  const lbBtn = t.closest('[data-lb]');
  if (lbBtn) { moveLb(+lbBtn.dataset.lb); return; }
  if (t.closest('[data-close]')) { t.closest('#lb') ? closeLb() : closeInspect(); return; }
  if (t === scrim) { closeInspect(); return; }
  if (t === lb) { closeLb(); return; }
  if (t.closest('[data-prev]')) { step(-1); return; }
  if (t.closest('[data-next]')) { step(1); return; }
  const cp = t.closest('[data-copy]');
  if (cp && navigator.clipboard) {
    navigator.clipboard.writeText(cp.dataset.copy).then(() => toast('Email copied'), () => toast('Could not copy, please select it'));
  }
});

addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (lbOpen) closeLb(); else if (openPanel === 'inspect') closeInspect(); return; }
  if (e.key === 'Tab' && (lbOpen || openPanel === 'inspect')) {
    const box = lbOpen ? lb : insp;
    const f = $$('button,a[href]', box).filter(x => !x.hidden && x.offsetParent !== null);
    if (!f.length) return;
    const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    return;
  }
  if (lbOpen) { if (e.key === 'ArrowLeft') moveLb(-1); if (e.key === 'ArrowRight') moveLb(1); return; }
  if (openPanel === 'inspect') { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const i = '123456'.indexOf(e.key);
  if (i > -1 && links[i]) links[i].click();
  if (e.key === 't' || e.key === 'T') toggleTheme();
});
})();
