import { test } from "node:test";
import assert from "node:assert/strict";
import { cardLook, channelRule, parseChannels } from "../content/filter.ts";

const fireship = { handle: "@fireship", name: "fireship" };

test("parseChannels splits lines and commas, lowercased", () => {
  assert.deepEqual(parseChannels(" @Fireship\nSome Channel, ,x\n"), [
    "@fireship",
    "some channel",
    "x",
  ]);
});

test("channel rules match a name or a handle, with or without @", () => {
  assert.equal(channelRule(fireship, ["fireship"], []), "trusted");
  assert.equal(channelRule(fireship, ["@fireship"], []), "trusted");
  assert.equal(channelRule(fireship, ["fireship"], ["fireship"]), "hidden");
  assert.equal(channelRule(fireship, ["fire"], []), null);
  assert.equal(channelRule(null, ["fireship"], []), null);
});

test("cardLook dims or hides low AI scores only", () => {
  assert.equal(cardLook(null, 3, "dim", 4), "dim");
  assert.equal(cardLook(null, 3, "hide", 4), "hide");
  assert.equal(cardLook(null, 4, "dim", 4), "");
  assert.equal(cardLook(null, undefined, "dim", 4), "");
  assert.equal(cardLook(null, 1, "off", 4), "");
  assert.equal(cardLook("trusted", 1, "hide", 4), "");
  assert.equal(cardLook("hidden", 9, "off", 4), "hide");
});
