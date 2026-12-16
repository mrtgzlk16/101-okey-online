const test = require("node:test");
const assert = require("node:assert/strict");
const {
  makeDeck, isOkey, isIndicator, valueOf, canGroup,
  canExtendSeries, isPair, partitionMelds
} = require("../server");

const okey = { color: "Mavi", n: 8, indicatorColor: "Mavi", indicatorN: 7 };
const room = {
  okey,
  indicator: { color: "Mavi", n: 7 }
};
const tile = (color, n, extra = {}) => ({
  id: `${color}-${n}-${Math.random()}`, color, n,
  falseJoker: false, ...extra
});

test("deste 106 taş üretir ve taş kimlikleri benzersizdir", () => {
  const deck = makeDeck();
  assert.equal(deck.length, 106);
  assert.equal(new Set(deck.map(t => t.id)).size, 106);
  assert.equal(deck.filter(t => t.falseJoker).length, 2);
});

test("okey, gösterge ve sahte okey değerleri doğru ayrılır", () => {
  assert.equal(isOkey(tile("Mavi", 8), okey), true);
  assert.equal(isIndicator(tile("Mavi", 7), room), true);
  assert.equal(valueOf({ falseJoker: true }, okey), 8);
});

test("geçerli seri ve aynı sayı grupları kabul edilir", () => {
  assert.equal(canGroup([tile("Kırmızı", 3), tile("Kırmızı", 4), tile("Kırmızı", 5)], okey), true);
  assert.equal(canGroup([tile("Kırmızı", 9), tile("Sarı", 9), tile("Siyah", 9)], okey), true);
});

test("geçersiz tekrar renkli grup reddedilir", () => {
  assert.equal(canGroup([tile("Kırmızı", 9), tile("Kırmızı", 9), tile("Sarı", 9)], okey), false);
});

test("çift yalnızca aynı renk ve sayıdaki iki normal taştır", () => {
  assert.equal(isPair(tile("Sarı", 11), tile("Sarı", 11)), true);
  assert.equal(isPair(tile("Sarı", 11), tile("Mavi", 11)), false);
  assert.equal(isPair(tile("Sarı", 11), { ...tile("Sarı", 11), falseJoker: true }), false);
  assert.equal(isPair(tile("Sarı", 11), tile("Mavi", 8), okey), true);
});

test("seri başına ve sonuna taş işlenebilir; araya taş sokulamaz", () => {
  const meld = { kind: "series", tiles: [tile("Kırmızı", 5), tile("Kırmızı", 6), tile("Kırmızı", 7)] };
  assert.equal(canExtendSeries(meld, [tile("Kırmızı", 4)], room), true);
  assert.equal(canExtendSeries(meld, [tile("Kırmızı", 8)], room), true);
  assert.equal(canExtendSeries(meld, [tile("Kırmızı", 9)], room), false);
});

test("seçilen taşlar geçerli perlere tam bölünebilir", () => {
  const chosen = [
    tile("Kırmızı", 3), tile("Kırmızı", 4), tile("Kırmızı", 5),
    tile("Sarı", 10), tile("Mavi", 10), tile("Siyah", 10)
  ];
  const groups = partitionMelds(chosen, okey);
  assert.ok(groups);
  assert.equal(groups.flat().length, chosen.length);
});
