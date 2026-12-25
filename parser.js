/* Voice Khata parser: Hindi / Hinglish / English speech text -> bill lines.
   Rule: the spoken price IS the line amount. Nothing is ever multiplied. */
(function (root) {
  'use strict';

  const NUM = {};
  const add = (value, words) => words.split(' ').forEach(w => { NUM[w] = value; });
  // English
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'
    .split(' ').forEach((w, i) => { NUM[w] = i; });
  'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').forEach((w, i) => { NUM[w] = (i + 2) * 10; });
  // Hinglish (roman Hindi)
  [[1,'ek'],[2,'do'],[3,'teen tin'],[4,'char chaar'],[5,'paanch panch'],[6,'chhe chhah chah che'],[7,'saat'],[8,'aath'],[9,'nau'],[10,'das dus'],
   [11,'gyarah gyara'],[12,'barah baarah'],[13,'terah'],[14,'chaudah'],[15,'pandrah pandra'],[16,'solah'],[17,'satrah'],[18,'atharah athara'],[19,'unnis'],
   [20,'bees'],[21,'ikkis'],[22,'bais baees'],[23,'teis'],[24,'chaubis'],[25,'pachis pachees pacchis'],[26,'chabbis'],[27,'sattais'],[28,'atthais'],[29,'untis'],
   [30,'tees'],[31,'ikattis'],[32,'battis'],[35,'paintis'],[36,'chattis'],[40,'chalis chaalis'],[45,'paintalis'],[48,'adtalis'],[50,'pachas pachaas'],
   [55,'pachpan'],[60,'saath'],[65,'painsath'],[70,'sattar'],[75,'pachhattar pachattar'],[80,'assi'],[85,'pachasi'],[90,'nabbe'],[95,'pachanve'],[99,'ninyanve']
  ].forEach(([v, w]) => add(v, w));
  // Devanagari 0-99
  ('शून्य एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस ' +
   'बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस ' +
   'चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ ' +
   'साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी ' +
   'अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे')
    .split(' ').forEach((w, i) => { NUM[w] = i; });
  add(5, 'पाँच'); add(6, 'छः छे');

  const SCALE = { hundred: 100, sau: 100, 'सौ': 100, thousand: 1000, hazar: 1000, hazaar: 1000, 'हज़ार': 1000, 'हजार': 1000 };
  const FRACTION = { aadha: .5, adha: .5, aadhaa: .5, aadhi: .5, adhaa: .5, half: .5, 'आधा': .5, 'आधी': .5,
    paav: .25, pav: .25, pao: .25, quarter: .25, 'पाव': .25, pauna: .75, 'पौना': .75,
    dedh: 1.5, derh: 1.5, 'डेढ़': 1.5, dhai: 2.5, dhaai: 2.5, 'ढाई': 2.5 };
  const MODIFIER = { sawa: .25, sava: .25, 'सवा': .25, sadhe: .5, saadhe: .5, 'साढ़े': .5, paune: -.25, 'पौने': -.25 };

  const UNIT = {};
  const unit = (name, words) => words.split(' ').forEach(w => { UNIT[w] = name; });
  unit('kg', 'kg kgs kilo kilos kilogram kilograms kilogramme किलो किलोग्राम केजी');
  unit('g', 'g gm gms gram grams gramme grm ग्राम');
  unit('L', 'l ltr ltrs litre litres liter liters लीटर');
  unit('ml', 'ml millilitre milliliter एमएल मिलीलीटर');
  unit('pc', 'pc pcs piece pieces nag पीस नग');
  unit('packet', 'packet packets pkt pkts pack packs pouch पैकेट');
  unit('dozen', 'dozen darjan dargen दर्जन');
  unit('bottle', 'bottle bottles botal बोतल');
  unit('box', 'box boxes dabba dibba डिब्बा डब्बा बॉक्स');
  unit('plate', 'plate plates प्लेट');
  unit('cup', 'cup cups glass कप गिलास');
  unit('meter', 'meter meters metre mtr मीटर');

  const CURRENCY = new Set('₹ rs inr rupee rupees rupay rupaye rupaiye rupaiya rupiya rupya rupiye रुपये रुपए रुपया रूपये रूपए रुपय rupaya rupaiyaa'.split(' '));
  const SEPARATOR = new Set('aur and phir fir then next plus also और फिर तथा |'.split(' '));
  const FILLER = new Set(('ka ke ki wala wali vala vali ko for of at is price amount dam daam bhav mein me ' +
    'add karo kardo kar likho likhna dalo daalo please bhai ji hai hain total bill item ' +
    'का के की वाला वाली को है हैं में लिखो जोड़ो करो कर ऐड भाई जी दाम').split(' '));
  const RATE = new Set('per prati rate bhav प्रति रेट भाव'.split(' '));

  function tokenize(text) {
    let s = ' ' + String(text || '').normalize('NFC').toLowerCase() + ' ';
    s = s.replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d));
    s = s.replace(/(\d),(?=\d{3}(?!\d)(?!\s*(?:g|gm|gram|ml|ग्राम)))/g, '$1'); // 1,000 -> 1000
    s = s.replace(/\/-/g, ' rupees ');
    s = s.replace(/\brs\.?(?=\s|\d)/g, ' ₹ ').replace(/₹/g, ' ₹ ');
    s = s.replace(/\b(?:kar|de) (?:do|dijiye|dena)\b/g, ' ').replace(/(कर|दे) (दो|दीजिए|देना)/g, ' ');
    s = s.replace(/\band a half\b/g, ' andahalf ');
    s = s.replace(/(\d)\s*\.\s*(?=\d)/g, '$1§');            // keep decimals
    s = s.replace(/(\d)\s*(?:\/)\s*(?=\d)/g, '$1⁄');
    s = s.replace(/\b1⁄2\b/g, '0§5').replace(/\b1⁄4\b/g, '0§25').replace(/\b3⁄4\b/g, '0§75');
    s = s.replace(/[,;।.!?\n+]+/g, ' | ').replace(/§/g, '.').replace(/[-–:=()"]/g, ' ');
    s = s.replace(/(\d)(?=[^\d\s.⁄])/g, '$1 ');              // 1kg -> 1 kg
    return s.split(/\s+/).filter(Boolean);
  }

  /* Merge spoken numbers ("ek sau bees", "dhai sau", "one hundred and fifty") into single tokens. */
  function numberize(tokens) {
    const out = [];
    const isNumWord = w => w !== undefined && (w in NUM || w in SCALE || w in FRACTION || w in MODIFIER);
    for (let i = 0; i < tokens.length; i++) {
      const w = tokens[i];
      if (/^\d+(\.\d+)?$/.test(w)) {
        let v = parseFloat(w);
        if (tokens[i + 1] in SCALE) v *= SCALE[tokens[++i]];
        out.push({ n: v, raw: w });
        continue;
      }
      // "pav" alone is bread; it is a quarter only before a unit
      if ((w === 'pav' || w === 'pao' || w === 'पाव') && !(tokens[i + 1] in UNIT)) { out.push({ w }); continue; }
      if (w === 'andahalf' && out.length && 'n' in out[out.length - 1]) { out[out.length - 1].n += .5; continue; }
      if (w in FRACTION && !(tokens[i + 1] in SCALE)) {
        if (w === 'half' && tokens[i + 1] === 'a') i++;
        out.push({ n: FRACTION[w], raw: w, frac: true });
        continue;
      }
      if (!isNumWord(w)) { out.push({ w }); continue; }

      let total = 0, current = null, mod = 0, start = i, last = null;
      for (; i < tokens.length; i++) {
        const t = tokens[i];
        if (t in MODIFIER) { if (current !== null || total) break; mod = MODIFIER[t]; }
        else if (t in FRACTION && tokens[i + 1] in SCALE && current === null) { current = FRACTION[t]; last = 'unit'; }
        else if (t in NUM) {
          const v = NUM[t];
          // only "twenty five" or "<hundred> twenty" combine; "chai bees tees" stays separate
          if (current === null) current = v;
          else if (last === 'tens' && v < 10) current += v;
          else if (last === 'scale') current += v;
          else break;
          last = v >= 20 && v % 10 === 0 ? 'tens' : 'unit';
        } else if (t in SCALE) {
          const base = current === null ? 1 : current;
          if (SCALE[t] === 100) current = (base + mod) * 100;
          else { total += (base + mod) * 1000; current = null; }
          mod = 0; last = 'scale';
        } else if (t === 'and' && last === 'scale' && tokens[i + 1] in NUM) continue;
        else break;
      }
      i--;
      if (current === null && !total) {
        if (mod) out.push({ n: 1 + mod, raw: tokens[start], frac: true });
        else out.push({ w: tokens[start] });
        continue;
      }
      out.push({ n: total + (current || 0) + mod, raw: tokens.slice(start, i + 1).join(' ') });
    }
    return out;
  }

  function parse(text) {
    const t = numberize(tokenize(text));
    const items = [];
    const leftovers = [];
    let cur = fresh();

    function fresh() { return { words: [], qty: null, unit: '', price: null, issues: [] }; }
    const hasName = () => cur.words.length > 0;
    const flag = m => { if (!cur.issues.includes(m)) cur.issues.push(m); };

    function close() {
      let empty = !hasName() && cur.qty === null && cur.price === null;
      const prev = items[items.length - 1];
      // "chawal 47 rupees ka 1 kg": a trailing quantity belongs to the item just priced
      if (!empty && !hasName() && cur.price === null && prev && prev.qty === null) {
        prev.qty = cur.qty; prev.unit = cur.unit; empty = true;
      }
      if (!empty) {
        if (!hasName()) flag('Item name not heard');
        if (cur.price === null) flag('Price not heard');
        else if (!(cur.price > 0)) flag('Check the price');
        const name = cur.words.join(' ');
        items.push({
          name: name.replace(/(^|\s)[a-z]/g, c => c.toUpperCase()),
          qty: cur.qty, unit: cur.unit, price: cur.conflict ? null : cur.price,   // never guess between two
          uncertain: cur.issues.length > 0, issues: cur.issues
        });
      }
      cur = fresh();
    }

    function setQty(q, u) {
      if (cur.qty !== null) {
        // "1 kg 500 gram" is one quantity
        if (cur.unit === 'kg' && u === 'g') { cur.qty = +(cur.qty + q / 1000).toFixed(3); return; }
        if (cur.unit === 'L' && u === 'ml') { cur.qty = +(cur.qty + q / 1000).toFixed(3); return; }
        if (cur.price === null) flag('Two quantities heard');
        close();
      }
      cur.qty = q; cur.unit = u;
    }

    function setPrice(p) {
      if (cur.price !== null) {
        if (hasName()) { close(); }
        else { flag('Two prices heard: ' + cur.price + ' and ' + p); cur.conflict = true; return; }
      }
      cur.price = p;
    }

    for (let i = 0; i < t.length; i++) {
      const tok = t[i], next = t[i + 1];
      if ('n' in tok) {
        const nw = next && next.w;
        if (nw in UNIT) {
          if (cur.price !== null) close();
          setQty(tok.n, UNIT[nw]); i++;
        } else if (CURRENCY.has(nw)) {
          setPrice(tok.n); i++;
        } else if (i > 0 && t[i - 1].w === '₹') {
          setPrice(tok.n);
        } else if (tok.frac) {
          cur.qty = tok.n;
        } else if (!hasName() && next && next.w && !SEPARATOR.has(nw) && !FILLER.has(nw) && cur.qty === null) {
          if (cur.price !== null) close();
          cur.qty = tok.n;                       // "2 samosa 30"
        } else if (cur.price !== null && !hasName()) {
          setPrice(tok.n);
        } else {
          if (hasName() && cur.price !== null) { close(); flag('Number without item name'); }
          setPrice(tok.n);
        }
        continue;
      }
      const w = tok.w;
      if (w === '₹') continue;
      if (SEPARATOR.has(w)) {
        // a pause right after the name or quantity does not end the item
        if (cur.price !== null && hasName()) close();
        else if (cur.price !== null && !hasName()) close();
        continue;
      }
      if (CURRENCY.has(w)) continue;
      if (RATE.has(w)) { flag('Sounds like a rate. Enter the line amount'); continue; }
      if (w in UNIT && w.length > 1) {
        // "kilo chawal" without a number, or a unit after the name
        if (cur.price !== null && hasName()) close();
        if (cur.qty === null) { cur.qty = 1; cur.unit = UNIT[w]; } else if (!cur.unit) cur.unit = UNIT[w];
        continue;
      }
      if (FILLER.has(w)) continue;
      if (cur.price !== null && hasName()) close();
      cur.words.push(w);
    }
    close();
    return { items, total: sum(items), leftovers };
  }

  /* money is added in paise to avoid floating point errors */
  const sum = items => items.reduce((a, i) => a + Math.round((Number(i.price) || 0) * 100), 0) / 100;

  const api = { parse, sum, tokenize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KhataParser = api;
})(typeof self !== 'undefined' ? self : globalThis);
