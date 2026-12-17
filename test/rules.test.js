const test = require("node:test");
const assert = require("node:assert/strict");
const { makeDeck, valueOf, canGroup, isPair, finishHand, scoreRows } = require("../server");

const indicator = { color: "Kırmızı", n: 4, falseJoker: false };
const okey = { color: "Kırmızı", n: 5, indicatorColor: "Kırmızı", indicatorN: 4 };
const tile = (color, n) => ({ id: color + n, color, n, falseJoker: false });
const fake = { id: "fake", color: "Sahte", n: 0, falseJoker: true };

test("deste 106 taş içerir", () => {
  assert.equal(makeDeck().length, 106);
});

test("sahte okey, okey taşının değerini alır", () => {
  assert.equal(valueOf(fake, okey), 5);
});

test("sahte okey, okey taşının yerinde seriye katılır", () => {
  assert.equal(canGroup([fake, tile("Kırmızı", 6), tile("Kırmızı", 7)], okey), true);
});

test("sahte okey çift açılışında gerçek çift taşı sayılmaz", () => {
  assert.equal(isPair(fake, tile("Kırmızı", 4)), false);
});

test("solo normal bitişte açmamış oyuncunun cezası 202 kabul edilir", () => {
  const room = {
    settings: { gameMode: "solo" },
    players: [
      { id: "winner", name: "Kazanan", opened: true, hand: [], points: 0 },
      { id: "closed", name: "Açmamış", opened: false, hand: [tile("Mavi", 3)], points: 0 },
      { id: "open", name: "Açmış", opened: true, hand: [tile("Sarı", 8)], points: 0 },
      { id: "open2", name: "Açmış 2", opened: true, hand: [tile("Siyah", 9)], points: 0 }
    ],
    teamPoints: [0, 0], handNumber: 1, status: "playing", okey,
    notice: "", tableMelds: []
  };
  finishHand(room, room.players[0], "normal", tile("Sarı", 1));
  assert.deepEqual(room.players.map(p => p.points), [-101, 202, 8, 9]);
  assert.equal(room.status, "between");
});

test("hiç kimse açmamışken normal bitiş rakipleri iki kat cezalandırır", () => {
  const room = {
    settings: { gameMode: "solo" },
    players: [
      { id: "winner", name: "Kazanan", opened: false, hand: [], points: 0 },
      { id: "p1", name: "Bir", opened: false, hand: [], points: 0 },
      { id: "p2", name: "İki", opened: false, hand: [], points: 0 },
      { id: "p3", name: "Üç", opened: false, hand: [], points: 0 }
    ],
    teamPoints: [0, 0], handNumber: 1, status: "playing", okey,
    notice: "", tableMelds: []
  };
  finishHand(room, room.players[0], "normal", tile("Sarı", 1));
  assert.deepEqual(room.players.map(p => p.points), [-101, 404, 404, 404]);
});

test("eşli oyunda kazananın takım arkadaşı rakip cezası almaz", () => {
  const room = {
    settings: { gameMode: "teams" },
    players: [
      { id: "winner", name: "Bir", opened: true, hand: [], points: 0 },
      { id: "enemy", name: "İki", opened: true, hand: [tile("Mavi", 7)], points: 0 },
      { id: "partner", name: "Üç", opened: true, hand: [tile("Sarı", 9)], points: 0 },
      { id: "enemy2", name: "Dört", opened: true, hand: [tile("Siyah", 8)], points: 0 }
    ],
    teamPoints: [0, 0], handNumber: 1, status: "playing", okey,
    notice: "", tableMelds: []
  };
  finishHand(room, room.players[0], "normal", tile("Sarı", 1));
  assert.deepEqual(scoreRows(room).map(x => x.points), [-101, 15]);
});

const { arrangeMeld, canExtendSeries, startHand } = require("../server");

test("perdeki okey, yerine geçtiği taşın puanını alır", () => {
  assert.equal(arrangeMeld([tile("Sarı", 8), tile("Sarı", 9), tile("Kırmızı", 5)], okey).points, 27);
  assert.equal(arrangeMeld([tile("Sarı", 9), tile("Mavi", 9), tile("Kırmızı", 5)], okey).points, 27);
});

test("üçlü aynı sayı grubuna dördüncü renk işlenir, aynı renk işlenmez", () => {
  const room = { okey, indicator };
  const meld = { kind: "series", tiles: [tile("Kırmızı", 9), tile("Sarı", 9), tile("Mavi", 9)] };
  assert.equal(canExtendSeries(meld, [tile("Siyah", 9)], room), true);
  assert.equal(canExtendSeries(meld, [tile("Sarı", 9)], room), false);
});

test("gösterge taşı destenin son taşıdır", () => {
  const room = { players: [{}, {}, {}, {}] };
  startHand(room);
  assert.equal(room.deck[0].id, room.indicator.id);
});

test("yalnızca bitiren açmışsa okeyle bitişte rakiplere 4 kat yazılır", () => {
  const p = id => ({ id, name: id, opened: false, hand: [], points: 0 });
  const room = { settings: { gameMode: "solo" }, players: ["a","b","c","d"].map(p), handNumber: 1, okey };
  room.players[0].opened = true;
  finishHand(room, room.players[0], "normal", tile("Kırmızı", 5));
  assert.deepEqual(room.players.map(x => x.points), [-202, 808, 808, 808]);
});

const OkeyCore = require("../public/okey.js");

test("eldeki en yüksek perler bulunur ve okey en değerli yerde kullanılır", () => {
  const hand = [10,11,12,13].flatMap(n => ["Sarı","Mavi","Siyah"].map(c => tile(c, n)));
  assert.equal(OkeyCore.solve(hand, okey, false).points, 138);
  assert.equal(OkeyCore.solve([tile("Sarı",11), tile("Sarı",12), tile("Kırmızı",5)], okey, true).points, 36);
});

test("perlere girmeyen taş varsa tam bölme reddedilir", () => {
  assert.equal(OkeyCore.solve([tile("Sarı",1), tile("Sarı",2), tile("Sarı",3), tile("Mavi",9)], okey, true), null);
});

test("otomatik açılış atmak için elde bir taş bırakır", () => {
  const hand = [3,4,5,6].map(n => tile("Sarı", n));
  assert.ok(OkeyCore.bestOpening(hand, okey).groups.flat().length < hand.length);
});

test("seri diz: hiçbir taş kaybolmaz veya iki kez dizilmez, yarım seriler yan yana durur", () => {
  for (const cols of [11, 22]) for (let r = 0; r < 500; r++) {
    const hand = makeDeck().slice(0, 22);
    const ids = OkeyCore.seriesRack(hand, okey, cols).filter(Boolean);
    assert.deepEqual(ids.sort(), hand.map(t => t.id).sort());
  }
  const hand = [tile("Sarı", 2), tile("Mavi", 9), tile("Sarı", 3), tile("Siyah", 6)];
  const rack = OkeyCore.seriesRack(hand, okey, 22);
  assert.equal(rack.indexOf("Sarı3"), rack.indexOf("Sarı2") + 1);
});

const { planLayoffs } = require("../server");

test("işle: zincirleme işlek taşları bulur, işlemeyeni ve okeyi elde bırakır", () => {
  const room = { okey, indicator, tableMelds: [{ kind: "series", tiles: [tile("Sarı", 9), tile("Sarı", 10), tile("Sarı", 11)] }] };
  const p = { opened: true, hand: [tile("Sarı", 7), tile("Sarı", 8), tile("Sarı", 12), tile("Mavi", 2), tile("Kırmızı", 5)] };
  assert.deepEqual(planLayoffs(p, room).flatMap(x => x.tileIds).sort(), ["Sarı12", "Sarı7", "Sarı8"]);
  assert.deepEqual(planLayoffs({ ...p, opened: false }, room), []);
});

test("işle: okey seçilirse işlenir, dolu gruba işlenmez", () => {
  const room = { okey, indicator };
  assert.equal(canExtendSeries({ kind: "series", tiles: [tile("Sarı", 9), tile("Sarı", 10), tile("Sarı", 11)] }, [tile("Kırmızı", 5)], room), true);
  assert.equal(canExtendSeries({ kind: "series", tiles: ["Kırmızı","Sarı","Mavi","Siyah"].map(c => tile(c, 9)) }, [tile("Kırmızı", 5)], room), false);
});

const { findSideUse } = require("../server");

test("açmış oyuncu yandaki taşı yalnızca per ya da çift oluyorsa alabilir", () => {
  const room = { okey, indicator, tableMelds: [] };
  const p = { opened: true, openType: "series", hand: [tile("Sarı", 6), tile("Sarı", 7), tile("Mavi", 2), tile("Siyah", 11)] };
  assert.equal(findSideUse(p, tile("Sarı", 8), room).kind, "series");
  assert.equal(findSideUse(p, tile("Mavi", 10), room), null);
  assert.equal(findSideUse(p, { ...tile("Siyah", 11), id: "x" }, room), null);
  room.tableMelds.push({ kind: "pair", tiles: [] });
  assert.equal(findSideUse(p, { ...tile("Siyah", 11), id: "x" }, room).kind, "pair");
});
