const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const Order = require("./models/Order");
const controller = fs.readFileSync("./controllers/orderController.js", "utf8");

test("compound unique idempotency index has the correct scope", () => {
  const index = Order.schema.indexes().find(([keys, options]) =>
    Object.keys(keys).join(",") === "userId,resellerId,idempotencyKey" &&
    options.unique === true
  );

  assert.ok(index);
  assert.deepEqual(index[1].partialFilterExpression, {
    idempotencyKey: { $type: "string" }
  });
});

test("both customer lookups exclude reseller orders", () => {
  const matches = controller.match(
    /Order\.findOne\(\{\s*userId,\s*resellerId:\s*null,\s*idempotencyKey:\s*cleanIdempotencyKey,\s*\}\)/g
  ) || [];

  assert.equal(matches.length, 2);
});

test("both reseller lookups remain scoped to their reseller", () => {
  const matches = controller.match(
    /Order\.findOne\(\{\s*userId:\s*resellerUserId,\s*resellerId:\s*reseller\._id,\s*idempotencyKey:\s*cleanIdempotencyKey,\s*\}\)/g
  ) || [];

  assert.equal(matches.length, 2);
});
