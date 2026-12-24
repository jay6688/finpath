import assert from "node:assert/strict";
import test from "node:test";

import {
  barelyVisible, cashAnswer, goneSentence, isMost, largestIndex, leftAnswer, leftPhrase, lengthPhrase, longerAnswer, morePhrase, owesAnswer, perShareChoices, piecePhrase, sizeAnswer, whereAnswer, yearsSentence,
} from "../src/lib/lesson-scenes/words.ts";

test("a guess has a right answer only when one choice clearly fits", () => {
  assert.deepEqual([longerAnswer(115, 100), longerAnswer(90, 100), longerAnswer(100.5, 100), longerAnswer(101.5, 100)], [0, 1, 2, null]);
  assert.deepEqual([leftAnswer(60, 100), leftAnswer(50, 100), leftAnswer(27.6, 100), leftAnswer(40, 100), leftAnswer(-5, 100)], [0, 1, 2, null, null]);
  assert.deepEqual([cashAnswer(145, 132), cashAnswer(90, 132), cashAnswer(100, 100), cashAnswer(1, 0)], [0, 1, 2, null]);
  assert.equal(whereAnswer(145, { equipment: 9, shareholders: 102, kept: 0.4 }), 1);
  assert.equal(whereAnswer(183, { equipment: 116, shareholders: 45, kept: 0 }), 0);
  assert.equal(whereAnswer(100, { equipment: 40, shareholders: 40, kept: 20 }), null);
  assert.deepEqual([sizeAnswer(9, 145), sizeAnswer(50, 100), sizeAnswer(116, 183), sizeAnswer(35, 100), sizeAnswer(57, 100)], [0, 1, 2, null, null]);
  assert.deepEqual([owesAnswer(292, 404), owesAnswer(100, 100), owesAnswer(120, 100), owesAnswer(94, 100)], [0, 1, 2, null]);
  assert.deepEqual(perShareChoices(8.98), ["About $0.90", "About $9", "About $90"]);
  assert.equal(perShareChoices(0.4), null);
  assert.equal(largestIndex([478.8, 331.8, 713.2]), 2);
  assert.equal(largestIndex([5, 5, 3]), null);
});

test("comparing words follow the amounts, or are left out", () => {
  assert.equal(goneSentence(245, 478), "More than half the strip is gone.");
  assert.equal(goneSentence(30, 100), null);
  assert.equal(leftPhrase(27.6, 100), "less than a third of the strip");
  assert.equal(leftPhrase(40, 100), "less than half of the strip");
  assert.equal(leftPhrase(0, 100), null);
  assert.equal(piecePhrase(9, 145), "a small piece");
  assert.equal(piecePhrase(116, 183), "more than half the strip");
  assert.deepEqual(morePhrase(145, 132), { words: "more than the profit", longer: "longer" });
  assert.deepEqual(morePhrase(183, 134), { words: "much more than the profit", longer: "longer" });
  assert.deepEqual(morePhrase(90, 100), { words: "less than the profit", longer: "shorter" });
  assert.deepEqual(morePhrase(100, 100), { words: "the same as the profit", longer: null });
  assert.equal(lengthPhrase(136, 132), "a little longer");
  assert.equal(lengthPhrase(67, 134), "about half as long");
  assert.equal(lengthPhrase(70, 100), "shorter");
  assert.equal(isMost(9, 17.3), false);
  assert.equal(isMost(116, 139.5), true);
  assert.equal(barelyVisible(1.2, 478.8), true);
  assert.equal(barelyVisible(20, 478.8), false);
});

test("the sentence about several years counts what really happened", () => {
  const years = (...percents) => yearsSentence(percents.map((percent, index) => ({ fiscalYear: 2023 + index, percent })));
  assert.equal(years(-2.8, 2, 6.4, 15.1), "Sales fell a little in FY2023, then grew three years in a row.");
  assert.equal(years(7, 16, 15, 17), "Sales grew in each of these four years.");
  assert.equal(years(-7, -1), "Sales fell in each of these two years.");
  assert.equal(years(12, -8, -2), "Sales grew in FY2023, then fell two years in a row.");
  assert.equal(years(4, -3, 5), "Sales grew in two of these three years.");
  assert.equal(years(5), null);
  assert.equal(years(5, 0), null);
});
