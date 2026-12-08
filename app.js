/* KASTUDIOPRODUCTION v3 — interactions */
(() => {
  const CFG = window.KA_CONFIG || {};
  const REEL = window.KA_REEL || [];
  const WORK = window.KA_WORK || [];
  const PRICING = window.KA_PRICING || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasGsap = !!(window.gsap && window.ScrollTrigger);
  const root = document.documentElement;
  if (reduce) root.classList.add('reduce');
  if (!hasGsap) root.classList.add('no-gsap');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- WhatsApp + footer year ---------- */
  const wa = text => `https://wa.me/${CFG.whatsapp || '601125145629'}?text=${encodeURIComponent(text)}`;
  $$('[data-wa]').forEach(a => { a.href = wa(a.dataset.wa); });
  $$('.yr').forEach(y => { y.textContent = new Date().getFullYear(); });

  /* ---------- smooth scroll ---------- */
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new Lenis({ lerp: 0.11 });
    const raf = t => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
    if (hasGsap) lenis.on('scroll', ScrollTrigger.update);
  }
  const goTo = target => { if (lenis) lenis.scrollTo(target, { offset: -72 }); else target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); };
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href');
    const t = id.length > 1 && $(id);
    if (!t) return;
    e.preventDefault(); closeMenu(); goTo(t);
  }));

  /* ---------- nav ---------- */
  const nav = $('.nav'), burger = $('.burger'), menu = $('#menu');
  const alwaysSolid = document.body.classList.contains('design-page');
  const onScroll = () => nav.classList.toggle('solid', alwaysSolid || scrollY > 40);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  function closeMenu() { menu.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); burger.setAttribute('aria-label', 'Open menu'); }
  burger.addEventListener('click', () => {
    const open = !menu.classList.contains('open');
    menu.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

  /* ---------- hero showreel ---------- */
  const vids = $$('.hero-vid');
  const playlist = REEL.filter(r => !r.vertical);
  const nowTitle = $('.now-title'), nowBar = $('.now-bar i');
  if (playlist.length && vids.length === 2) {
    let i = 0, cur = 0;
    const load = (v, k) => { const r = playlist[k]; v.poster = `assets/reel/${r.id}.jpg`; v.src = `assets/reel/${r.id}.mp4`; v.load(); };
    const label = k => { nowTitle.textContent = playlist[k].title; };
    load(vids[0], 0); label(0);
    if (reduce) {
      vids[0].removeAttribute('src'); vids[0].load(); // poster only, no motion
    } else {
      const next = () => {
        const nxt = (i + 1) % playlist.length, other = 1 - cur;
        load(vids[other], nxt);
        vids[other].play().catch(() => {});
        vids[other].classList.add('is-on'); vids[cur].classList.remove('is-on');
        i = nxt; cur = other; label(i);
        setTimeout(() => { vids[1 - cur].pause(); }, 1300);
      };
      vids.forEach(v => {
        v.addEventListener('ended', () => { if (v === vids[cur]) next(); });
        v.addEventListener('timeupdate', () => { if (v === vids[cur] && v.duration) nowBar.style.transform = `scaleX(${v.currentTime / v.duration})`; });
        v.addEventListener('error', () => { if (v === vids[cur]) setTimeout(next, 3000); });
      });
      vids[0].play().catch(() => {});
      document.addEventListener('visibilitychange', () => { const v = vids[cur]; if (document.hidden) v.pause(); else v.play().catch(() => {}); });
    }
  }

  /* ---------- films ---------- */
  const grid = $('#filmGrid');
  const items = []; // lightbox list: {type, ...}
  if (grid) REEL.forEach((r, k) => {
    const b = document.createElement('button');
    b.type = 'button';
    // layout: big tile + 2 beside it, rows of 3, leftovers split the last row
    const rest = (REEL.length - 3) % 3, fromEnd = REEL.length - k;
    const size = k === 0 ? ' big' : (k >= 3 && rest === 2 && fromEnd <= 2) ? ' half' : (k >= 3 && rest === 1 && fromEnd === 1) ? ' full' : '';
    b.className = 'film rv' + size;
    b.setAttribute('aria-label', `Play ${r.title}, ${r.cat}`);
    b.innerHTML = `<span class="film-media"><img src="assets/reel/${esc(r.id)}.jpg" alt="" loading="lazy"><video muted loop playsinline preload="none" data-src="assets/reel/${esc(r.id)}.mp4"></video><span class="film-play" aria-hidden="true"></span></span>
      <span class="film-cap"><b>${esc(r.title)}</b><small>${esc(r.cat)}</small></span>`;
    const idx = items.push({ type: 'video', id: r.id, title: r.title, cat: r.cat, drive: r.drive }) - 1;
    b.addEventListener('click', () => openLB(idx, b));
    grid.appendChild(b);
  });
  // play previews: hover on desktop, in-view on touch
  const canHover = matchMedia('(hover: hover)').matches;
  const start = f => { const v = $('video', f); if (!v.src) v.src = v.dataset.src; v.play().then(() => f.classList.add('playing')).catch(() => {}); };
  const stop = f => { const v = $('video', f); if (v.src) v.pause(); f.classList.remove('playing'); };
  if (grid && !reduce) {
    if (canHover) {
      $$('.film', grid).forEach(f => { f.addEventListener('mouseenter', () => start(f)); f.addEventListener('mouseleave', () => stop(f)); });
    } else if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => es.forEach(e => (e.intersectionRatio > 0.6 ? start(e.target) : stop(e.target))), { threshold: [0, 0.6] });
      $$('.film', grid).forEach(f => io.observe(f));
    }
  }

  /* ---------- design page: work grouped by project ---------- */
  const CAMPAIGNS = {
    'DigitalDesart': { kind: 'In-house brand', text: 'Our printable products shop: brand identity, product listings, Pinterest pins and wall-art mockups.' },
    'Kad Kahwin Digital': { kind: 'Studio product', text: 'Digital wedding invitation themes, from songket to minimal floral.' },
    'Character design': { kind: 'AI animation', text: 'Character sheets drawn for an animated story, kept consistent from scene to scene.' },
    'Logos & identity': { kind: 'Clients', text: 'Logos, medals and business cards for companies, events and small businesses.' },
    'Posters & social': { kind: 'Clients', text: 'Event posters, launch posts and greetings made for social media.' },
    'Menus & print': { kind: 'Clients', text: 'Menus, banners and covers prepared for print.' }
  };
  const camps = $('#campaigns'), jump = $('#jump');
  if (camps) {
    const names = [...new Set(WORK.map(w => w.campaign))];
    const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    names.forEach((name, n) => {
      const list = WORK.filter(w => w.campaign === name);
      const meta = CAMPAIGNS[name] || { kind: 'Project', text: '' };
      const sec = document.createElement('section');
      sec.className = 'd-camp'; sec.id = slug(name);
      sec.innerHTML = `<div class="d-camp-head rv"><span class="d-no">${String(n + 1).padStart(2, '0')}</span><div><small>${esc(meta.kind)}</small><h2>${esc(name)}</h2></div><p>${esc(meta.text)}</p></div><div class="d-grid"></div>`;
      const g = $('.d-grid', sec);
      list.forEach(w => {
        const idx = items.push({ type: 'image', id: w.id, title: w.title, cat: name, w: w.w, h: w.h }) - 1;
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'd-piece rv';
        b.setAttribute('aria-label', `View ${w.title}`);
        b.innerHTML = `<span class="d-img" style="aspect-ratio:${w.w} / ${w.h}"><img src="assets/work/${esc(w.id)}.webp" width="${w.w}" height="${w.h}" alt="${esc(w.title)}" loading="lazy" decoding="async"></span><span class="d-cap">${esc(w.title)}</span>`;
        b.addEventListener('click', () => openLB(idx, b));
        g.appendChild(b);
      });
      camps.appendChild(sec);
      if (jump) { const a = document.createElement('a'); a.href = `#${sec.id}`; a.textContent = name; jump.appendChild(a); }
    });
  }

  /* ---------- service prices from pricing-data.js ---------- */
  const groups = (PRICING.groups || []).filter(g => g.price);
  const minOf = gs => Math.min(...gs.flatMap(g => Object.values(g.price)).filter(n => typeof n === 'number'));
  const fromPrice = { video: minOf(groups.filter(g => g.id !== 'ai')), ai: minOf(groups.filter(g => g.id === 'ai')) };
  $$('[data-from]').forEach(b => { const n = fromPrice[b.dataset.from]; if (isFinite(n)) b.textContent = `RM${n}`; });

  /* ---------- brief form ---------- */
  $$('[data-need]').forEach(a => a.addEventListener('click', () => {
    const r = $(`#brief input[value="${a.dataset.need}"]`); if (r) r.checked = true;
  }));
  const brief = $('#brief');
  if (brief) brief.addEventListener('submit', e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const lines = [`Hi KASTUDIOPRODUCTION, I need: ${f.get('need')}`];
    if (f.get('name')) lines.push(`Name: ${f.get('name')}`);
    if (f.get('about')) lines.push(`Project: ${f.get('about')}`);
    if (f.get('when')) lines.push(`Deadline: ${f.get('when')}`);
    window.open(wa(lines.join('\n')), '_blank', 'noopener');
  });

  /* ---------- lightbox ---------- */
  const lb = $('#lb'), lbMedia = $('.lb-media'), lbTitle = $('.lb-title'), lbCat = $('.lb-cat'), lbFull = $('.lb-full');
  let at = 0, lastFocus = null;
  function renderLB() {
    const it = items[at];
    lbMedia.innerHTML = '';
    if (it.type === 'video') {
      const v = document.createElement('video');
      Object.assign(v, { muted: true, loop: true, playsInline: true, controls: true, poster: `assets/reel/${it.id}.jpg` });
      v.src = `assets/reel/${it.id}.mp4`;
      lbMedia.appendChild(v);
      if (!reduce) v.play().catch(() => {});
    } else {
      const im = new Image(); im.src = `assets/work/${it.id}.webp`; im.alt = it.title; im.width = it.w; im.height = it.h;
      lbMedia.appendChild(im);
    }
    lbTitle.textContent = it.title; lbCat.textContent = it.cat;
    if (it.drive) { lbFull.href = it.drive; lbFull.hidden = false; } else { lbFull.hidden = true; lbFull.removeAttribute('href'); }
  }
  function openLB(i, from) {
    at = i; lastFocus = from || document.activeElement;
    renderLB(); lb.hidden = false; lenis && lenis.stop(); document.body.style.overflow = 'hidden';
    $('.lb-close').focus();
  }
  function closeLB() { lb.hidden = true; lbMedia.innerHTML = ''; lenis && lenis.start(); document.body.style.overflow = ''; lastFocus && lastFocus.focus(); }
  const stepLB = d => { at = (at + d + items.length) % items.length; renderLB(); };
  $('.lb-close').addEventListener('click', closeLB);
  $('.lb-prev').addEventListener('click', () => stepLB(-1));
  $('.lb-next').addEventListener('click', () => stepLB(1));
  lb.addEventListener('click', e => { if (e.target === lb || e.target === lbMedia) closeLB(); });
  addEventListener('keydown', e => {
    if (lb.hidden) return;
    if (e.key === 'Escape') closeLB();
    else if (e.key === 'ArrowLeft') stepLB(-1);
    else if (e.key === 'ArrowRight') stepLB(1);
    else if (e.key === 'Tab') {
      const f = $$('button, a[href]:not([hidden]), video[controls]', lb); const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  });
  let tx = null;
  lb.addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', e => { if (tx === null) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 50) stepLB(dx < 0 ? 1 : -1); tx = null; });

  /* ---------- how we work: draw the connector line when in view ---------- */
  const steps = $('.steps');
  if (steps) {
    if (reduce || !('IntersectionObserver' in window)) steps.classList.add('in');
    else new IntersectionObserver((es, o) => es.forEach(e => { if (e.isIntersecting) { steps.classList.add('in'); o.disconnect(); } }), { threshold: 0.35 }).observe(steps);
  }

  /* ---------- reveals ---------- */
  const heads = $$('.head, .trust, .svc, .steps li, .brief, .c-link');
  heads.forEach(el => el.classList.add('rv'));
  if (hasGsap && !reduce) {
    gsap.registerPlugin(ScrollTrigger);
    gsap.from('.hero-copy > *', { y: 30, opacity: 0, duration: 1.1, ease: 'power3.out', stagger: 0.09, delay: 0.1 });
    ScrollTrigger.batch('.rv', {
      start: 'top 88%', once: true,
      onEnter: els => gsap.to(els, { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.08, overwrite: true })
    });
    addEventListener('load', () => ScrollTrigger.refresh());
  } else {
    $$('.rv').forEach(el => { el.style.opacity = 1; el.style.transform = 'none'; });
  }
})();
