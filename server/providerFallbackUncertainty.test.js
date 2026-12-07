require("dotenv").config();

const { test, before, after, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const User = require("./models/User");
const Wallet = require("./models/Wallet");
const WalletTransaction = require("./models/WalletTransaction");
const Order = require("./models/Order");
const Service = require("./models/Service");
const Provider = require("./models/Provider");
const Category = require("./models/Category");
const Reseller = require("./models/Reseller");
const OrderStatusLog = require("./models/OrderStatusLog");

const {
  createOrder,
  createResellerOrder
} = require("./controllers/orderController");
const dripFeedQueue = require("./queues/dripFeedQueue");

let connected = false;
const fixtures = [];
const originalFetch = global.fetch;

function makeResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

function mockUncertainProviderResponse(calls) {
  global.fetch = async (url) => {
    calls.push(String(url));

    const cause = Object.assign(
      new Error("Connection reset during provider request"),
      { code: "ECONNRESET" }
    );

    throw new TypeError("fetch failed", { cause });
  };
}

async function createFixtures(label) {
  const unique = `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  const fixture = {
    userIds: [],
    providerIds: [],
    serviceIds: [],
    categoryId: null,
    idempotencyKey: `fallback-uncertain-${label}-${unique}`
  };

  fixtures.push(fixture);

  const user = await User.create({
    name: `Fallback Test ${label}`,
    email: `fallback.${label}.${unique}@example.com`,
    password: `TestOnly-${unique}-Password`,
    balance: 100,
    role: label === "reseller" ? "reseller" : "user",
    status: "active"
  });

  fixture.userIds.push(user._id);

  const category = await Category.create({
    name: `Fallback Test Category ${label} ${unique}`,
    description: "Automated provider fallback regression test",
    status: "active"
  });

  fixture.categoryId = category._id;

  const providerA = await Provider.create({
    name: `Fallback Provider A ${label} ${unique}`,
    apiUrl: "https://provider-a.test/api",
    apiKey: `test-key-a-${unique}`,
    status: "active",
    priority: 1,
    sortOrder: 1
  });

  const providerB = await Provider.create({
    name: `Fallback Provider B ${label} ${unique}`,
    apiUrl: "https://provider-b.test/api",
    apiKey: `test-key-b-${unique}`,
    status: "active",
    priority: 2,
    sortOrder: 2
  });

  fixture.providerIds.push(providerA._id, providerB._id);

  const providerServiceId = `external-${unique}`;

  const serviceA = await Service.create({
    serviceId: `FALLBACK-A-${unique}`,
    categoryId: category._id,
    platform: "Test",
    name: `Fallback Test Service A ${unique}`,
    providerId: providerA._id,
    providerServiceId,
    cost: 500,
    sellingPrice: 1000,
    min: 1,
    max: 100,
    status: "active"
  });

  const serviceB = await Service.create({
    serviceId: `FALLBACK-B-${unique}`,
    categoryId: category._id,
    platform: "Test",
    name: `Fallback Test Service B ${unique}`,
    providerId: providerB._id,
    providerServiceId,
    cost: 500,
    sellingPrice: 1000,
    min: 1,
    max: 100,
    status: "active"
  });

  fixture.serviceIds.push(serviceA.serviceId, serviceB.serviceId);

  const wallet = await Wallet.create({
    userId: user._id,
    balance: 100,
    status: "active"
  });

  let reseller = null;

  if (label === "reseller") {
    reseller = await Reseller.create({
      user: user._id,
      resellerCode: `TEST${unique.replace(/[^A-Z0-9]/gi, "").toUpperCase()}`.slice(0, 30),
      markupType: "percentage",
      markupValue: 0,
      balance: 100,
      status: "active",
      apiEnabled: true
    });
  }

  return {
    user,
    wallet,
    reseller,
    providerA,
    providerB,
    serviceA,
    serviceB,
    idempotencyKey: fixture.idempotencyKey
  };
}

before(async () => {
  const uri = process.env.TEST_MONGODB_URI;

  if (!uri || !uri.includes("/gromage_smm_test")) {
    throw new Error(
      "Safety check failed: TEST_MONGODB_URI must target gromage_smm_test."
    );
  }

  await mongoose.connect(uri);
  connected = true;

  if (mongoose.connection.name !== "gromage_smm_test") {
    throw new Error(
      "Safety check failed: connected to the wrong database."
    );
  }
});

afterEach(async () => {
  global.fetch = originalFetch;

  if (!connected || mongoose.connection.readyState !== 1) {
    return;
  }

  for (const fixture of fixtures.splice(0)) {
    const orders = await Order.find({
      idempotencyKey: fixture.idempotencyKey
    }).select("_id");

    const orderIds = orders.map((order) => order._id);

    if (orderIds.length) {
      await OrderStatusLog.deleteMany({
        orderId: { $in: orderIds }
      });
    }

    await Order.deleteMany({
      idempotencyKey: fixture.idempotencyKey
    });

    if (fixture.userIds.length) {
      await WalletTransaction.deleteMany({
        userId: { $in: fixture.userIds }
      });

      await Wallet.deleteMany({
        userId: { $in: fixture.userIds }
      });

      await Reseller.deleteMany({
        user: { $in: fixture.userIds }
      });

      await User.deleteMany({
        _id: { $in: fixture.userIds }
      });
    }

    if (fixture.serviceIds.length) {
      await Service.deleteMany({
        serviceId: { $in: fixture.serviceIds }
      });
    }

    if (fixture.providerIds.length) {
      await Provider.deleteMany({
        _id: { $in: fixture.providerIds }
      });
    }

    if (fixture.categoryId) {
      await Category.deleteOne({
        _id: fixture.categoryId
      });
    }
  }
});

after(async () => {
  global.fetch = originalFetch;

  await dripFeedQueue.close();

  if (connected && mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
});

test("customer order must not fall back after an uncertain provider response", async () => {
  const fixture = await createFixtures("customer");
  const providerCalls = [];

  mockUncertainProviderResponse(providerCalls);

  const response = makeResponse();

  await createOrder(
    {
      user: { _id: fixture.user._id },
      body: {
        serviceId: fixture.serviceA.serviceId,
        link: "https://example.com/customer-fallback-test",
        quantity: 1,
        idempotencyKey: fixture.idempotencyKey
      }
    },
    response
  );

  assert.equal(response.statusCode, 202);
  assert.equal(response.body.success, true);
  assert.equal(providerCalls.length, 1);
  assert.match(providerCalls[0], /provider-a\.test/);

  const order = await Order.findOne({
    idempotencyKey: fixture.idempotencyKey
  });

  assert.ok(order);
  assert.equal(order.status, "pending");
  assert.equal(String(order.providerId), String(fixture.providerA._id));
  assert.equal(order.providerOrderId, null);

  const wallet = await Wallet.findById(fixture.wallet._id);
  assert.equal(wallet.balance, 99);

  const debitTransactions = await WalletTransaction.find({
    userId: fixture.user._id,
    transactionType: "debit"
  });

  const refundTransactions = await WalletTransaction.find({
    userId: fixture.user._id,
    transactionType: "refund"
  });

  assert.equal(debitTransactions.length, 1);
  assert.equal(debitTransactions[0].status, "completed");
  assert.equal(refundTransactions.length, 0);
});

test("reseller order must not fall back after an uncertain provider response", async () => {
  const fixture = await createFixtures("reseller");
  const providerCalls = [];

  mockUncertainProviderResponse(providerCalls);

  const response = makeResponse();

  await createResellerOrder(
    {
      reseller: fixture.reseller,
      body: {
        serviceId: fixture.serviceA.serviceId,
        link: "https://example.com/reseller-fallback-test",
        quantity: 1,
        idempotencyKey: fixture.idempotencyKey
      }
    },
    response
  );

  assert.equal(response.statusCode, 202);
  assert.equal(response.body.success, true);
  assert.equal(providerCalls.length, 1);
  assert.match(providerCalls[0], /provider-a\.test/);

  const order = await Order.findOne({
    idempotencyKey: fixture.idempotencyKey
  });

  assert.ok(order);
  assert.equal(order.status, "pending");
  assert.equal(String(order.providerId), String(fixture.providerA._id));
  assert.equal(order.providerOrderId, null);

  const updatedReseller = await Reseller.findById(
    fixture.reseller._id
  );

  assert.equal(updatedReseller.balance, 99);
  assert.equal(order.resellerRefundedAt, null);
});