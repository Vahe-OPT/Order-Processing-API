import { jest } from "@jest/globals";

// --- Mocks ---
const mockFindOneAndUpdate = jest.fn();
const mockExists = jest.fn();
const mockOrderCreate = jest.fn();
const mockFindByIdAndUpdate = jest.fn();

jest.unstable_mockModule("../src/models/Product.js", () => ({
  default: {
    findOneAndUpdate: mockFindOneAndUpdate,
    exists: mockExists,
    findByIdAndUpdate: mockFindByIdAndUpdate,
  },
}));

jest.unstable_mockModule("../src/models/Order.js", () => ({
  default: {
    create: mockOrderCreate,
  },
}));

const { createOrder } = await import("../src/services/orderService.js");

// Valid MongoDB ObjectId strings for tests
const VALID_ID_A = "507f1f77bcf86cd799439011";
const VALID_ID_B = "507f1f77bcf86cd799439012";

// --- Tests ---
describe("orderService.createOrder", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // --- Input Validation ---

  test("throws 400 when items array is empty", async () => {
    await expect(createOrder("user123", [])).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("non-empty"),
    });

    expect(mockFindOneAndUpdate).not.toHaveBeenCalled();
  });

  test("throws 400 when productId is not a valid ObjectId", async () => {
    await expect(
      createOrder("user123", [{ productId: "invalid-id", quantity: 1 }]),
    ).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("Invalid product ID"),
    });

    expect(mockFindOneAndUpdate).not.toHaveBeenCalled();
  });

  test("throws 400 when quantity is 0", async () => {
    await expect(
      createOrder("user123", [{ productId: VALID_ID_A, quantity: 0 }]),
    ).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("positive integer"),
    });

    expect(mockFindOneAndUpdate).not.toHaveBeenCalled();
  });

  test("throws 400 when quantity is a float", async () => {
    await expect(
      createOrder("user123", [{ productId: VALID_ID_A, quantity: 1.5 }]),
    ).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("positive integer"),
    });

    expect(mockFindOneAndUpdate).not.toHaveBeenCalled();
  });

  test("throws 400 when quantity is negative", async () => {
    await expect(
      createOrder("user123", [{ productId: VALID_ID_A, quantity: -2 }]),
    ).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("positive integer"),
    });

    expect(mockFindOneAndUpdate).not.toHaveBeenCalled();
  });

  // --- Core Logic ---

  test("successfully creates an order when stock is sufficient", async () => {
    mockFindOneAndUpdate.mockResolvedValue({ price: 50 });
    mockOrderCreate.mockResolvedValue({
      _id: "order123",
      user: "user123",
      items: [{ product: VALID_ID_A, quantity: 2, price: 50 }],
      totalPrice: 100,
    });

    const order = await createOrder("user123", [
      { productId: VALID_ID_A, quantity: 2 },
    ]);

    expect(mockFindOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(mockFindOneAndUpdate).toHaveBeenCalledWith(
      { _id: VALID_ID_A, stock: { $gte: 2 } },
      { $inc: { stock: -2 } },
      { returnDocument: "after", select: "name price" },
    );
    expect(mockOrderCreate).toHaveBeenCalledTimes(1);
    expect(order.totalPrice).toBe(100);
  });

  test("throws 409 when stock is insufficient", async () => {
    mockFindOneAndUpdate.mockResolvedValue(null);
    mockExists.mockResolvedValue({ _id: VALID_ID_A });

    await expect(
      createOrder("user123", [{ productId: VALID_ID_A, quantity: 5 }]),
    ).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining("Insufficient stock"),
    });

    expect(mockOrderCreate).not.toHaveBeenCalled();
  });

  test("throws 404 when product does not exist", async () => {
    mockFindOneAndUpdate.mockResolvedValue(null);
    mockExists.mockResolvedValue(null);

    await expect(
      createOrder("user123", [{ productId: VALID_ID_A, quantity: 1 }]),
    ).rejects.toMatchObject({
      status: 404,
      message: expect.stringContaining("not found"),
    });
  });

  test("rolls back stock if second product has insufficient stock", async () => {
    mockFindOneAndUpdate
      .mockResolvedValueOnce({ price: 30 }) // product A — succeeds
      .mockResolvedValueOnce(null); // product B — fails

    mockExists.mockResolvedValue({ _id: VALID_ID_B });

    await expect(
      createOrder("user123", [
        { productId: VALID_ID_A, quantity: 1 },
        { productId: VALID_ID_B, quantity: 1 },
      ]),
    ).rejects.toMatchObject({ status: 409 });

    expect(mockFindByIdAndUpdate).toHaveBeenCalledWith(VALID_ID_A, {
      $inc: { stock: 1 },
    });
    expect(mockOrderCreate).not.toHaveBeenCalled();
  });

  test("rolls back stock if Order.create fails", async () => {
    mockFindOneAndUpdate.mockResolvedValue({ price: 50 });
    mockOrderCreate.mockRejectedValue(new Error("DB write failed"));

    await expect(
      createOrder("user123", [{ productId: VALID_ID_A, quantity: 2 }]),
    ).rejects.toThrow("DB write failed");

    expect(mockFindByIdAndUpdate).toHaveBeenCalledWith(VALID_ID_A, {
      $inc: { stock: 2 },
    });
  });

  test("merges duplicate productIds in the same order", async () => {
    mockFindOneAndUpdate.mockResolvedValue({ price: 20 });
    mockOrderCreate.mockResolvedValue({ totalPrice: 60 });

    await createOrder("user123", [
      { productId: VALID_ID_A, quantity: 1 },
      { productId: VALID_ID_A, quantity: 2 },
    ]);

    expect(mockFindOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(mockFindOneAndUpdate).toHaveBeenCalledWith(
      { _id: VALID_ID_A, stock: { $gte: 3 } },
      { $inc: { stock: -3 } },
      { returnDocument: "after", select: "name price" },
    );
  });
});
