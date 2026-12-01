/* KASTUDIOPRODUCTION — pricing page / quote builder */
(() => {
  const P = window.KA_PRICING, CFG = window.KA_CONFIG || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const rm = n => 'RM' + Math.round(n).toLocaleString('en-MY');
  const wa = text => `https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(text)}`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TIERS = Object.keys(P.tiers);

  /* ---------- shared bits: nav, WhatsApp links, year ---------- */
  const burger = $('.burger'), menu = $('#menu');
  burger.addEventListener('click', () => {
    const open = !menu.classList.contains('open');
    menu.classList.toggle('open', open); burger.setAttribute('aria-expanded', String(open));
  });
  $$('#menu a').forEach(a => a.addEventListener('click', () => { menu.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); }));
  $$('[data-wa]').forEach(a => a.href = wa(a.dataset.wa));
  $$('.yr').forEach(e => e.textContent = new Date().getFullYear());

  /* ---------- state ---------- */
  const S = { group: null, type: null, tier: 'standard', minutes: 5, material: 0, addons: {}, rush: false, videos: 1 };
  const G = () => P.groups.find(g => g.id === S.group);
  const baseMin = () => { const g = G(); return (g.baseMinFor && g.baseMinFor[S.type]) || g.baseMin; };
  const busy = P.slots === 'busy';

  /* ---------- slot status ---------- */
  const pill = $('#slotPill');
  if (busy) { pill.classList.add('busy'); $('b', pill).textContent = 'Busy this week: longer queue, no rush jobs'; $('#rushRow').hidden = true; }
  $('#rushPct').textContent = P.rushPct; $('#bundlePct').textContent = P.bundle.pct;

  /* ---------- step 1: groups ---------- */
  const groupsEl = $('#groups'), typesEl = $('#types');
  P.groups.forEach(g => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'gcard'; b.dataset.id = g.id;
    b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false');
    b.innerHTML = `<span class="gmedia"><img src="assets/reel/${g.sample}.jpg" alt="" loading="lazy"><video muted loop playsinline preload="none" data-src="assets/reel/${g.sample}.mp4"></video></span>
      <span class="gbody"><b>${esc(g.name)}</b><small>${esc(g.types.slice(0, 4).join(' · '))}${g.types.length > 4 ? ' …' : ''}</small><em>from ${rm(g.price.basic)}</em></span>`;
    b.addEventListener('click', () => pickGroup(g.id));
    groupsEl.appendChild(b);
  });
  function pickGroup(id) {
    const changed = S.group !== id;
    S.group = id;
    const g = G();
    $$('.gcard').forEach(c => {
      const on = c.dataset.id === id; c.classList.toggle('on', on); c.setAttribute('aria-checked', String(on));
      const v = $('video', c);
      if (on) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause();
    });
    if (changed) { S.type = g.types[0]; S.minutes = baseMin(); S.material = g.material ? g.material.limit : 0; }
    typesEl.hidden = false;
    typesEl.innerHTML = '<span class="types-label">Exact type:</span>' + g.types.map(t =>
      `<button type="button" role="radio" aria-checked="${t === S.type}" class="chip${t === S.type ? ' on' : ''}" data-t="${esc(t)}">${esc(t)}</button>`).join('');
    $$('.chip', typesEl).forEach(c => c.addEventListener('click', () => {
      S.type = c.dataset.t; S.minutes = baseMin();
      pickGroup(id);
    }));
    $$('.step.is-locked').forEach(s => s.classList.remove('is-locked'));
    renderTiers(); renderSizers(); renderAddons(); update();
    if (changed && matchMedia('(max-width:900px)').matches) setTimeout(() => $('#step2').scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
  }

  /* ---------- step 2: tiers ---------- */
  function renderTiers() {
    const g = G();
    $('#tiers').innerHTML = TIERS.map(k => {
      const t = P.tiers[k];
      return `<button type="button" class="tcard${S.tier === k ? ' on' : ''}${t.popular ? ' pop' : ''}" data-k="${k}" role="radio" aria-checked="${S.tier === k}">
        ${t.popular ? '<span class="tpop">Most popular</span>' : ''}
        <span class="tname">${t.name}</span>
        <span class="tprice">${rm(g.price[k])}</span>
        <span class="tmeta"><b>${t.revisions}</b> revision round${t.revisions > 1 ? 's' : ''} · <b>${t.days}</b> working days</span>
        <ul>${t.includes.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
      </button>`;
    }).join('');
    $$('.tcard').forEach(c => c.addEventListener('click', () => { S.tier = c.dataset.k; renderTiers(); renderAddons(); update(); }));
  }

  /* ---------- step 3: length + material ---------- */
  function stepper(key, value, label, sub) {
    return `<div class="qty-row"><span><b>${label}</b><small>${sub}</small></span>
      <div class="stepper" data-key="${key}"><button type="button" aria-label="Less">−</button><output>${value}</output><button type="button" aria-label="More">+</button></div></div>`;
  }
  function renderSizers() {
    const g = G(), bm = baseMin(), el = $('#sizers');
    let h = '';
    if (g.extraMinute) h += stepper('minutes', S.minutes + ' min', 'Final video length', `Up to ${bm} min included · +${rm(g.extraMinute)} per extra minute`);
    else h += `<div class="qty-row qty-row--note"><span><b>Final video length</b><small>Up to ${bm * 60} seconds included. Longer? Send details on WhatsApp and we'll quote.</small></span></div>`;
    if (g.material) {
      const m = g.material, isItems = m.unit === 'items';
      h += stepper('material', isItems ? S.material : S.material + ' h',
        isItems ? 'Photos + video clips you will send' : 'Hours of raw footage',
        `Up to ${isItems ? m.limit + ' photos/clips' : m.limit + ' h'} included · +${rm(P.materialStep.price)} per extra ${isItems ? P.materialStep.items + ' photos/clips' : 'hour'}`);
    }
    el.innerHTML = h;
    $('#step3hint').textContent = g.material
      ? 'Your package already includes a set length and amount of material. Change these only if you have more.'
      : 'Short-form pieces are priced per piece, up to 60 seconds.';
    bindSteppers(el);
  }
  function bindSteppers(root) {
    $$('.stepper', root).forEach(st => {
      const [minus, plus] = $$('button', st), key = st.dataset.key;
      const step = dir => {
        const g = G();
        if (key === 'minutes') S.minutes = Math.min(60, Math.max(1, S.minutes + dir));
        else if (key === 'material') S.material = Math.max(0, S.material + dir * (g.material.unit === 'items' ? 10 : 1));
        else if (key === 'videos') S.videos = Math.min(20, Math.max(1, S.videos + dir));
        else S.addons[key] = Math.min(10, Math.max(0, (S.addons[key] || 0) + dir));
        const out = $('output', st), g2 = G();
        out.textContent = key === 'minutes' ? S.minutes + ' min' : key === 'material' ? (g2.material.unit === 'items' ? S.material : S.material + ' h')
          : key === 'videos' ? S.videos : S.addons[key];
        update();
      };
      minus.onclick = () => step(-1); plus.onclick = () => step(1);
    });
  }
  bindSteppers($('#step4'));

  /* ---------- step 4: add-ons ---------- */
  function renderAddons() {
    const el = $('#addons');
    el.innerHTML = P.addons.map(a => {
      const incl = a.includedIn && a.includedIn.includes(S.tier);
      if (incl) { delete S.addons[a.id]; return `<div class="addon addon--incl"><span><b>${esc(a.name)}</b><small>Included in ${P.tiers[S.tier].name}</small></span><span class="incl-tag">✓ Included</span></div>`; }
      if (a.qty) return stepper(a.id, S.addons[a.id] || 0, esc(a.name), `+${rm(a.price)} each`);
      return `<label class="addon"><input type="checkbox" data-a="${a.id}"${S.addons[a.id] ? ' checked' : ''}><span><b>${esc(a.name)}</b><small>+${rm(a.price)}</small></span></label>`;
    }).join('');
    bindSteppers(el);
    $$('input[data-a]', el).forEach(c => c.addEventListener('change', () => { S.addons[c.dataset.a] = c.checked ? 1 : 0; update(); }));
  }
  $('#rush').addEventListener('change', e => { S.rush = e.target.checked; update(); });

  /* ---------- price maths ---------- */
  function quote() {
    const g = G(), t = P.tiers[S.tier], lines = [];
    const base = g.price[S.tier];
    lines.push([`${g.name}, ${t.name}`, base]);
    const bm = baseMin();
    if (g.extraMinute && S.minutes > bm) lines.push([`+${S.minutes - bm} extra min`, (S.minutes - bm) * g.extraMinute]);
    if (g.material && S.material > g.material.limit) {
      const per = g.material.unit === 'items' ? P.materialStep.items : P.materialStep.hours;
      const steps = Math.ceil((S.material - g.material.limit) / per);
      lines.push([g.material.unit === 'items' ? `Extra material (${S.material - g.material.limit} photos/clips)` : `Extra footage (${S.material - g.material.limit} h)`, steps * P.materialStep.price]);
    }
    P.addons.forEach(a => {
      const n = S.addons[a.id] || 0;
      if (n && !(a.includedIn && a.includedIn.includes(S.tier))) lines.push([a.qty && n > 1 ? `${a.name} ×${n}` : a.name, a.price * n]);
    });
    let per = lines.reduce((s, l) => s + l[1], 0);
    if (S.rush && !busy) { const r = Math.round(per * P.rushPct / 100); lines.push([`Rush delivery (+${P.rushPct}%)`, r]); per += r; }
    let total = per * S.videos;
    const extra = [];
    if (S.videos > 1) extra.push([`× ${S.videos} videos`, null]);
    if (S.videos >= P.bundle.minVideos) { const d = Math.round(total * P.bundle.pct / 100); extra.push([`Bundle discount (${P.bundle.pct}%)`, -d]); total -= d; }
    return { lines, extra, per, total, deposit: Math.ceil(total * P.depositPct / 100) };
  }

  /* ---------- summary ---------- */
  const totalEl = $('#sumTotal'), subEl = $('#sumSub'), linesEl = $('#sumLines'), depEl = $('#sumDep'), codeEl = $('#sumCode'),
        goBtn = $('#sendWa'), mbar = $('#mbar'), mbarTotal = $('#mbarTotal');
  let lastTotal = 0;
  function code() {
    const g = G(), len = g.extraMinute ? `${S.minutes}MIN` : '60S';
    return `KA-${g.code}-${S.tier.slice(0, 3).toUpperCase()}-${len}${S.videos > 1 ? '-X' + S.videos : ''}`;
  }
  function update() {
    if (!S.group) return;
    const q = quote(), t = P.tiers[S.tier];
    animateTo(q.total);
    subEl.textContent = `${t.revisions} revision round${t.revisions > 1 ? 's' : ''} · ${S.rush && !busy ? 'rush' : t.days + ' working days'}${S.videos > 1 ? ` · ${rm(q.per)} per video` : ''}`;
    linesEl.innerHTML = q.lines.concat(q.extra).map(([k, v]) => `<li><span>${esc(k)}</span><b>${v === null ? '' : (v < 0 ? '−' + rm(-v) : rm(v))}</b></li>`).join('');
    depEl.hidden = false; $('b', depEl).textContent = rm(q.deposit);
    codeEl.textContent = 'Order code ' + code();
    goBtn.disabled = false; mbar.hidden = false;
  }
  function animateTo(v) {
    const from = lastTotal, start = performance.now(), dur = 380;
    lastTotal = v;
    const tick = now => {
      const p = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - p, 3), n = Math.round(from + (v - from) * e);
      totalEl.textContent = n.toLocaleString('en-MY'); mbarTotal.textContent = rm(n);
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ---------- send to WhatsApp ---------- */
  function send() {
    if (!S.group) return;
    const g = G(), t = P.tiers[S.tier], q = quote();
    const m = [`Hi KASTUDIOPRODUCTION! I'd like to order a video edit.`, ``,
      `Order code: ${code()}`, `Video: ${g.name}: ${S.type}`, `Package: ${t.name} (${t.revisions} revision rounds, ${t.days} working days)`];
    m.push(g.extraMinute ? `Length: ${S.minutes} min` : `Length: up to 60 s`);
    if (g.material) m.push(g.material.unit === 'items' ? `Material: about ${S.material} photos/clips` : `Raw footage: about ${S.material} h`);
    const ex = q.lines.slice(1).map(l => `- ${l[0]}: ${rm(l[1])}`);
    if (ex.length) m.push(`Extras:`, ...ex);
    if (S.videos > 1) m.push(`Number of videos: ${S.videos}`);
    q.extra.filter(e => e[1] !== null).forEach(e => m.push(`${e[0]}: −${rm(-e[1])}`));
    m.push(``, `Estimate: ${rm(q.total)} (deposit ${rm(q.deposit)})`);
    const name = $('#fName').value.trim(), when = $('#fWhen').value.trim(), note = $('#fNote').value.trim();
    if (name || when || note) m.push(``);
    if (name) m.push(`Name: ${name}`);
    if (when) m.push(`Deadline: ${when}`);
    if (note) m.push(`Notes: ${note}`);
    window.open(wa(m.join('\n')), '_blank', 'noopener');
  }
  goBtn.addEventListener('click', send);
  $('#mbarGo').addEventListener('click', send);
  // hide the mobile bar while the real summary card is on screen
  new IntersectionObserver(([e]) => mbar.classList.toggle('away', e.isIntersecting), { threshold: .3 }).observe($('.sum-card'));

  /* ---------- static price table ---------- */
  const lim = g => {
    const bm = g.baseMinFor ? `${g.baseMin} min (speech ${Object.values(g.baseMinFor)[0]} min)` : g.baseMin >= 5 ? `${g.baseMin} min` : `${g.baseMin * 60} s`;
    const mat = !g.material ? '' : g.material.unit === 'items' ? ` · ${g.material.limit} photos/clips` : ` · ${g.material.limit} h footage`;
    return bm + mat;
  };
  $('#ptable').innerHTML = `<thead><tr><th>Video type</th><th>Included</th>${TIERS.map(k => `<th>${P.tiers[k].name}</th>`).join('')}</tr></thead><tbody>` +
    P.groups.map(g => `<tr><th scope="row"><b>${esc(g.name)}</b><small>${esc(g.types.join(', '))}</small></th><td class="lim" data-l="Included">${lim(g)}</td>${TIERS.map(k =>
      `<td class="${P.tiers[k].popular ? 'pop' : ''}" data-l="${P.tiers[k].name}">${rm(g.price[k])}</td>`).join('')}</tr>`).join('') + '</tbody>';
  $('#reelsLine').textContent = `${rm(P.reels.single)} each, or ${P.reels.bundleQty} for ${rm(P.reels.bundlePrice)}`;
  $('#reelsWa').href = wa(`Hi KASTUDIOPRODUCTION, I'd like Reels / TikTok edits (${rm(P.reels.single)} each or ${P.reels.bundleQty} for ${rm(P.reels.bundlePrice)}). How many: `);
  $('#reelsWa').target = '_blank';

  $('#incl').innerHTML = TIERS.map(k => {
    const t = P.tiers[k];
    return `<div class="icard${t.popular ? ' pop' : ''}"><h3>${t.name}</h3><p><b>${t.revisions}</b> revision round${t.revisions > 1 ? 's' : ''}<br><b>${t.days}</b> working days</p><ul>${t.includes.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`;
  }).join('');
  $('#extras').innerHTML = [
    ...P.addons.map(a => `<li><span>${esc(a.name)}</span><b>${rm(a.price)}${a.qty ? ' each' : ''}</b></li>`),
    `<li><span>Extra length (montage, presentation, corporate, wedding, story)</span><b>${rm(25)} / min</b></li>`,
    `<li><span>Extra material</span><b>${rm(P.materialStep.price)} / ${P.materialStep.items} photos·clips or / hour of footage</b></li>`,
    busy ? '' : `<li><span>Rush delivery (when a slot is free)</span><b>+${P.rushPct}%</b></li>`,
    `<li><span>${P.bundle.minVideos}+ videos in one order</span><b>${P.bundle.pct}% off</b></li>`
  ].join('');

  // deep link: pricing.html?g=wedding&t=premium
  const qs = new URLSearchParams(location.search);
  if (qs.get('t') && P.tiers[qs.get('t')]) S.tier = qs.get('t');
  if (qs.get('g') && P.groups.some(g => g.id === qs.get('g'))) pickGroup(qs.get('g'));
})();
