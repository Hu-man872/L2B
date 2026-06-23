// ── Sales Order Routes ──────────────────────────────────────
const router = require("express").Router();
const { body } = require("express-validator");
const authenticate = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");

router.use(authenticate);

// ── GET /api/sales-orders ───────────────────────────────────
router.get("/", async (req, res, next) => {
  try {
    const orders = await req.prisma.salesOrder.findMany({
      orderBy: { expectedDeliveryDate: "asc" },
    });
    res.json(orders);
  } catch (err) {
    next(err);
  }
});

// ── GET /api/sales-orders/:id ───────────────────────────────
router.get("/:id", async (req, res, next) => {
  try {
    const order = await req.prisma.salesOrder.findUnique({
      where: { id: req.params.id },
      include: { purchaseOrders: true, invoices: true },
    });
    if (!order) return res.status(404).json({ error: "Sales order not found." });
    res.json(order);
  } catch (err) {
    next(err);
  }
});

// ── POST /api/sales-orders ──────────────────────────────────
router.post(
  "/",
  authorize("ADMIN", "OPERATIONS"),
  [
    body("customerName").trim().notEmpty().withMessage("Customer name required."),
    body("skuId").trim().notEmpty().withMessage("SKU required."),
    body("quantity").isInt({ min: 1 }).withMessage("Quantity must be at least 1."),
    body("expectedDeliveryDate").notEmpty().withMessage("Delivery date required."),
    body("salePrice").isInt({ min: 0 }).withMessage("Sale price must be non-negative."),
  ],
  validate,
  async (req, res, next) => {
    try {
      const data = req.body;

      // Verify SKU exists
      const sku = await req.prisma.sku.findUnique({ where: { id: data.skuId } });
      if (!sku) return res.status(400).json({ error: "SKU not found." });

      // Generate IDs
      const soCount = await req.prisma.salesOrder.count();
      const soId = `SO/${String(soCount + 1).padStart(3, "0")}`;

      const poCount = await req.prisma.purchaseOrder.count();
      const poId = `PO/${String(poCount + 1).padStart(3, "0")}`;

      // Find or create customer
      let customerId = data.customerId;
      if (!customerId) {
        const custCount = await req.prisma.customer.count();
        customerId = `CUST-${String(custCount + 1).padStart(4, "0")}`;
        await req.prisma.customer.create({
          data: {
            id: customerId,
            number: customerId,
            name: data.customerName,
            phone: data.customerPhone || "",
            type: "B2C",
          },
        });
      }

      // Create SO + auto PO in a transaction
      const result = await req.prisma.$transaction(async (tx) => {
        const so = await tx.salesOrder.create({
          data: {
            id: soId,
            orderDate: data.orderDate || new Date().toISOString().split("T")[0],
            expectedDeliveryDate: data.expectedDeliveryDate,
            customerId,
            customerName: data.customerName,
            customerPhone: data.customerPhone || "",
            customerEmail: data.customerEmail || "",
            customerGst: data.customerGst || "",
            customerAddress: data.customerAddress || "",
            skuId: data.skuId,
            quantity: data.quantity,
            salePrice: data.salePrice,
            discount: data.discount || 0,
            advanceMode: data.advanceMode || "",
            advanceAmount: data.advanceAmount || 0,
            specialInstructions: data.specialInstructions || "",
            monogram: data.monogram || "",
            firstCall: data.firstCall || "Pending",
            source: data.source || "",
            deliveryMode: data.deliveryMode || "",
            status: "Vendor Selection Pending",
          },
        });

        const po = await tx.purchaseOrder.create({
          data: {
            id: poId,
            stage: "WIP",
            soId,
            skuId: data.skuId,
            quantity: data.quantity,
            vendorId: null,
            poDate: so.orderDate,
            status: "Vendor Pending",
            autoCreated: true,
          },
        });

        // Ledger entry
        const lgCount = await tx.ledgerEntry.count();
        const subtotal = data.quantity * data.salePrice;
        const gstAmount = Math.round(subtotal * (sku.gstRate / 100));
        await tx.ledgerEntry.create({
          data: {
            id: `LG/${String(lgCount + 1).padStart(3, "0")}`,
            date: so.orderDate,
            type: "SO Captured",
            ref: soId,
            party: data.customerName,
            amount: subtotal + gstAmount,
            status: "Open",
          },
        });

        return { so, po };
      });

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
