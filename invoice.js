/* KASTUDIOPRODUCTION — invoice and quotation maker (owner's tool, not linked from the site).
   Everything typed here is kept in this browser only (localStorage). This file is public on GitHub:
   never write customer details or bank details into it. */
(() => {
  const P = window.KA_PRICING, CFG = window.KA_CONFIG || {}, Q = window.KA_QUOTE;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const rm = n => (n < 0 ? '−' : '') + 'RM' + Math.abs(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = () => iso(new Date());
  const plusDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return iso(new Date(y, m - 1, d + n)); };
  const nice = s => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const app = $('#app');

  /* ---------- storage ---------- */
  const KEY = 'ka-invoices-v1';
  const DEFAULTS = {
    name: 'KASTUDIOPRODUCTION', phone: '0' + String(CFG.whatsapp || '').replace(/^60/, ''), email: '', address: '', ssm: '',
    bank: '', accName: '', accNo: '', qr: '', quoteDays: 14, dueDays: 7,
    terms: `${P.depositPct}% deposit to start. You get a watermarked draft to review.\nThe balance is paid before we send the final file.\nRevisions are requested within 14 days of the first draft.`
  };
  let db = { docs: [], settings: { ...DEFAULTS }, lastBackup: null };
  function read() {
    try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && Array.isArray(x.docs)) db = { ...x, settings: { ...DEFAULTS, ...x.settings } }; } catch { /* first visit */ }
  }
  function write() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
    catch { toast('Could not save. This browser has no storage space left or blocks it (private window?).', true); return false; }
  }
  read();
  // Another tab saved something: use its data so this tab doesn't overwrite it.
  addEventListener('storage', e => { if (e.key === KEY) { read(); if (route() !== 'edit' && !settingsDirty) render(); } });

  let toastT;
  function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = '', bad ? 7000 : 3200); }

  /* ---------- money ---------- */
  function sums(d) {
    const sub = r2(d.items.reduce((s, i) => s + r2(num(i.q) * num(i.p)), 0));
    const disc = Math.max(0, Math.min(Math.max(sub, 0), r2(d.discType === '%' ? sub * num(d.disc) / 100 : num(d.disc))));
    const total = r2(sub - disc);
    const paid = r2((d.payments || []).reduce((s, p) => s + p.amount, 0));
    const dep = Math.max(0, Math.min(total, Math.ceil(r2(total * num(d.depositPct) / 100))));
    return { sub, disc, total, paid, dep, bal: r2(total - paid) };
  }
  function status(d) {
    const s = sums(d);
    if (d.kind === 'quote') return d.invoiceId && db.docs.some(x => x.id === d.invoiceId) ? ['Invoiced', 'ok'] : d.due && d.due < today() ? ['Expired', 'off'] : ['Waiting', 'wait'];
    if (s.total > 0 && s.bal <= 0) return ['Paid', 'ok'];
    if (d.due && d.due < today()) return ['Overdue', 'bad'];
    return s.paid > 0 ? ['Part paid', 'part'] : ['Unpaid', 'wait'];
  }
  const LABEL = { invoice: 'Invoice', quote: 'Quotation' };
  function nextNo(kind) {
    const pre = `${kind === 'quote' ? 'QUO' : 'INV'}-${new Date().getFullYear()}-`;
    const top = db.docs.reduce((m, d) => d.no.startsWith(pre) ? Math.max(m, parseInt(d.no.slice(pre.length), 10) || 0) : m, 0);
    return pre + String(top + 1).padStart(3, '0');
  }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const waPhone = p => { let n = String(p || '').replace(/\D/g, ''); if (n.startsWith('00')) n = n.slice(2); if (n.startsWith('0')) n = '6' + n; else if (/^1\d{8,9}$/.test(n)) n = '60' + n; return n.length >= 10 ? n : ''; };

  /* ---------- job name, the owner's own way of naming: CLIENT<last 4 digits or username> VIDEO|DESIGN <PROJECT> ---------- */
  const code = c => { const u = String(c.user || '').trim().replace(/^@/, '').replace(/^client\s*/i, ''), n = String(c.phone || '').replace(/\D/g, ''); return u ? 'CLIENT' + u.toUpperCase() : n.length >= 4 ? 'CLIENT' + n.slice(-4) : ''; };
  const work = d => { const t = d.work || 'VIDEO', p = String(d.project || '').trim().toUpperCase(); return !p ? '' : p === t || p.startsWith(t + ' ') ? p : `${t} ${p}`; };
  const job = d => [code(d.client) || d.client.name.toUpperCase(), work(d)].filter(Boolean).join(' ');
  const who = d => d.client.name || code(d.client);

  /* ---------- package -> invoice lines ---------- */
  const newPkg = () => ({ group: '', type: '', tier: 'standard', minutes: 5, material: 0, addons: {}, rush: false, videos: 1 });
  function pkgItems(S) {
    if (S.group === 'reels') {
      const sets = Math.floor(S.videos / P.reels.bundleQty), rest = S.videos % P.reels.bundleQty, out = [];
      if (sets) out.push({ d: `Reels / TikTok edits, set of ${P.reels.bundleQty}`, n: '', q: sets, p: P.reels.bundlePrice });
      if (rest) out.push({ d: 'Reels / TikTok edit', n: '', q: rest, p: P.reels.single });
      return out;
    }
    const g = P.groups.find(x => x.id === S.group), t = P.tiers[S.tier], q = Q.quote(P, S), bm = Q.baseMin(g, S.type);
    const incl = [g.extraMinute ? `Up to ${bm} min` : `Up to ${bm * 60} seconds`];
    if (g.material) incl.push(g.material.unit === 'items' ? `${g.material.limit} photos/clips` : `${g.material.limit} h raw footage`);
    incl.push(`${t.revisions} revision round${t.revisions > 1 ? 's' : ''}`, S.rush ? 'rush delivery' : `${t.days} working days`);
    const items = q.lines.map(([label, price], i) => i ? { d: label.replace(/^\+(\d+) extra min$/, 'Extra length ($1 min)'), n: '', q: S.videos, p: price } : { d: `${S.type}, ${t.name} package`, n: incl.join(' · '), q: S.videos, p: price });
    q.extra.filter(e => e[1] !== null).forEach(e => items.push({ d: e[0], n: '', q: 1, p: e[1] }));
    return items;
  }

  // Reads the order message that pricing.html sends to WhatsApp.
  function parseOrder(text) {
    const lines = text.replace(/\r/g, '').split('\n').map(l => l.replace(/[*_]/g, '').trim());
    const get = k => { const l = lines.find(x => x.toLowerCase().startsWith(k.toLowerCase() + ':')); return l ? l.slice(k.length + 1).trim() : ''; };
    const S = newPkg(), video = get('Video');
    const g = P.groups.find(x => video.startsWith(x.name + ':'));
    if (!g) return null;
    S.group = g.id;
    const type = video.slice(g.name.length + 1).trim();
    S.type = g.types.includes(type) ? type : g.types[0];
    const tier = Object.keys(P.tiers).find(k => get('Package').startsWith(P.tiers[k].name));
    if (!tier) return null;
    S.tier = tier;
    S.minutes = g.extraMinute ? parseInt(get('Length'), 10) || Q.baseMin(g, S.type) : Q.baseMin(g, S.type);
    S.material = g.material ? parseInt((get('Material') || get('Raw footage')).replace(/^about\s*/i, ''), 10) || 0 : 0;
    S.videos = parseInt(get('Number of videos'), 10) || 1;
    lines.filter(l => l.startsWith('- ')).forEach(l => {
      if (/^- Rush delivery/.test(l)) S.rush = true;
      P.addons.forEach(a => { if (l.startsWith('- ' + a.name)) S.addons[a.id] = parseInt((l.match(/×(\d+)/) || [])[1], 10) || 1; });
    });
    const at = lines.findIndex(l => /^Notes:/i.test(l));
    return { S, name: get('Name'), deadline: get('Deadline'), notes: at < 0 ? '' : [get('Notes'), ...lines.slice(at + 1)].join('\n').trim(), estimate: num((get('Estimate').match(/RM\s*([\d,.]+)/) || [])[1]) };
  }

  /* ---------- routing ---------- */
  let doc = null, dirty = false, pkg = newPkg(), settingsDirty = false, filter = 'all', find = '', here = location.hash;
  const route = () => (location.hash.slice(1) || 'list').split('/')[0];
  const go = h => { if (location.hash === '#' + h) render(); else location.hash = h; };
  addEventListener('hashchange', () => {
    if ((dirty || settingsDirty) && !confirm('You have changes that are not saved. Leave without saving?')) { history.replaceState(null, '', here || '#list'); return; }
    dirty = settingsDirty = false; render(); scrollTo(0, 0);
  });
  addEventListener('beforeunload', e => { if (dirty || settingsDirty) e.preventDefault(); });

  function blank(kind) {
    const s = db.settings, d = today();
    return { id: uid(), kind, no: nextNo(kind), date: d, due: plusDays(d, num(kind === 'quote' ? s.quoteDays : s.dueDays)), client: { name: '', phone: '', user: '', email: '', address: '' }, work: 'VIDEO', project: '', items: [], disc: '', discType: 'RM', depositPct: P.depositPct, payments: [], notes: '', terms: s.terms };
  }
  function render() {
    here = location.hash;
    const r = route(), id = location.hash.split('/')[1];
    document.title = 'Invoice maker · KASTUDIOPRODUCTION';
    $$('[data-nav]').forEach(a => a.toggleAttribute('aria-current', a.dataset.nav === (r === 'edit' ? 'list' : r)));
    if (r === 'settings') return viewSettings();
    if (r === 'edit') {
      const found = db.docs.find(d => d.id === id);
      if (id === 'invoice' || id === 'quote') doc = blank(id);
      else if (found) doc = structuredClone(found);
      else return go('list');
      pkg = newPkg();
      return viewEdit();
    }
    doc = null; viewList();
  }

  /* ---------- list ---------- */
  function viewList() {
    const inv = db.docs.filter(d => d.kind === 'invoice'), month = today().slice(0, 7);
    const owed = inv.reduce((s, d) => s + Math.max(0, sums(d).bal), 0);
    const got = inv.flatMap(d => d.payments).filter(p => p.date.startsWith(month)).reduce((s, p) => s + p.amount, 0);
    const waiting = db.docs.filter(d => status(d)[0] === 'Waiting').length;
    app.innerHTML = `<section class="wrap">
      <div class="head"><h1>Invoices &amp; quotations</h1><div class="row"><a class="btn line" href="#edit/quote">New quotation</a><a class="btn main" href="#edit/invoice">New invoice</a></div></div>
      <dl class="stats"><div><dt>Still to collect</dt><dd>${rm(owed)}</dd></div><div><dt>Received this month</dt><dd>${rm(got)}</dd></div><div><dt>Quotations waiting</dt><dd>${waiting}</dd></div></dl>
      ${location.hostname === 'afronymous.github.io' ? '<p class="tip"><b>This page has moved to <a href="https://kaonestudio.com/invoice">kaonestudio.com/invoice</a>.</b> If you have records here, download a backup below, then restore it on the new page.</p>' : ''}
      ${db.settings.accNo || db.settings.qr ? '' : '<p class="tip">Your bank details are empty, so invoices won\'t say where to pay. <a href="#settings">Add them once in My details</a>.</p>'}
      <div class="tools"><input id="find" type="search" aria-label="Search" placeholder="Search name, phone, project or number" value="${esc(find)}">
      <select id="filter" aria-label="Show">${[['all', 'Everything'], ['invoice', 'Invoices'], ['quote', 'Quotations'], ['open', 'Not fully paid'], ['paid', 'Paid']].map(([v, l]) => `<option value="${v}"${v === filter ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div id="rows"></div>
      <div class="backup"><p>Saved in this browser only. ${db.lastBackup ? 'Last backup: ' + nice(db.lastBackup) + '.' : 'No backup yet.'} Clearing browser data deletes these records, so download a backup regularly. Use the same file to move them to another device.</p>
      <div class="row"><button class="btn line" id="backup">Download backup</button><label class="btn line">Restore backup<input type="file" id="restore" accept=".json,application/json"></label></div></div></section>`;
    const rows = () => {
      const f = find.toLowerCase().trim(), list = db.docs.filter(d => {
        const st = status(d)[0];
        if (filter === 'invoice' || filter === 'quote' ? d.kind !== filter : filter === 'paid' ? st !== 'Paid' : filter === 'open' ? d.kind !== 'invoice' || st === 'Paid' : false) return false;
        return !f || [d.no, job(d), d.client.name, d.client.phone].join(' ').toLowerCase().includes(f);
      }).sort((a, b) => b.date.localeCompare(a.date) || (b.saved || 0) - (a.saved || 0));
      $('#rows').innerHTML = list.length ? `<ul class="docs">${list.map(d => { const s = sums(d), [t, c] = status(d); return `<li><a href="#edit/${esc(d.id)}"><span class="d-no">${esc(d.no)}<small>${nice(d.date)}</small></span><span class="d-who"><b>${esc(job(d))}</b><small>${esc(d.client.name)}</small></span><span class="st ${c}">${t}</span><span class="d-rm">${rm(s.total)}${d.kind === 'invoice' && s.paid > 0 && s.bal > 0 ? `<small>${rm(s.bal)} left</small>` : ''}</span></a></li>`; }).join('')}</ul>`
        : `<p class="empty">${db.docs.length ? 'Nothing matches that search.' : 'No documents yet. Start with a new invoice, or a quotation if the price still needs the customer\'s OK.'}</p>`;
    };
    rows();
    $('#find').oninput = e => { find = e.target.value; rows(); };
    $('#filter').onchange = e => { filter = e.target.value; rows(); };
    $('#backup').onclick = () => {
      db.lastBackup = today(); write();
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: KEY, ...db }, null, 1)], { type: 'application/json' }));
      a.download = `kastudio-invoices-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); viewList();
    };
    $('#restore').onchange = async e => {
      try {
        const x = JSON.parse(await e.target.files[0].text());
        if (x.app !== KEY || !Array.isArray(x.docs) || !x.docs.every(d => d && d.id && d.no && d.client && LABEL[d.kind] && Array.isArray(d.items) && Array.isArray(d.payments))) throw 0;
        if (!confirm(`This backup has ${x.docs.length} document(s). Add them here? A document that is already here is replaced by the backup's version only if the backup's is newer.`)) return;
        const m = new Map(db.docs.map(d => [d.id, d]));
        x.docs.forEach(d => { const c = m.get(d.id); if (!c || (d.saved || 0) > (c.saved || 0)) m.set(d.id, d); });
        db.docs = [...m.values()];
        // keep details already typed on this device, fill only the empty ones
        Object.keys(DEFAULTS).forEach(k => { if (x.settings && x.settings[k] !== undefined && (!db.settings[k] || db.settings[k] === DEFAULTS[k])) db.settings[k] = x.settings[k]; });
        if (write()) { toast('Backup restored.'); viewList(); }
      } catch { toast('That file is not an invoice maker backup.', true); }
      finally { e.target.value = ''; }
    };
  }

  /* ---------- editor ---------- */
  const field = (k, l, v, x = '') => `<label class="f"><span>${l}</span><input data-k="${k}" value="${esc(v)}" ${x}></label>`;
  function viewEdit() {
    const saved = db.docs.some(d => d.id === doc.id), q = doc.kind === 'quote';
    const people = [...new Map(db.docs.filter(d => d.client.name).map(d => [d.client.name.toLowerCase(), d.client])).values()];
    app.innerHTML = `<section class="wrap edit"><div class="form">
      <div class="head"><h1>${saved ? esc(doc.no) : 'New ' + LABEL[doc.kind].toLowerCase()}</h1></div>
      <details class="card paste"${saved ? ' hidden' : ''}><summary>Fill from a WhatsApp order</summary><p>Copy the order message the customer sent from your pricing page and paste it here.</p><textarea id="order" rows="5" aria-label="WhatsApp order message" placeholder="Hi KASTUDIOPRODUCTION! I'd like to order a video edit. …"></textarea><button class="btn line" id="useOrder">Fill the ${LABEL[doc.kind].toLowerCase()}</button></details>

      <div class="card"><h2>Customer</h2><div class="grid">
        ${field('client.phone', 'Phone (WhatsApp)', doc.client.phone, 'type="tel" autocomplete="off" placeholder="012-345 6789"')}
        ${field('client.user', 'Username (optional, used instead of the 4 digits)', doc.client.user, 'autocomplete="off" placeholder="e.g. NAQIU"')}
        <label class="f"><span>Type of work</span><select data-k="work">${['VIDEO', 'DESIGN'].map(w => `<option${w === (doc.work || 'VIDEO') ? ' selected' : ''}>${w}</option>`).join('')}</select></label>
        ${field('project', 'Project name', doc.project, 'placeholder="e.g. MONTAGE RAYA"')}
        <p class="job">Saved as <b id="job"></b></p>
        ${field('client.name', 'Customer name on the invoice (optional)', doc.client.name, 'class="wide" list="people" autocomplete="off"')}
        ${field('client.email', 'Email (optional)', doc.client.email, 'type="email" autocomplete="off"')}
        ${field('client.address', 'Company / address (optional)', doc.client.address, 'autocomplete="off"')}
      </div><datalist id="people">${people.map(p => `<option value="${esc(p.name)}">${esc(p.phone)}</option>`).join('')}</datalist></div>

      <div class="card"><h2>What they're paying for</h2>
        <div class="tabs" role="group" aria-label="Add"><button type="button" data-tab="pkg" aria-pressed="true">Package</button><button type="button" data-tab="own" aria-pressed="false">Custom work</button></div>
        <div id="tabPkg"></div>
        <div id="tabOwn" hidden><div class="grid"><label class="f wide"><span>Description</span><input id="oD" placeholder="e.g. Restaurant wallpaper design, 3 m × 2 m"></label><label class="f wide"><span>Details (optional)</span><input id="oN" placeholder="e.g. 2 concepts, 3 revisions, print-ready PDF"></label><label class="f"><span>Quantity</span><input id="oQ" inputmode="decimal" value="1"></label><label class="f"><span>Price each (RM)</span><input id="oP" inputmode="decimal" placeholder="0.00"></label></div><button type="button" class="btn dark" id="addOwn">Add custom work</button></div>
        <div id="items"></div>
        <div class="grid three"><label class="f"><span>Discount</span><span class="duo"><input data-k="disc" inputmode="decimal" value="${esc(doc.disc)}" placeholder="0"><select data-k="discType" aria-label="Discount type"><option${doc.discType === 'RM' ? ' selected' : ''}>RM</option><option${doc.discType === '%' ? ' selected' : ''}>%</option></select></span></label>
        ${field('depositPct', 'Deposit to start (%)', doc.depositPct, 'inputmode="decimal"')}<div class="f"><span>Total</span><b id="tot"></b></div></div>
      </div>

      ${q ? '' : '<div class="card" id="pay"></div>'}

      <details class="card"><summary>Number, dates and terms</summary><div class="grid three">
        ${field('no', LABEL[doc.kind] + ' number', doc.no)}${field('date', 'Date', doc.date, 'type="date"')}${field('due', q ? 'Valid until' : 'Pay by', doc.due, 'type="date"')}</div>
        <label class="f"><span>Note to customer (optional)</span><textarea data-k="notes" rows="2">${esc(doc.notes)}</textarea></label>
        <label class="f"><span>Terms</span><textarea data-k="terms" rows="4">${esc(doc.terms)}</textarea></label></details>
      ${saved ? `<div class="row more">${q ? '<button class="btn line" id="convert">Make invoice from this</button>' : ''}<button class="btn line" id="copy">Duplicate</button><button class="btn danger" id="del">Delete</button></div>` : ''}
    </div>
    <aside class="side"><div class="acts"><button class="btn main" id="save">Save</button><button class="btn dark" id="pdf">Save as PDF</button><button class="btn wa" id="wa">WhatsApp</button></div><div class="stage"><div id="sheet"></div></div></aside></section>`;

    $$('[data-k]').forEach(el => el.addEventListener('input', () => {
      const k = el.dataset.k.split('.'); if (k[1]) doc[k[0]][k[1]] = el.value; else doc[k[0]] = el.value;
      if (el.dataset.k === 'client.name') { // a returning customer: bring back the phone and the rest
        const p = people.find(x => x.name.toLowerCase() === el.value.trim().toLowerCase());
        if (p) ['phone', 'user', 'email', 'address'].forEach(f => { if (!doc.client[f] && p[f]) { doc.client[f] = p[f]; $(`[data-k="client.${f}"]`).value = p[f]; } });
      }
      touch();
    }));
    $$('.tabs button').forEach(b => b.onclick = () => { $$('.tabs button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); $('#tabPkg').hidden = b.dataset.tab !== 'pkg'; $('#tabOwn').hidden = b.dataset.tab !== 'own'; });
    $('#addOwn').onclick = () => {
      const d = $('#oD').value.trim(), qn = num($('#oQ').value); if (!d) { $('#oD').focus(); return toast('Write what the work is first.', true); }
      if (qn <= 0) { $('#oQ').focus(); return toast('Quantity must be more than 0.', true); }
      doc.items.push({ d, n: $('#oN').value.trim(), q: qn, p: num($('#oP').value) });
      $('#oD').value = $('#oN').value = $('#oP').value = ''; $('#oQ').value = '1'; drawItems(); touch(); $('#oD').focus();
    };
    $('#useOrder').onclick = useOrder;
    $('#save').onclick = () => { if (save()) toast('Saved.'); };
    $('#pdf').onclick = () => { if (save()) { const t = document.title; document.title = `${job(doc)} - ${doc.no}`.replace(/[\\/:*?"<>|]/g, ' '); window.print(); document.title = t; } };
    $('#wa').onclick = sendWa;
    if ($('#copy')) $('#copy').onclick = () => derive(doc.kind, 'Copy made. Check it, then save.');
    if ($('#convert')) $('#convert').onclick = () => {
      const old = doc.invoiceId && db.docs.find(d => d.id === doc.invoiceId);
      if (old && !confirm(`${old.no} was already made from this quotation. Make another invoice?`)) return;
      derive('invoice', 'Invoice filled from the quotation. Check it, then save.');
    };
    if ($('#del')) $('#del').onclick = () => { if (confirm(`Delete ${doc.no}, ${job(doc)}? This cannot be undone.`)) { db.docs = db.docs.filter(d => d.id !== doc.id); if (write()) { dirty = false; go('list'); } } };
    drawPkg(); drawItems(); drawPay(); preview();
  }
  function touch() { dirty = true; drawPay(); preview(); }

  // New unsaved document based on the one on screen. Saves the current one first so no edit is lost.
  function derive(kind, msg) {
    if (!save()) return;
    const src = structuredClone(doc), b = blank(kind);
    doc = { ...b, client: src.client, work: src.work, project: src.project, items: src.items, disc: src.disc, discType: src.discType, depositPct: src.depositPct, notes: src.notes, terms: src.terms };
    if (kind === 'invoice' && src.kind === 'quote') doc.fromQuote = src.id;
    pkg = newPkg(); history.pushState(null, '', '#edit/' + kind); here = location.hash; dirty = true; viewEdit(); scrollTo(0, 0); toast(msg);
  }

  function useOrder() {
    const o = parseOrder($('#order').value);
    if (!o) return toast('I could not read that message. Paste the whole order message from the pricing page, or choose the package below.', true);
    if (doc.items.length && !confirm('Replace the items already in this document?')) return;
    doc.items = pkgItems(o.S);
    if (o.name) doc.client.name = o.name;
    if (!doc.project) doc.project = o.S.type;
    doc.notes = [o.deadline && 'Deadline: ' + o.deadline, o.notes].filter(Boolean).join('\n');
    doc.work = 'VIDEO'; dirty = true; viewEdit();
    const t = sums(doc).total;
    if (o.estimate && Math.abs(o.estimate - t) > .5) toast(`Check the price: the customer saw ${rm(o.estimate)}, today's prices give ${rm(t)}.`, true);
    else toast('Filled. Add the phone number.');
  }

  function drawPkg() {
    const g = P.groups.find(x => x.id === pkg.group), el = $('#tabPkg'), opt = (v, l, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(l)}</option>`;
    let h = `<div class="grid"><label class="f"><span>Video type</span><select data-p="group">${opt('', 'Choose…', !pkg.group)}${P.groups.map(x => opt(x.id, x.name, x.id === pkg.group)).join('')}${opt('reels', 'Reels / TikTok', pkg.group === 'reels')}</select></label>`;
    if (g) {
      h += `<label class="f"><span>Exact type</span><select data-p="type">${g.types.map(t => opt(t, t, t === pkg.type)).join('')}</select></label></div>
        <div class="tiers" role="radiogroup" aria-label="Package">${Object.entries(P.tiers).map(([k, t]) => `<label><input type="radio" name="tier" value="${k}"${k === pkg.tier ? ' checked' : ''}><b>${t.name}</b><span>RM${g.price[k]}</span></label>`).join('')}</div><div class="grid three">`;
      if (g.extraMinute) h += `<label class="f"><span>Length (min)</span><input data-p="minutes" type="number" min="1" max="60" value="${pkg.minutes}"></label>`;
      if (g.material) h += `<label class="f"><span>${g.material.unit === 'items' ? 'Photos / clips' : 'Raw footage (hours)'}</span><input data-p="material" type="number" min="0" value="${pkg.material}"></label>`;
      h += `<label class="f"><span>How many videos</span><input data-p="videos" type="number" min="1" value="${pkg.videos}"></label></div><fieldset class="adds"><legend>Extras</legend>`;
      h += P.addons.filter(a => !(a.includedIn || []).includes(pkg.tier)).map(a => a.qty
        ? `<label><input class="n" type="number" min="0" max="10" data-add="${a.id}" value="${pkg.addons[a.id] || 0}"> ${esc(a.name)} <small>RM${a.price} each</small></label>`
        : `<label><input type="checkbox" data-add="${a.id}"${pkg.addons[a.id] ? ' checked' : ''}> ${esc(a.name)} <small>RM${a.price}</small></label>`).join('');
      h += `<label><input type="checkbox" data-p="rush"${pkg.rush ? ' checked' : ''}> Rush delivery <small>+${P.rushPct}%</small></label></fieldset>`;
    } else if (pkg.group === 'reels') h += `<label class="f"><span>How many videos</span><input data-p="videos" type="number" min="1" value="${pkg.videos}"></label></div>`;
    else h += '</div>';
    el.innerHTML = h + (pkg.group ? '<button type="button" class="btn dark" id="addPkg"></button>' : '');
    const price = () => { if ($('#addPkg')) $('#addPkg').textContent = `Add package, ${rm(sums({ items: pkgItems(pkg) }).total)}`; };
    price();
    $$('[data-p],[data-add],[name=tier]', el).forEach(i => i.addEventListener(i.tagName === 'SELECT' || i.type === 'radio' || i.type === 'checkbox' ? 'change' : 'input', () => {
      const n = Math.max(0, Math.floor(num(i.value)));
      if (i.dataset.add) pkg.addons[i.dataset.add] = i.type === 'checkbox' ? +i.checked : Math.min(10, n);
      else if (i.name === 'tier') { pkg.tier = i.value; drawPkg(); $('[name=tier]:checked').focus(); }
      else if (i.dataset.p === 'group') { pkg = { ...newPkg(), group: i.value }; const x = P.groups.find(y => y.id === i.value); if (x) { pkg.type = x.types[0]; pkg.minutes = Q.baseMin(x, pkg.type); pkg.material = x.material ? x.material.limit : 0; } drawPkg(); $('[data-p=group]').focus(); }
      else if (i.dataset.p === 'type') { pkg.type = i.value; pkg.minutes = Q.baseMin(g, pkg.type); drawPkg(); $('[data-p=type]').focus(); }
      else if (i.dataset.p === 'rush') pkg.rush = i.checked;
      else pkg[i.dataset.p] = i.dataset.p === 'material' ? n : Math.max(1, n);
      price();
    }));
    if ($('#addPkg')) $('#addPkg').onclick = () => {
      doc.items.push(...pkgItems(pkg));
      if (!doc.project) { doc.project = pkg.type || 'Reels / TikTok edits'; $('[data-k=project]').value = doc.project; }
      pkg = newPkg(); drawPkg(); drawItems(); touch(); toast('Package added. You can still change any line.');
    };
  }

  function drawItems() {
    const el = $('#items');
    el.innerHTML = doc.items.length ? `<h3>Lines on the ${LABEL[doc.kind].toLowerCase()} <small>(description, quantity, price each in RM)</small></h3>` + doc.items.map((i, n) => `<div class="item" data-n="${n}"><input data-i="d" aria-label="Description" value="${esc(i.d)}"><input data-i="n" aria-label="Details" placeholder="Details" value="${esc(i.n)}"><input data-i="q" aria-label="Quantity" inputmode="decimal" value="${esc(i.q)}"><input data-i="p" aria-label="Price each in RM" inputmode="decimal" value="${esc(i.p)}"><button type="button" aria-label="Remove ${esc(i.d)}">×</button></div>`).join('') : '';
    $$('.item', el).forEach(row => {
      const n = +row.dataset.n;
      $$('input', row).forEach(x => x.oninput = () => { doc.items[n][x.dataset.i] = x.value; touch(); });
      $('button', row).onclick = () => { doc.items.splice(n, 1); drawItems(); touch(); };
    });
  }

  function drawPay() {
    const s = sums(doc); $('#tot').textContent = rm(s.total); $('#job').textContent = job(doc) || 'CLIENT…';
    const el = $('#pay'); if (!el) return;
    const depLeft = r2(s.dep - s.paid);
    el.innerHTML = `<h2>Payments received</h2>${doc.payments.length ? `<ul class="pays">${doc.payments.map((p, i) => `<li><span>${nice(p.date)}</span><b>${rm(p.amount)}</b><button type="button" data-x="${i}" aria-label="Remove payment of ${rm(p.amount)}">×</button></li>`).join('')}</ul>` : ''}
      ${s.total > 0 && s.bal <= 0 ? `<p class="good">Fully paid.${s.bal < 0 ? ` ${rm(-s.bal)} more than the total.` : ''}</p>` : s.total <= 0 ? '<p>Add the work first.</p>' : `<div class="row pay">${depLeft > 0 && s.dep < s.total ? `<button type="button" class="btn line" data-amt="${depLeft}">Deposit ${rm(depLeft)}</button>` : ''}<button type="button" class="btn line" data-amt="${s.bal}">${s.paid ? 'Balance' : 'Full'} ${rm(s.bal)}</button><span class="duo"><input id="amt" inputmode="decimal" aria-label="Other amount in RM" placeholder="Other amount"><button type="button" class="btn line" id="addAmt">Add</button></span></div>`}`;
    const add = a => { if (a <= 0) return toast('Type an amount first.', true); doc.payments.push({ date: today(), amount: r2(a) }); touch(); if (who(doc).trim() && save()) toast('Payment saved.'); };
    $$('[data-amt]', el).forEach(b => b.onclick = () => add(num(b.dataset.amt)));
    if ($('#addAmt')) $('#addAmt').onclick = () => add(num($('#amt').value));
    $$('[data-x]', el).forEach(b => b.onclick = () => { if (confirm('Remove this payment?')) { doc.payments.splice(+b.dataset.x, 1); touch(); } });
  }

  function save() {
    const bad = (k, m) => { const el = $(`[data-k="${k}"]`); if (el) { const box = el.closest('details'); if (box) box.open = true; el.focus(); } toast(m, true); return false; };
    doc.client.name = doc.client.name.trim(); doc.no = doc.no.trim();
    if (!who(doc)) return bad('client.phone', 'Add the customer\'s phone number or username first.');
    if (!work(doc)) return bad('project', 'Add the project name first.');
    if (!doc.items.length) return bad('', 'Add a package or custom work first.');
    if (!doc.date) return bad('date', 'Add the date first.');
    if (!doc.no) return bad('no', 'Add a number first.');
    read(); // another tab may have saved since
    if (db.docs.some(d => d.no === doc.no && d.id !== doc.id)) return bad('no', `${doc.no} is already used. Try ${nextNo(doc.kind)}.`);
    doc.items.forEach(i => { i.q = num(i.q); i.p = num(i.p); });
    doc.saved = Date.now();
    const at = db.docs.findIndex(d => d.id === doc.id), first = at < 0;
    if (first) db.docs.push(structuredClone(doc)); else db.docs[at] = structuredClone(doc);
    if (doc.fromQuote) { const s = db.docs.find(d => d.id === doc.fromQuote); if (s) s.invoiceId = doc.id; }
    if (!write()) return false;
    dirty = false;
    if (first) { history.replaceState(null, '', '#edit/' + doc.id); here = location.hash; const y = scrollY; viewEdit(); scrollTo(0, y); if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); }
    return true;
  }

  function sendWa() {
    if (!save()) return;
    const to = waPhone(doc.client.phone);
    if (!to) { $('[data-k="client.phone"]').focus(); return toast('Add the customer\'s phone number first.', true); }
    const s = sums(doc), c = db.settings, q = doc.kind === 'quote', m = [`Hi${doc.client.name ? ' ' + doc.client.name : ''}, here is your ${LABEL[doc.kind].toLowerCase()} from ${c.name}.`, '', `${LABEL[doc.kind]}: ${doc.no}`];
    if (doc.project) m.push(`Project: ${work(doc)}`);
    m.push(`Total: ${rm(s.total)}`);
    if (s.paid > 0) m.push(`Paid: ${rm(s.paid)}`, `Balance: ${rm(Math.max(0, s.bal))}`);
    else if (s.dep > 0 && s.dep < s.total) m.push(`Deposit to start: ${rm(s.dep)}`);
    if (doc.due && s.bal > 0) m.push(`${q ? 'Valid until' : 'Pay by'}: ${nice(doc.due)}`);
    if (!q && s.bal > 0 && c.accNo) m.push('', `Pay to: ${[c.bank, c.accNo, c.accName].filter(Boolean).join(', ')}`);
    if (q) m.push('', 'Reply OK if you agree and we can start.');
    window.open(`https://wa.me/${to}?text=${encodeURIComponent(m.join('\n'))}`, '_blank', 'noopener');
    toast('WhatsApp opened. Attach the PDF there before you send.');
  }

  /* ---------- the A4 page ---------- */
  function preview() {
    const s = sums(doc), c = db.settings, q = doc.kind === 'quote', br = t => esc(t).replace(/\n/g, '<br>'), full = s.total > 0 && s.bal <= 0 && !q;
    const line = (l, v, k = '') => `<div class="${k}"><dt>${l}</dt><dd>${v}</dd></div>`;
    $('#sheet').innerHTML = `<table class="pg"><thead><tr><td></td></tr></thead><tbody><tr><td class="body">
      <div class="s-top"><div class="s-us"><img src="assets/logo-192.png" alt=""><div><b>${esc(c.name)}</b><span>${[c.ssm && 'SSM ' + esc(c.ssm), br(c.address), esc(c.phone), esc(c.email)].filter(Boolean).join('<br>')}</span></div></div><div class="s-title"><strong>${LABEL[doc.kind]}</strong>${full ? '<em>Paid</em>' : ''}</div></div>
      <div class="s-info"><div><small>${q ? 'Prepared for' : 'Bill to'}</small><b>${esc(who(doc)) || 'Customer'}</b><span>${[br(doc.client.address), esc(doc.client.phone), esc(doc.client.email)].filter(Boolean).join('<br>')}</span></div><div><small>Project</small><b>${esc(work(doc)) || '–'}</b></div><dl>${line('Number', esc(doc.no))}${line('Date', nice(doc.date))}${doc.due && !full ? line(q ? 'Valid until' : 'Pay by', nice(doc.due)) : ''}</dl></div>
      <table class="s-items"><thead><tr><th>Description</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead><tbody>${doc.items.length ? doc.items.map(i => `<tr><td><b>${esc(i.d)}</b>${i.n ? `<span>${esc(i.n)}</span>` : ''}</td><td>${num(i.q)}</td><td>${rm(num(i.p))}</td><td>${rm(r2(num(i.q) * num(i.p)))}</td></tr>`).join('') : '<tr><td colspan="4" class="none">The work you add appears here.</td></tr>'}</tbody></table>
      <div class="s-end"><div class="s-pay">${!q && !full && (c.accNo || c.qr) ? `<small>How to pay</small><div class="s-bank">${c.qr ? `<img src="${esc(c.qr)}" alt="Payment QR">` : ''}<p>${[c.bank, c.accNo && `<b>${esc(c.accNo)}</b>`, c.accName].filter(Boolean).map((x, i) => x.startsWith('<b>') ? x : esc(x)).join('<br>')}<br>Reference: ${esc(doc.no)}</p></div>` : ''}</div>
      <dl class="s-sum">${s.disc ? line('Subtotal', rm(s.sub)) + line('Discount' + (doc.discType === '%' ? ` (${num(doc.disc)}%)` : ''), rm(-s.disc)) : ''}${line('Total', rm(s.total), 'big')}${s.paid > 0 ? line('Paid', rm(s.paid)) + line('Balance', rm(Math.max(0, s.bal)), full ? '' : 'due') : s.dep > 0 && s.dep < s.total ? line(`Deposit to start (${num(doc.depositPct)}%)`, rm(s.dep), 'due') + line('Balance before final file', rm(r2(s.total - s.dep))) : ''}</dl></div>
      ${doc.notes.trim() ? `<div class="s-text"><small>Note</small><p>${br(doc.notes.trim())}</p></div>` : ''}${doc.terms.trim() ? `<div class="s-text"><small>Terms</small><p>${br(doc.terms.trim())}</p></div>` : ''}
    </td></tr></tbody><tfoot><tr><td></td></tr></tfoot></table>`;
    fit();
  }
  function fit() { const st = $('.stage'), sh = $('#sheet'); if (!st || !sh) return; const k = Math.min(1, st.clientWidth / 794); sh.style.transform = `scale(${k})`; st.style.height = sh.offsetHeight * k + 'px'; }
  addEventListener('resize', fit); if (document.fonts) document.fonts.ready.then(fit);

  /* ---------- my details ---------- */
  function viewSettings() {
    const s = { ...db.settings }, f = (k, l, x = '') => `<label class="f"><span>${l}</span><input data-s="${k}" value="${esc(s[k])}" ${x}></label>`;
    app.innerHTML = `<section class="wrap narrow"><div class="head"><h1>My details</h1></div><p class="lead">Fill these once. They appear on every invoice and quotation, and stay in this browser.</p>
      <div class="card"><h2>Business</h2><div class="grid">${f('name', 'Business name')}${f('ssm', 'SSM number (optional)')}${f('phone', 'Phone')}${f('email', 'Email (optional)', 'type="email"')}</div><label class="f"><span>Address (optional)</span><textarea data-s="address" rows="2">${esc(s.address)}</textarea></label></div>
      <div class="card"><h2>Where customers pay</h2><div class="grid">${f('bank', 'Bank')}${f('accNo', 'Account number', 'inputmode="numeric" autocomplete="off"')}${f('accName', 'Account holder name', 'autocomplete="off"')}</div><div class="qr"><div id="qrBox"></div><label class="btn line">Choose DuitNow QR image<input type="file" id="qr" accept="image/*"></label><button type="button" class="btn danger" id="noQr">Remove QR</button></div></div>
      <div class="card"><h2>Starting values</h2><div class="grid">${f('quoteDays', 'Quotation valid for (days)', 'type="number" min="0"')}${f('dueDays', 'Invoice due in (days)', 'type="number" min="0"')}</div><label class="f"><span>Terms on new documents</span><textarea data-s="terms" rows="4">${esc(s.terms)}</textarea></label></div>
      <button class="btn main" id="saveS">Save my details</button></section>`;
    const qr = () => { $('#qrBox').innerHTML = s.qr ? `<img src="${esc(s.qr)}" alt="Your payment QR">` : ''; $('#noQr').hidden = !s.qr; };
    qr();
    $$('[data-s]').forEach(el => el.oninput = () => { s[el.dataset.s] = el.value; settingsDirty = true; });
    $('#qr').onchange = async e => {
      try {
        const img = await createImageBitmap(e.target.files[0]), k = Math.min(1, 700 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        s.qr = cv.toDataURL('image/png'); settingsDirty = true; qr();
      } catch { toast('That image could not be opened. Use a PNG or JPG.', true); }
    };
    $('#noQr').onclick = () => { s.qr = ''; settingsDirty = true; qr(); };
    $('#saveS').onclick = () => { read(); db.settings = s; if (write()) { settingsDirty = false; toast('Saved.'); } };
  }

  render();
})();
