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

test("sahte okey gösterge taşının değerini alır", () => {
  assert.equal(valueOf(fake, okey), 4);
});

test("sahte okey gösterge taşı gibi aynı renk serisine katılabilir", () => {
  assert.equal(canGroup([tile("Kırmızı", 2), fake, tile("Kırmızı", 5)], okey), true);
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
