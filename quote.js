/* KASTUDIOPRODUCTION — package price maths, shared by pricing.html and invoice.html.
   Prices themselves live in pricing-data.js. */
(root => {
  const baseMin = (g, type) => (g.baseMinFor && g.baseMinFor[type]) || g.baseMin;

  // S = { group, type, tier, minutes, material, addons: {id: qty}, rush, videos }
  // lines = price of ONE video, extra = what happens when there are several.
  function quote(P, S) {
    const g = P.groups.find(x => x.id === S.group), t = P.tiers[S.tier], lines = [];
    lines.push([`${g.name}, ${t.name}`, g.price[S.tier]]);
    const bm = baseMin(g, S.type);
    if (g.extraMinute && S.minutes > bm) lines.push([`+${S.minutes - bm} extra min`, (S.minutes - bm) * g.extraMinute]);
    if (g.material && S.material > g.material.limit) {
      const items = g.material.unit === 'items', over = S.material - g.material.limit;
      const steps = Math.ceil(over / (items ? P.materialStep.items : P.materialStep.hours));
      lines.push([items ? `Extra material (${over} photos/clips)` : `Extra footage (${over} h)`, steps * P.materialStep.price]);
    }
    P.addons.forEach(a => {
      const n = S.addons[a.id] || 0;
      if (n && !(a.includedIn && a.includedIn.includes(S.tier))) lines.push([a.qty && n > 1 ? `${a.name} ×${n}` : a.name, a.price * n]);
    });
    let per = lines.reduce((s, l) => s + l[1], 0);
    if (S.rush) { const r = Math.round(per * P.rushPct / 100); lines.push([`Rush delivery (+${P.rushPct}%)`, r]); per += r; }
    let total = per * S.videos;
    const extra = [];
    if (S.videos > 1) extra.push([`× ${S.videos} videos`, null]);
    if (S.videos >= P.bundle.minVideos) { const d = Math.round(total * P.bundle.pct / 100); extra.push([`Bundle discount (${P.bundle.pct}%)`, -d]); total -= d; }
    return { lines, extra, per, total, deposit: Math.ceil(total * P.depositPct / 100) };
  }
  root.KA_QUOTE = { quote, baseMin };
})(window);
