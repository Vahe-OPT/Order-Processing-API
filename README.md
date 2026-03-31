# Mini Order Processing System

A backend service for a simple e-commerce system that handles users, products, and orders — built with Node.js, Express, and MongoDB.

---

## Tech Stack

- **Runtime**: Node.js (ES Modules)
- **Framework**: Express.js
- **Database**: MongoDB Atlas (Mongoose)
- **Cache**: Redis (ioredis)
- **Auth**: JWT + bcryptjs
- **Logging**: Winston + Morgan
- **Rate Limiting**: express-rate-limit
- **Testing**: Jest (unit) + Axios (concurrency)

---

## Project Structure

```
src/
├── config/
│   ├── db.js           # MongoDB connection
│   ├── redis.js        # Redis connection
│   └── logger.js       # Winston logger setup
├── controllers/
│   ├── authController.js
│   ├── productController.js
│   └── orderController.js
├── middleware/
│   └── auth.js         # JWT verification
├── models/
│   ├── User.js
│   ├── Product.js
│   └── Order.js
├── routes/
│   ├── auth.js
│   ├── products.js
│   └── orders.js
├── services/
│   ├── authService.js
│   ├── productService.js
│   └── orderService.js
└── server.js
tests/
├── order.unit.test.js   # Jest unit tests
└── concurrency.test.js  # 100 concurrent requests stress test
```

---

## Setup Instructions

### Prerequisites

- Node.js v18+
- MongoDB Atlas account
- Redis (local or Docker)

### 1. Clone the repository

```bash
git clone https://github.com/vahe-ohanyan-techx/Order-Processing-API.git
cd Order-Processing-API
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the root directory:

```env
PORT=8000
MONGO_URI=your_mongodb_atlas_connection_string
JWT_SECRET=your_jwt_secret_key
REDIS_URL=redis://localhost:6379
```

### 4. Start the server

```bash
# Development (with auto-restart)
npm run dev

# Production
npm start
```

### 4b. Run with Docker (includes Redis)

```bash
docker-compose up --build
```

> MongoDB stays on Atlas. Docker runs the app + Redis only.

---

## API Reference

### Auth

| Method | Endpoint         | Auth | Description                 |
| ------ | ---------------- | ---- | --------------------------- |
| POST   | `/auth/register` | No   | Register a new user         |
| POST   | `/auth/login`    | No   | Login and receive JWT token |

**Register request body:**

```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "password123"
}
```

**Login request body:**

```json
{
  "email": "john@example.com",
  "password": "password123"
}
```

**Response (both):**

```json
{
  "token": "eyJhbGci...",
  "user": { "id": "...", "name": "John Doe", "email": "john@example.com" }
}
```

---

### Products

| Method | Endpoint    | Auth | Description      |
| ------ | ----------- | ---- | ---------------- |
| GET    | `/products` | No   | Get all products |
| POST   | `/products` | Yes  | Create a product |

**Create product request body:**

```json
{
  "name": "Wireless Headphones",
  "price": 99.99,
  "stock": 50,
  "description": "Optional description"
}
```

---

### Orders

| Method | Endpoint  | Auth | Description    |
| ------ | --------- | ---- | -------------- |
| POST   | `/orders` | Yes  | Place an order |
| GET    | `/orders` | Yes  | Get my orders  |

**Place order request body:**

```json
{
  "items": [
    { "productId": "64f1a2b3c4d5e6f7a8b9c0d1", "quantity": 2 },
    { "productId": "64f1a2b3c4d5e6f7a8b9c0d2", "quantity": 1 }
  ]
}
```

> All protected routes require `Authorization: Bearer <token>` header.

---

## Running Tests

### Unit Tests

Tests cover all critical paths in the order service: successful order, insufficient stock, product not found, rollback on failure, and duplicate product merging.

```bash
npm test
```

### Concurrency Test

Simulates 100 simultaneous order requests against a product with 10 units of stock. Verifies that stock never goes below zero.

```bash
# Terminal 1 — start the server
npm run dev

# Terminal 2 — run the test
npm run test:concurrency
```

**Expected output:**

```
=== Results ===
Total requests:            100
Succeeded:                 10
Failed (409 no stock):     87
Rate limited (429):        3
Other errors:              0

=== Verdict ===
PASS — Exactly 10/10 orders succeeded. Stock never went below zero.
```

---

## Concurrency Design Decisions

### The Problem

Under concurrent requests, a naive approach (read stock → check in code → write) creates a race condition:

```
Request A reads stock: 1  ✓
Request B reads stock: 1  ✓  ← both read before either writes
Request A sets stock: 0  ✓
Request B sets stock: 0  ✓  ← oversold!
```

### The Solution — Atomic Operations

MongoDB's `findOneAndUpdate` is atomic at the document level. The stock check and decrement happen in a single indivisible operation — MongoDB locks the document during execution so no two requests can interleave.

```js
Product.findOneAndUpdate(
  { _id: productId, stock: { $gte: quantity } }, // check: only proceed if enough stock
  { $inc: { stock: -quantity } }, // write: atomically decrement
  { returnDocument: "after" },
);
// returns null if stock < quantity → request rejected with 409
// returns updated product if success → proceed to create order
```

### Multi-Product Rollback

For orders with multiple products, if product A and B decrement successfully but product C fails:

1. Rollback A and B using `$inc: { stock: +quantity }` (also atomic)
2. Reject the entire order with a 409 error
3. No partial orders are created

This is the **compensating transaction pattern** — the correct approach for MongoDB M0/free tier which does not support multi-document transactions.

---

## Security

- Passwords hashed with **bcrypt** (cost factor 12)
- JWT tokens expire in **7 days**
- Auth routes protected with **strict rate limiting** (10 requests / 15 min) to prevent brute force
- Global rate limit of **100 requests / 15 min** per IP
- Error messages never reveal whether an email exists or not (`"Invalid credentials"` for both cases)

---

## Caching

`GET /products` responses are cached in Redis with a 60-second TTL. The cache is invalidated immediately when a new product is created via `POST /products`. If Redis is unavailable, the application falls back to MongoDB seamlessly.
