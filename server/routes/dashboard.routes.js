// ── Dashboard Routes ────────────────────────────────────────
const router = require("express").Router();
const authenticate = require("../middleware/auth");

router.use(authenticate);

// ── GET /api/dashboard — Aggregated dashboard data ──────────
router.get("/", async (req, res, next) => {
  try {
    const [
      salesOrders,
      purchaseOrders,
      customers,
      skus,
      vendors,
      receipts,
      barcodes,
      invoices,
      posInvoices,
      payments,
      cancellationRequests,
      ledger,
      whatsappOutbox,
      bufferTransfers,
    ] = await Promise.all([
      req.prisma.salesOrder.findMany({ orderBy: { expectedDeliveryDate: "asc" } }),
      req.prisma.purchaseOrder.findMany({ orderBy: { poDate: "asc" } }),
      req.prisma.customer.findMany(),
      req.prisma.sku.findMany(),
      req.prisma.vendor.findMany({ include: { skuRates: true } }),
      req.prisma.receipt.findMany(),
      req.prisma.barcode.findMany(),
      req.prisma.invoice.findMany(),
      req.prisma.posInvoice.findMany(),
      req.prisma.payment.findMany(),
      req.prisma.cancellationRequest.findMany(),
      req.prisma.ledgerEntry.findMany(),
      req.prisma.whatsappMessage.findMany(),
      req.prisma.bufferTransfer.findMany(),
    ]);

    // Transform vendors to include skuIds and rates like the frontend expects
    const transformedVendors = vendors.map((v) => ({
      ...v,
      skuIds: v.skuRates.map((r) => r.skuId),
      rates: Object.fromEntries(v.skuRates.map((r) => [r.skuId, r.rate])),
      skuRates: undefined,
    }));

    res.json({
      salesOrders,
      purchaseOrders,
      customers,
      skus,
      vendors: transformedVendors,
      receipts,
      barcodes,
      invoices,
      posInvoices,
      payments,
      cancellationRequests,
      ledger,
      whatsappOutbox,
      bufferTransfers,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
