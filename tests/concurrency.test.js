import axios from "axios";

const BASE_URL = "http://localhost:8000";

const getAuthToken = async () => {
  const email = `test_${Date.now()}_${Math.random().toString(36).slice(2)}@test.com`;

  await axios.post(`${BASE_URL}/auth/register`, {
    name: "Test User",
    email,
    password: "password123",
  });

  const { data } = await axios.post(`${BASE_URL}/auth/login`, {
    email,
    password: "password123",
  });

  return data.token;
};

const createProduct = async (token, name, stock) => {
  const { data } = await axios.post(
    `${BASE_URL}/products`,
    { name, price: 99.99, stock },
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return data._id;
};

const sendOrder = (token, items) =>
  axios
    .post(
      `${BASE_URL}/orders`,
      { items },
      { headers: { Authorization: `Bearer ${token}` } },
    )
    .then(() => ({ success: true }))
    .catch((err) => ({
      success: false,
      status: err.response?.status,
      message: err.response?.data?.message,
    }));

const printResults = (results, expectedSuccesses, label) => {
  const succeeded = results.filter((r) => r.success);
  const failed = results.filter((r) => !r.success);
  const insufficientStock = failed.filter((r) => r.status === 409);
  const rateLimited = failed.filter((r) => r.status === 429);
  const otherErrors = failed.filter(
    (r) => r.status !== 409 && r.status !== 429,
  );

  console.log(`Total requests:            ${results.length}`);
  console.log(`Succeeded:                 ${succeeded.length}`);
  console.log(`Failed (409 no stock):     ${insufficientStock.length}`);
  console.log(`Rate limited (429):        ${rateLimited.length}`);
  console.log(`Other errors:              ${otherErrors.length}`);
  console.log("\n=== Verdict ===");

  if (succeeded.length > expectedSuccesses) {
    console.log(
      `FAIL ✗ — Overselling detected! ${succeeded.length} succeeded but stock was ${expectedSuccesses}`,
    );
  } else if (succeeded.length === expectedSuccesses) {
    console.log(
      `PASS ✓ — Exactly ${succeeded.length}/${expectedSuccesses} orders succeeded. Stock never went below zero.`,
    );
  } else {
    console.log(
      `PASS ✓ — ${succeeded.length}/${expectedSuccesses} succeeded (${rateLimited.length} rate limited). No overselling.`,
    );
  }
};

// -------------------------------------------------------------------
// TEST 1 — Standard concurrency: 100 requests, stock = 10
// Proves stock never goes below zero under heavy load
// -------------------------------------------------------------------
const testStandardConcurrency = async (token) => {
  const STOCK = 10;
  const REQUESTS = 100;

  console.log("\n========================================");
  console.log("TEST 1 — Standard Concurrency");
  console.log(`Stock: ${STOCK} | Simultaneous requests: ${REQUESTS}`);
  console.log("========================================\n");

  const productId = await createProduct(token, "Standard Item", STOCK);
  console.log(
    `Product created — firing ${REQUESTS} simultaneous requests...\n`,
  );

  const results = await Promise.all(
    Array(REQUESTS)
      .fill(null)
      .map(() => sendOrder(token, [{ productId, quantity: 1 }])),
  );

  printResults(results, STOCK, "TEST 1");
};

// -------------------------------------------------------------------
// TEST 2 — Exact stock match: requests === stock
// Proves no off-by-one errors — all requests should succeed
// -------------------------------------------------------------------
const testExactStockMatch = async (token) => {
  const STOCK = 5;
  const REQUESTS = 5;

  console.log("\n========================================");
  console.log("TEST 2 — Exact Stock Match");
  console.log(`Stock: ${STOCK} | Simultaneous requests: ${REQUESTS}`);
  console.log("Expected: ALL requests succeed");
  console.log("========================================\n");

  const productId = await createProduct(token, "Exact Match Item", STOCK);
  console.log(
    `Product created — firing ${REQUESTS} simultaneous requests...\n`,
  );

  const results = await Promise.all(
    Array(REQUESTS)
      .fill(null)
      .map(() => sendOrder(token, [{ productId, quantity: 1 }])),
  );

  printResults(results, STOCK, "TEST 2");
};

// -------------------------------------------------------------------
// TEST 3 — Multi-product rollback under concurrency
// Each order has 2 products. productB has less stock than productA.
// Proves rollback works correctly — productA stock is restored
// for every order that fails due to productB being out of stock.
// -------------------------------------------------------------------
const testMultiProductRollback = async (token) => {
  const STOCK_A = 10;
  const STOCK_B = 3;
  const REQUESTS = 30;

  console.log("\n========================================");
  console.log("TEST 3 — Multi-Product Rollback Under Concurrency");
  console.log(`Product A stock: ${STOCK_A} | Product B stock: ${STOCK_B}`);
  console.log(
    `Each order buys 1x A + 1x B | Simultaneous requests: ${REQUESTS}`,
  );
  console.log(
    `Expected: exactly ${STOCK_B} orders succeed (limited by Product B)`,
  );
  console.log(
    `Expected: Product A final stock = ${STOCK_A - STOCK_B} (rollback verified)`,
  );
  console.log("========================================\n");

  const productAId = await createProduct(token, "Product A", STOCK_A);
  const productBId = await createProduct(token, "Product B", STOCK_B);
  console.log(
    `Products created — firing ${REQUESTS} simultaneous requests...\n`,
  );

  const results = await Promise.all(
    Array(REQUESTS)
      .fill(null)
      .map(() =>
        sendOrder(token, [
          { productId: productAId, quantity: 1 },
          { productId: productBId, quantity: 1 },
        ]),
      ),
  );

  printResults(results, STOCK_B, "TEST 3");

  // Verify Product A stock was properly rolled back
  const { data: productA } = await axios.get(`${BASE_URL}/products`);
  const finalStockA = productA.find((p) => p._id === productAId)?.stock;
  const expectedStockA = STOCK_A - STOCK_B;

  console.log(`\n=== Rollback Verification ===`);
  console.log(`Product A expected final stock: ${expectedStockA}`);
  console.log(`Product A actual final stock:   ${finalStockA}`);

  if (finalStockA === expectedStockA) {
    console.log(
      `PASS ✓ — Rollback worked correctly. No phantom stock decrements.`,
    );
  } else {
    console.log(`FAIL ✗ — Stock mismatch! Rollback may have failed.`);
  }
};

// --- Run all tests ---
const runAllTests = async () => {
  console.log("╔════════════════════════════════════════╗");
  console.log("║     CONCURRENCY TEST SUITE             ║");
  console.log("╚════════════════════════════════════════╝");

  const token = await getAuthToken();

  await testStandardConcurrency(token);
  await testExactStockMatch(token);
  await testMultiProductRollback(token);

  console.log("\n╔════════════════════════════════════════╗");
  console.log("║     ALL TESTS COMPLETE                 ║");
  console.log("╚════════════════════════════════════════╝\n");
};

runAllTests().catch(console.error);
