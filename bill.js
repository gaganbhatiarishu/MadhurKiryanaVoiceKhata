/* Bill text and PDF. The PDF page is drawn on a canvas so ₹ and Hindi names print correctly. */
(function (root) {
  'use strict';
  const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const label = i => [i.qty || '', i.unit, i.name].filter(Boolean).join(' ');

  function totals(bill) {
    const p = v => Math.round((Number(v) || 0) * 100);
    const sub = bill.items.reduce((a, i) => a + p(i.price), 0);
    const discount = Math.max(0, p(bill.discount)), extra = Math.max(0, p(bill.extra));
    return { sub: sub / 100, discount: discount / 100, extra: extra / 100, grand: (sub - discount + extra) / 100 };
  }

  const when = bill => new Date(bill.date || Date.now()).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

  function summary(bill) {
    const t = totals(bill), out = [];
    if (t.discount || t.extra) out.push(['Subtotal', money(t.sub)]);
    if (t.discount) out.push(['Discount', '- ' + money(t.discount)]);
    if (t.extra) out.push(['Extra charges', money(t.extra)]);
    out.push(['TOTAL', money(t.grand)]);
    return out;
  }

  function text(bill, whatsapp) {
    const b = s => whatsapp ? '*' + s + '*' : s;
    const lines = [b(bill.shop || 'Bill')];
    if (bill.customer) lines.push('Customer: ' + bill.customer);
    lines.push('Date: ' + when(bill), '------------------------------');
    bill.items.forEach((i, n) => lines.push((n + 1) + '. ' + label(i) + ' — ' + money(i.price)));
    lines.push('------------------------------');
    summary(bill).forEach(([k, v]) => lines.push(k === 'TOTAL' ? b(k + ': ' + v) : k + ': ' + v));
    lines.push('', 'Thank you! Please visit again. 🙏');
    return lines.join('\n');
  }

  const W = 1190, H = 1684, M = 80;               // A4 at 2x

  function wrap(ctx, str, width) {
    const out = []; let line = '';
    for (const word of String(str).split(/\s+/)) {
      for (const ch of (line ? ' ' : '') + word) {
        if (ctx.measureText(line + ch).width > width && line) { out.push(line.trim()); line = ch; }
        else line += ch;
      }
    }
    if (line.trim()) out.push(line.trim());
    return out;
  }

  function pages(bill) {
    const list = []; let ctx, y;
    const font = (size, bold) => { ctx.font = (bold ? '700 ' : '400 ') + size + 'px system-ui, "Noto Sans Devanagari", sans-serif'; };
    function newPage() {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      ctx = c.getContext('2d'); list.push(c);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
      ctx.textBaseline = 'alphabetic'; y = M + 40;
    }
    const put = (str, x, align, color) => { ctx.textAlign = align || 'left'; ctx.fillStyle = color || '#10231a'; ctx.fillText(str, x, y); };
    const rule = () => { ctx.fillStyle = '#0b7a3b'; ctx.fillRect(M, y, W - 2 * M, 3); };
    const room = h => { if (y + h > H - M) newPage(); };

    newPage();
    font(52, true);
    wrap(ctx, bill.shop || 'Bill', W - 2 * M).forEach(l => { put(l, M, 'left', '#0b7a3b'); y += 62; });
    font(28);
    if (bill.customer) wrap(ctx, 'Customer: ' + bill.customer, W - 2 * M).forEach(l => { put(l, M); y += 40; });
    put('Date: ' + when(bill), M); y += 30; rule(); y += 50;
    font(28, true); put('Item', M); put('Amount', W - M, 'right'); y += 52;
    bill.items.forEach((i, n) => {
      font(32);
      const lines = wrap(ctx, (n + 1) + '. ' + label(i), W - 2 * M - 260);
      room(lines.length * 46 + 8);
      font(32);
      put(money(i.price), W - M, 'right');
      lines.forEach(l => { put(l, M); y += 46; });
      y += 8;
    });
    room(330);
    rule(); y += 56;
    summary(bill).forEach(([k, v]) => {
      const big = k === 'TOTAL';
      if (big) y += 24; font(big ? 46 : 30, big); put(k, M); put(v, W - M, 'right'); y += big ? 80 : 46;
    });
    font(30); put('Thank you! Please visit again.', W / 2, 'center', '#0b7a3b');
    return list;
  }

  /* Minimal PDF writer: one JPEG per A4 page. */
  function pdfFromJpegs(jpegs, w, h) {
    const enc = new TextEncoder(), chunks = [], offsets = []; let size = 0;
    const push = d => { const b = typeof d === 'string' ? enc.encode(d) : d; chunks.push(b); size += b.length; };
    const obj = (n, body, stream) => {
      offsets[n] = size; push(n + ' 0 obj\n' + body + '\n');
      if (stream) { push('stream\n'); push(stream); push('\nendstream\n'); }
      push('endobj\n');
    };
    push('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + jpegs.map((_, i) => (3 + i * 3) + ' 0 R').join(' ') + '] /Count ' + jpegs.length + ' >>');
    jpegs.forEach((jpg, i) => {
      const p = 3 + i * 3, content = 'q 595 0 0 842 0 0 cm /Im0 Do Q';
      obj(p, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ' + (p + 2) + ' 0 R >> >> /Contents ' + (p + 1) + ' 0 R >>');
      obj(p + 1, '<< /Length ' + content.length + ' >>', content);
      obj(p + 2, '<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>', jpg);
    });
    const count = 3 + jpegs.length * 3, xref = size;
    push('xref\n0 ' + count + '\n0000000000 65535 f \n');
    for (let n = 1; n < count; n++) push(String(offsets[n]).padStart(10, '0') + ' 00000 n \n');
    push('trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
    return new Blob(chunks, { type: 'application/pdf' });
  }

  /* Synchronous on purpose: iPhone only allows sharing straight from a tap. */
  function pdf(bill) {
    const jpegs = pages(bill).map(c => Uint8Array.from(atob(c.toDataURL('image/jpeg', .92).split(',')[1]), ch => ch.charCodeAt(0)));
    return pdfFromJpegs(jpegs, W, H);
  }

  root.KhataBill = { money, totals, text, pdf };
})(self);
