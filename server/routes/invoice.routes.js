// ── Invoice Routes ──────────────────────────────────────────
const router = require("express").Router();
const authenticate = require("../middleware/auth");
const authorize = require("../middleware/authorize");

router.use(authenticate);

router.get("/", async (req, res, next) => {
  try {
    const invoices = await req.prisma.invoice.findMany({ orderBy: { createdAt: "desc" } });
    res.json(invoices);
  } catch (err) { next(err); }
});

router.post(
  "/",
  authorize("ADMIN", "OPERATIONS"),
  async (req, res, next) => {
    try {
      const { soId } = req.body;
      if (!soId) return res.status(400).json({ error: "SO ID required." });

      const so = await req.prisma.salesOrder.findUnique({ where: { id: soId } });
      if (!so) return res.status(404).json({ error: "SO not found." });

      const sku = await req.prisma.sku.findUnique({ where: { id: so.skuId } });
      if (!sku) return res.status(404).json({ error: "SKU not found." });

      const subtotal = so.quantity * so.salePrice;
      const discount = so.discount || 0;
      const gst = Math.round((subtotal - discount) * (sku.gstRate / 100));
      const total = subtotal - discount + gst;
      const advance = so.advanceAmount || 0;
      const balance = total - advance;
      const runDate = new Date().toISOString().split("T")[0];

      const result = await req.prisma.$transaction(async (tx) => {
        const invCount = await tx.invoice.count();
        const invId = `INV/${String(invCount + 1).padStart(3, "0")}`;
        const trackingNo = `TRK${String(invCount + 1).padStart(5, "0")}`;

        const invoice = await tx.invoice.create({
          data: {
            id: invId,
            soId,
            date: runDate,
            customerId: so.customerId,
            subtotal,
            gst,
            total,
            advance,
            balance,
            status: balance > 0 ? "Balance Due" : "Paid",
            trackingNo,
          },
        });

        await tx.salesOrder.update({
          where: { id: soId },
          data: {
            status: "Invoiced",
            secondCall: "Done",
            dispatchApproval: "Approved",
            deliveryStatus: "Dispatched",
            actualDeliveryDate: runDate,
            trackingNo,
          },
        });

        const lgCount = await tx.ledgerEntry.count();
        await tx.ledgerEntry.create({
          data: {
            id: `LG/${String(lgCount + 1).padStart(3, "0")}`,
            date: runDate,
            type: "Sales Invoice",
            ref: invId,
            party: so.customerName,
            amount: total,
            status: invoice.status,
          },
        });

        return invoice;
      });

      res.status(201).json(result);
    } catch (err) { next(err); }
  }
);

module.exports = router;
