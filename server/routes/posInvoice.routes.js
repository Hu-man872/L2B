// ── POS Invoice Routes ──────────────────────────────────────
const router = require("express").Router();
const authenticate = require("../middleware/auth");
const authorize = require("../middleware/authorize");

router.use(authenticate);

router.get("/", async (req, res, next) => {
  try {
    const invoices = await req.prisma.posInvoice.findMany({ orderBy: { createdAt: "desc" } });
    res.json(invoices);
  } catch (err) { next(err); }
});

router.post(
  "/",
  authorize("ADMIN", "OPERATIONS"),
  async (req, res, next) => {
    try {
      const { barcodeCode, paymentMode } = req.body;
      if (!barcodeCode) return res.status(400).json({ error: "Barcode required." });

      const barcode = await req.prisma.barcode.findUnique({ where: { code: barcodeCode } });
      if (!barcode) return res.status(404).json({ error: "Barcode not found." });

      const sku = await req.prisma.sku.findUnique({ where: { id: barcode.skuId } });
      const amount = Math.round(sku?.salePrice || 0);
      const runDate = new Date().toISOString().split("T")[0];

      const result = await req.prisma.$transaction(async (tx) => {
        const count = await tx.posInvoice.count();
        const id = `POS/${String(count + 1).padStart(3, "0")}`;

        const invoice = await tx.posInvoice.create({
          data: {
            id,
            date: runDate,
            barcodeId: barcode.id,
            barcodeCode: barcode.code,
            soId: barcode.soId,
            skuId: barcode.skuId,
            paymentMode: paymentMode || "UPI",
            amount,
          },
        });

        const lgCount = await tx.ledgerEntry.count();
        await tx.ledgerEntry.create({
          data: {
            id: `LG/${String(lgCount + 1).padStart(3, "0")}`,
            date: runDate,
            type: "POS Invoice",
            ref: id,
            party: "Walk-in Customer",
            amount,
            status: "Recorded",
          },
        });

        return invoice;
      });

      res.status(201).json(result);
    } catch (err) { next(err); }
  }
);

module.exports = router;
