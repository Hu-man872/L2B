// ── Purchase Order Routes ───────────────────────────────────
const router = require("express").Router();
const { body } = require("express-validator");
const authenticate = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");

router.use(authenticate);

// ── GET /api/purchase-orders ────────────────────────────────
router.get("/", async (req, res, next) => {
  try {
    const orders = await req.prisma.purchaseOrder.findMany({
      orderBy: { poDate: "asc" },
    });
    res.json(orders);
  } catch (err) {
    next(err);
  }
});

// ── PATCH /api/purchase-orders/:id/confirm ──────────────────
router.patch(
  "/:id/confirm",
  authorize("ADMIN", "OPERATIONS"),
  [body("vendorId").trim().notEmpty().withMessage("Vendor ID required.")],
  validate,
  async (req, res, next) => {
    try {
      const po = await req.prisma.purchaseOrder.findUnique({ where: { id: req.params.id } });
      if (!po) return res.status(404).json({ error: "PO not found." });
      if (po.status !== "Vendor Pending") {
        return res.status(400).json({ error: "PO is not in Vendor Pending status." });
      }

      const vendor = await req.prisma.vendor.findUnique({ where: { id: req.body.vendorId } });
      if (!vendor) return res.status(400).json({ error: "Vendor not found." });

      const runDate = new Date().toISOString().split("T")[0];
      const expectedReady = new Date(Date.now() + vendor.leadTimeDays * 86400000)
        .toISOString()
        .split("T")[0];

      const stage = po.stage === "WIP" ? "WIP" : "JW";

      const result = await req.prisma.$transaction(async (tx) => {
        const updated = await tx.purchaseOrder.update({
          where: { id: po.id },
          data: {
            vendorId: vendor.id,
            status: "Confirmed",
            expectedReadyDate: expectedReady,
            confirmedAt: runDate,
          },
        });

        // Update SO status
        await tx.salesOrder.update({
          where: { id: po.soId },
          data: { status: stage === "WIP" ? "WIP PO Confirmed" : "JW PO Confirmed" },
        });

        // Ledger entry
        const vendorRate = await tx.vendorSkuRate.findUnique({
          where: { vendorId_skuId: { vendorId: vendor.id, skuId: po.skuId } },
        });
        const amount = Math.round((vendorRate?.rate || 0) * po.quantity);
        const lgCount = await tx.ledgerEntry.count();
        await tx.ledgerEntry.create({
          data: {
            id: `LG/${String(lgCount + 1).padStart(3, "0")}`,
            date: runDate,
            type: "PO Payable",
            ref: po.id,
            party: vendor.name,
            amount,
            status: "Open",
          },
        });

        return updated;
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// ── PATCH /api/purchase-orders/:id/cancel ───────────────────
router.patch(
  "/:id/cancel",
  authorize("ADMIN", "OPERATIONS"),
  async (req, res, next) => {
    try {
      const po = await req.prisma.purchaseOrder.findUnique({ where: { id: req.params.id } });
      if (!po) return res.status(404).json({ error: "PO not found." });
      if (!["Vendor Pending", "Confirmed", "In Production"].includes(po.status)) {
        return res.status(400).json({ error: "PO cannot be cancelled in its current status." });
      }

      const runDate = new Date().toISOString().split("T")[0];
      const stage = po.stage;
      const prefix = stage === "WIP" ? "PO" : "JWOUT";

      const result = await req.prisma.$transaction(async (tx) => {
        // Cancel original PO
        const cancelled = await tx.purchaseOrder.update({
          where: { id: po.id },
          data: {
            status: "Cancelled",
            cancelledAt: runDate,
            cancelledStage: stage,
            cancelledFromStatus: po.status,
          },
        });

        // Create replacement PO
        const poCount = await tx.purchaseOrder.count();
        const replacementId = `${prefix}/${String(poCount + 1).padStart(3, "0")}`;
        const replacement = await tx.purchaseOrder.create({
          data: {
            id: replacementId,
            stage,
            soId: po.soId,
            skuId: po.skuId,
            quantity: po.quantity,
            vendorId: null,
            poDate: runDate,
            status: "Vendor Pending",
            autoCreated: true,
            sourceCancelledPoId: po.id,
            reopenedFromCancelledPo: po.id,
          },
        });

        // Link replacement
        await tx.purchaseOrder.update({
          where: { id: po.id },
          data: { reopenedReplacementPoId: replacementId },
        });

        // Update SO status
        await tx.salesOrder.update({
          where: { id: po.soId },
          data: { status: `${stage} PO Cancelled - Reopened` },
        });

        // Ledger entry
        const lgCount = await tx.ledgerEntry.count();
        await tx.ledgerEntry.create({
          data: {
            id: `LG/${String(lgCount + 1).padStart(3, "0")}`,
            date: runDate,
            type: "PO Cancelled",
            ref: po.id,
            party: "Open order",
            amount: 0,
            status: "Recorded",
          },
        });

        return { cancelled, replacement };
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// ── PATCH /api/purchase-orders/:id/receive ──────────────────
router.patch(
  "/:id/receive",
  authorize("ADMIN", "OPERATIONS"),
  async (req, res, next) => {
    try {
      const po = await req.prisma.purchaseOrder.findUnique({ where: { id: req.params.id } });
      if (!po) return res.status(404).json({ error: "PO not found." });
      if (!["Confirmed", "In Production"].includes(po.status)) {
        return res.status(400).json({ error: "PO cannot be received in its current status." });
      }

      const runDate = new Date().toISOString().split("T")[0];
      const stage = po.stage;

      const result = await req.prisma.$transaction(async (tx) => {
        // Mark PO received
        await tx.purchaseOrder.update({
          where: { id: po.id },
          data: { status: "Received", receivedAt: runDate, qualityCheck: "Passed" },
        });

        // Create receipt
        const rcptCount = await tx.receipt.count();
        const receiptId = `RCPT/${String(rcptCount + 1).padStart(3, "0")}`;
        const barcodeCount = await tx.barcode.count();

        await tx.receipt.create({
          data: {
            id: receiptId,
            stage,
            poId: po.id,
            soId: po.soId,
            vendorId: po.vendorId,
            skuId: po.skuId,
            quantity: po.quantity,
            date: runDate,
            barcodeStart: stage === "JW" ? barcodeCount + 1 : null,
            barcodeEnd: stage === "JW" ? barcodeCount + po.quantity : null,
          },
        });

        if (stage === "WIP") {
          // Create JW PO from WIP
          const existingJw = await tx.purchaseOrder.findFirst({
            where: { sourceWipPoId: po.id },
          });
          if (!existingJw) {
            const jwCount = await tx.purchaseOrder.count();
            await tx.purchaseOrder.create({
              data: {
                id: `JWOUT/${String(jwCount + 1).padStart(3, "0")}`,
                stage: "JW",
                soId: po.soId,
                skuId: po.skuId,
                quantity: po.quantity,
                vendorId: null,
                poDate: runDate,
                status: "Vendor Pending",
                autoCreated: true,
                sourceWipPoId: po.id,
              },
            });
          }

          await tx.salesOrder.update({
            where: { id: po.soId },
            data: { status: "JW Vendor Selection Pending" },
          });
        } else {
          // JW receive — update SO and stock, generate barcodes
          await tx.salesOrder.update({
            where: { id: po.soId },
            data: { qualityCheck: "Passed", status: "Ready for Dispatch" },
          });

          await tx.sku.update({
            where: { id: po.skuId },
            data: { stock: { increment: po.quantity } },
          });

          // Generate barcodes
          for (let i = 1; i <= po.quantity; i++) {
            const bcCount = await tx.barcode.count();
            const bcId = `BC/${String(bcCount + 1).padStart(4, "0")}`;
            await tx.barcode.create({
              data: {
                id: bcId,
                code: `L2B-${po.skuId}-${String(bcCount + 1).padStart(4, "0")}`,
                receiptId,
                poId: po.id,
                soId: po.soId,
                skuId: po.skuId,
                vendorId: po.vendorId,
                createdAt: runDate,
              },
            });
          }
        }

        // Ledger entry
        const vendor = await tx.vendor.findUnique({ where: { id: po.vendorId } });
        const vendorRate = await tx.vendorSkuRate.findFirst({
          where: { vendorId: po.vendorId, skuId: po.skuId },
        });
        const amount = Math.round((vendorRate?.rate || 0) * po.quantity);
        const lgCount = await tx.ledgerEntry.count();
        await tx.ledgerEntry.create({
          data: {
            id: `LG/${String(lgCount + 1).padStart(3, "0")}`,
            date: runDate,
            type: stage === "WIP" ? "WIP Inward" : "JW Inward",
            ref: receiptId,
            party: vendor?.name || "Vendor",
            amount,
            status: "Recorded",
          },
        });

        return { receiptId, stage };
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
