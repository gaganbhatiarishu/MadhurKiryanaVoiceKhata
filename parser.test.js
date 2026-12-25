const test = require('node:test');
const assert = require('node:assert');
const { parse } = require('../public/parser.js');

const rows = s => parse(s).items.map(i => [i.name.toLowerCase(), i.qty, i.unit, i.price]);
function check(input, expected, total) {
  const r = parse(input);
  assert.deepStrictEqual(rows(input), expected);
  if (total !== undefined) assert.strictEqual(r.total, total);
  assert.ok(r.items.every(i => !i.uncertain), JSON.stringify(r.items));
}

test('Test 1: total 270', () => check('1 kg chawal 47 rupees, 300 gram oil 59 rupees, 650 gram coconut 74 rupees, 3 kg sugar 90 rupees.',
  [['chawal',1,'kg',47],['oil',300,'g',59],['coconut',650,'g',74],['sugar',3,'kg',90]], 270));
test('Test 2: total 145', () => check('700 gram rice 76, 600 gram dal 69.', [['rice',700,'g',76],['dal',600,'g',69]], 145));
test('Test 3: total 90', () => check('Chai 20, samosa 30, biscuit 40.', [['chai',null,'',20],['samosa',null,'',30],['biscuit',null,'',40]], 90));
test('Test 4: total 70', () => check('Ek kilo aata 45 rupaye, aadha kilo chini 25 rupaye.', [['aata',1,'kg',45],['chini',.5,'kg',25]], 70));
test('Test 5: total 180', () => check('2 kg rice 100 rupees, 500 gram oil 80 rupees.', [['rice',2,'kg',100],['oil',500,'g',80]], 180));

test('no commas at all (common in speech output)', () => {
  check('1 kg chawal 47 rupees 300 gram oil 59 rupees 650 gram coconut 74 rupees 3 kg sugar 90 rupees',
    [['chawal',1,'kg',47],['oil',300,'g',59],['coconut',650,'g',74],['sugar',3,'kg',90]], 270);
  check('chai 20 samosa 30 biscuit 40', [['chai',null,'',20],['samosa',null,'',30],['biscuit',null,'',40]], 90);
  check('700 gram rice 76 600 gram dal 69', [['rice',700,'g',76],['dal',600,'g',69]], 145);
});
test('spoken variations', () => {
  check('1 kilo chawal 47', [['chawal',1,'kg',47]]);
  check('Ek kilo chawal 47 rupaye', [['chawal',1,'kg',47]]);
  check('500 gram tel 60 rupaye', [['tel',500,'g',60]]);
  check('Aadhaa kilo chini 25', [['chini',.5,'kg',25]]);
  check('2 kg sugar 90 rupees', [['sugar',2,'kg',90]]);
  check('Nariyal 74 rupaye', [['nariyal',null,'',74]]);
});
test('Hindi and English number words', () => {
  check('dhai sau gram jeera ek sau bees rupaye', [['jeera',250,'g',120]]);
  check('one kg rice forty seven rupees and two packet biscuit twenty five rupees', [['rice',1,'kg',47],['biscuit',2,'packet',25]], 72);
  check('ghee one hundred and fifty rupees', [['ghee',null,'',150]]);
  check('dedh kilo aloo sadhe teen sau', [['aloo',1.5,'kg',350]]);
});
test('Devanagari', () => check('एक किलो आटा पैंतालीस रुपये और आधा किलो चीनी पच्चीस रुपये', [['आटा',1,'kg',45],['चीनी',.5,'kg',25]], 70));
test('price shapes', () => {
  check('rice ₹47, oil Rs. 59, dal 69/-', [['rice',null,'',47],['oil',null,'',59],['dal',null,'',69]], 175);
  check('tv stand 1,500 rupees', [['tv stand',null,'',1500]]);
  check('doodh 27.50', [['doodh',null,'',27.5]]);
  check('2 samosa 30', [['samosa',2,'',30]]);
  check('chawal 1kg 47', [['chawal',1,'kg',47]]);
  check('1 kg 500 gram sugar 80', [['sugar',1.5,'kg',80]]);
  check('pav 20', [['pav',null,'',20]]);
  check('50 rupaye ka doodh', [['doodh',null,'',50]]);
});
test('unclear input is flagged, never guessed', () => {
  for (const s of ['1 kg chawal', '47 rupees', 'chawal 50 rupaye per kilo']) {
    assert.ok(parse(s).items.some(i => i.uncertain), s);
  }
  assert.strictEqual(parse('1 kg chawal').items[0].price, null);
  assert.strictEqual(parse('').items.length, 0);
});
test('trailing quantity and conflicting prices', () => {
  check('Chawal 47 rupees ka 1 kg', [['chawal',1,'kg',47]]);
  const [item] = parse('one fifty rupees ghee').items;
  assert.ok(item.uncertain && item.price === null);
});
