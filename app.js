(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const { parse } = KhataParser;
  const { money, totals, text, pdf } = KhataBill;
  const KEY = 'voiceKhata.bill', PREFS = 'voiceKhata.prefs';
  const UNITS = ['', 'kg', 'g', 'L', 'ml', 'pc', 'packet', 'dozen', 'bottle', 'box', 'plate', 'cup', 'meter'];
  const load = (k, d) => { try { return Object.assign(d, JSON.parse(localStorage.getItem(k))); } catch { return d; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast('Could not save on this phone'); } };
  const blank = () => ({ shop: '', customer: '', phone: '', discount: '', extra: '', date: null, items: [] });
  let bill = load(KEY, blank());
  const prefs = load(PREFS, { shop: '', lang: '', reviewAll: false, pin: '' });
  if (!bill.shop) bill.shop = prefs.shop;
  const save = () => store(KEY, bill);

  /* ---------- messages ---------- */
  let toastTimer;
  function toast(message, action, fn) {
    const t = $('toast'); t.textContent = '';
    t.append(Object.assign(document.createElement('span'), { textContent: message }));
    if (action) t.append(Object.assign(document.createElement('button'), { textContent: action, onclick: () => { t.hidden = true; fn(); } }));
    t.hidden = false; clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, action ? 7000 : 4000);
  }
  const status = s => { $('status').textContent = s; };

  /* ---------- rows ---------- */
  function rowEl(item, onChange, onDelete) {
    const row = document.createElement('div'); row.className = 'row';
    const input = (cls, type, value, placeholder, aria) => {
      const e = document.createElement('input');
      Object.assign(e, { className: cls, type, value: value ?? '', placeholder });
      e.setAttribute('aria-label', aria);
      if (type === 'number') { e.inputMode = 'decimal'; e.min = '0'; e.step = 'any'; }
      row.append(e); return e;
    };
    const name = input('name', 'text', item.name, 'Item name', 'Item name');
    const qty = input('qty', 'number', item.qty, 'Qty', 'Quantity');
    const unit = document.createElement('select'); unit.setAttribute('aria-label', 'Unit');
    UNITS.forEach(u => unit.add(new Option(u || 'Unit', u))); unit.value = item.unit || ''; row.append(unit);
    const price = input('price', 'number', item.price, '₹ Price', 'Price in rupees');
    const del = Object.assign(document.createElement('button'), { className: 'del', textContent: '✕', type: 'button' });
    del.setAttribute('aria-label', 'Delete item'); del.onclick = onDelete; row.append(del);
    const why = document.createElement('p'); why.className = 'why'; row.append(why);
    const mark = () => {
      const bad = !complete(item);
      row.classList.toggle('bad', bad || !!item.issues?.length);
      why.textContent = item.issues?.length ? item.issues.join('. ') : bad ? 'Enter item name and price' : '';
      why.hidden = !why.textContent;
    };
    row.oninput = () => {
      item.name = name.value;
      item.qty = qty.value === '' ? null : Number(qty.value);
      item.unit = unit.value;
      item.price = price.value === '' ? null : Number(price.value);
      item.issues = []; mark(); onChange();
    };
    mark(); return row;
  }
  const complete = i => String(i.name || '').trim() !== '' && Number(i.price) > 0;

  function updateTotal() { $('total').textContent = $('dockTotal').textContent = money(totals(bill).grand); $('empty').hidden = bill.items.length > 0; }
  function changed() { if (!bill.date && bill.items.length) bill.date = Date.now(); updateTotal(); save(); }
  function render() {
    $('rows').replaceChildren(...bill.items.map(item => rowEl(item, changed, () => {
      const at = bill.items.indexOf(item);
      bill.items.splice(at, 1); changed(); render();
      toast('Item deleted', 'Undo', () => { bill.items.splice(at, 0, item); changed(); render(); });
    })));
    updateTotal();
  }

  /* ---------- voice text -> items ---------- */
  function append(items) {
    const added = items.map(({ name, qty, unit, price }) => ({ name, qty, unit, price }));
    bill.items.push(...added); changed(); render();
    status(added.length + (added.length === 1 ? ' item added' : ' items added'));
    toast(added.length + ' added', 'Undo', () => { bill.items = bill.items.filter(i => !added.includes(i)); changed(); render(); });
  }

  let pending = [];
  function handleText(heard, lowConfidence) {
    $('heard').textContent = 'Heard: “' + heard + '”'; $('heard').hidden = !heard;
    const { items } = parse(heard);
    if (!items.length) { status('No item found. Say item name, then price.'); return false; }
    if (!prefs.reviewAll && !lowConfidence && items.every(i => !i.uncertain)) { append(items); return true; }
    if (lowConfidence) items.forEach(i => i.issues.push('Voice was not clear, please check'));
    pending = pending.concat(items);
    $('reviewHeard').textContent = 'Heard: “' + heard + '”';
    renderReview(); if (!$('review').open) $('review').showModal();
    status('Please check the entry');
    return true;
  }
  function renderReview() {
    $('reviewError').textContent = '';
    $('reviewRows').replaceChildren(...pending.map(item => rowEl(item, () => {}, () => {
      pending.splice(pending.indexOf(item), 1);
      if (pending.length) renderReview(); else $('review').close();
    })));
  }
  $('reviewOk').onclick = () => {
    if (!pending.every(complete)) { $('reviewError').textContent = 'Fill in item name and price for every row, or delete the row.'; return; }
    const items = pending; pending = []; $('review').close(); append(items);
  };
  $('reviewCancel').onclick = () => $('review').close();
  $('review').addEventListener('close', () => { if (pending.length) status('Entry discarded'); pending = []; });

  /* ---------- microphone ---------- */
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canRecord = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  let server = null, mode = 'idle', recorder, stream, timer, recognition;

  async function checkServer() {
    try {
      const r = await fetch('api/transcribe', { cache: 'no-store' });
      server = r.ok ? await r.json() : { configured: false };
    } catch { server = null; }
    $('pinRow').hidden = !server?.pinRequired;
    $('engine').textContent = server?.configured && canRecord ? 'Voice engine: cloud speech-to-text'
      : Recognition ? 'Voice engine: browser speech recognition (cloud speech-to-text is not set up or offline)'
      : 'Voice engine not available. Use the keyboard mic in the text box.';
  }

  function setMode(m) {
    mode = m;
    $('mic').classList.toggle('on', m === 'listening');
    $('mic').disabled = m === 'busy';
    $('mic').setAttribute('aria-label', m === 'listening' ? 'Stop and add items' : 'Start speaking');
    $('micLabel').textContent = m === 'listening' ? 'Tap to finish' : m === 'busy' ? 'Please wait…' : 'Tap to speak';
  }

  function micError(e) {
    setMode('idle');
    const name = e.name || e.error || '';
    status(/NotAllowed|Security|not-allowed|service-not-allowed/.test(name) ? 'Mic is blocked. Allow the microphone for this site in your browser settings, then try again.'
      : /NotFound|audio-capture/.test(name) ? 'No microphone found.'
      : /NotReadable/.test(name) ? 'Mic is being used by another app. Close it and try again.'
      : /network/.test(name) ? 'No internet. Type the items instead.'
      : /no-speech/.test(name) ? 'Nothing heard. Tap and speak again.'
      : 'Mic did not start. Type the items instead.');
  }

  async function startRecording() {
    setMode('busy');
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { return micError(e); }
    const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t));
    const chunks = [];
    try {
      recorder = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 48000 });
      recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        clearInterval(timer); stream.getTracks().forEach(t => t.stop());
        upload(new Blob(chunks, { type: recorder.mimeType || type }));
      };
      recorder.start(1000);
    } catch (e) { stream.getTracks().forEach(t => t.stop()); return micError(e); }
    let secs = 0; setMode('listening'); status('Listening… 0s');
    timer = setInterval(() => { status('Listening… ' + (++secs) + 's'); if (secs >= 60) stop(); }, 1000);
  }

  let lastAudio = null;
  async function upload(blob) {
    setMode('busy'); status('Understanding your voice…'); lastAudio = blob;
    try {
      const r = await fetch('api/transcribe', {
        method: 'POST', body: blob, signal: AbortSignal.timeout(60000),
        headers: { 'Content-Type': 'application/octet-stream', 'x-audio-type': blob.type, 'x-language': prefs.lang, 'x-app-pin': prefs.pin }
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'Speech service is not reachable.');
      lastAudio = null;
      if (!data.text) status('Nothing heard. Tap and speak again.'); else handleText(data.text, data.lowConfidence);
    } catch (e) {
      status(e instanceof TypeError || e.name === 'TimeoutError' ? 'No internet or server is slow.' : e.message);
      toast('Recording not converted', 'Try again', () => lastAudio && mode === 'idle' && upload(lastAudio));
    }
    setMode('idle');
  }

  function startBrowserRecognition() {
    let finals = [], interim = '', stopped = false, failed = null;
    const make = () => {
      const r = new Recognition();
      r.lang = prefs.lang === 'en' ? 'en-IN' : 'hi-IN';
      r.continuous = true; r.interimResults = true;
      let done = '';
      r.onresult = e => {
        done = ''; interim = '';
        for (const res of e.results) res.isFinal ? done += res[0].transcript + ', ' : interim += res[0].transcript;
        $('heard').hidden = false; $('heard').textContent = 'Heard: “' + finals.join('') + done + interim + '”';
      };
      r.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') failed = e; };
      r.onend = () => {
        finals.push(done || (interim ? interim + ', ' : '')); interim = '';
        // phones end recognition after a pause: keep listening until the user taps stop
        if (!stopped && !failed && Date.now() - started < 60000) { recognition = make(); try { recognition.start(); return; } catch {} }
        clearTimeout(timer); recognition = null;
        const heard = finals.join('').replace(/[,\s]+$/, '');
        if (heard) { handleText(heard, false); setMode('idle'); }
        else if (failed) micError(failed);
        else { setMode('idle'); status('Nothing heard. Tap and speak again.'); }
      };
      r.stopByUser = () => { stopped = true; r.stop(); };
      return r;
    };
    const started = Date.now();
    recognition = make();
    try { recognition.start(); } catch (e) { return micError(e); }
    setMode('listening'); status('Listening…');
    timer = setTimeout(stop, 60000);
  }

  function stop() {
    if (mode !== 'listening') return;
    setMode('busy');
    if (recognition) recognition.stopByUser();
    else if (recorder?.state === 'recording') recorder.stop();
  }

  $('mic').onclick = () => {
    if (mode === 'listening') return stop();
    if (mode === 'busy') return;
    if (!window.isSecureContext) return status('Mic needs a secure (https) address.');
    if (server?.configured && canRecord) return startRecording();
    if (Recognition) return startBrowserRecognition();
    status('Voice is not set up. Tap the text box and use your keyboard mic.'); $('typed').focus();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

  /* ---------- form controls ---------- */
  const submitTyped = () => { const v = $('typed').value.trim(); if (v && handleText(v, false)) $('typed').value = ''; };
  $('typedBtn').onclick = submitTyped;
  $('typed').onkeydown = e => { if (e.key === 'Enter') submitTyped(); };
  $('addBtn').onclick = () => {
    bill.items.push({ name: '', qty: null, unit: '', price: null }); changed(); render();
    $('rows').lastElementChild.querySelector('.name').focus();
  };

  const FIELDS = ['shop', 'customer', 'phone', 'discount', 'extra'];
  const fill = () => FIELDS.forEach(k => { $(k).value = bill[k]; });
  FIELDS.forEach(k => $(k).addEventListener('input', () => {
    bill[k] = $(k).value; if (k === 'shop') { prefs.shop = bill.shop; store(PREFS, prefs); }
    updateTotal(); save();
  }));
  $('lang').value = prefs.lang; $('reviewAll').checked = prefs.reviewAll; $('pin').value = prefs.pin;
  $('lang').onchange = () => { prefs.lang = $('lang').value; store(PREFS, prefs); };
  $('reviewAll').onchange = () => { prefs.reviewAll = $('reviewAll').checked; store(PREFS, prefs); };
  $('pin').oninput = () => { prefs.pin = $('pin').value; store(PREFS, prefs); };

  $('newBtn').onclick = () => {
    if (!bill.items.length && !bill.customer) return toast('Bill is already empty');
    const old = bill;
    bill = Object.assign(blank(), { shop: prefs.shop }); save(); fill(); render();
    $('heard').hidden = true; status('New bill started');
    toast('Old bill cleared', 'Undo', () => { bill = old; save(); fill(); render(); });
  };

  /* ---------- sharing ---------- */
  function ready() {
    if (!bill.items.length) { toast('Add at least one item first'); return false; }
    if (!bill.items.every(complete)) { toast('Some rows need a name or price'); return false; }
    if (totals(bill).grand < 0) { toast('Discount is more than the total'); return false; }
    return true;
  }
  const fileName = () => 'bill-' + new Date(bill.date || Date.now()).toISOString().slice(0, 10) + '.pdf';

  $('waBtn').onclick = () => {
    if (!ready()) return;
    let digits = String(bill.phone).replace(/\D/g, '').replace(/^0+/, '');
    if (digits.length === 10) digits = '91' + digits;
    if (digits && digits.length < 11) return toast('Check the WhatsApp number');
    const url = 'https://wa.me/' + digits + '?text=' + encodeURIComponent(text(bill, true));
    const a = Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener' });
    a.click();
  };
  function download(blob) {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: fileName() });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  $('pdfBtn').onclick = () => { if (ready()) { download(pdf(bill)); toast('PDF downloaded'); } };
  $('sharePdfBtn').onclick = async () => {
    if (!ready()) return;
    const blob = pdf(bill), file = new File([blob], fileName(), { type: 'application/pdf' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Bill' }); } catch (e) { if (e.name !== 'AbortError') download(blob); }
    } else { download(blob); toast('Sharing not supported here, so the PDF was downloaded'); }
  };
  $('printBtn').onclick = () => { if (ready()) { $('printArea').textContent = text(bill, false); window.print(); } };
  $('copyBtn').onclick = async () => {
    if (!ready()) return;
    try { await navigator.clipboard.writeText(text(bill, false)); }
    catch {
      const a = Object.assign(document.createElement('textarea'), { value: text(bill, false) });
      document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove();
      if (!ok) return toast('Could not copy');
    }
    toast('Bill copied');
  };

  /* ---------- PWA ---------- */
  let installEvent;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; $('installBtn').hidden = false; });
  if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone) $('installBtn').hidden = false;
  $('installBtn').onclick = async () => {
    if (!installEvent) return toast('In Safari: tap Share, then “Add to Home Screen”');
    await installEvent.prompt(); installEvent = null; $('installBtn').hidden = true;
  };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  window.addEventListener('online', checkServer);

  fill(); render(); checkServer();
})();
