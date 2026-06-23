// ── Payment Routes ──────────────────────────────────────────
const router = require("express").Router();
const authenticate = require("../middleware/auth");
const authorize = require("../middleware/authorize");

router.use(authenticate);

router.get("/", async (req, res, next) => {
  try {
    const payments = await req.prisma.payment.findMany({ orderBy: { createdAt: "desc" } });
    res.json(payments);
  } catch (err) { next(err); }
});

router.post(
  "/:ledgerId/pay",
  authorize("ADMIN", "FINANCE"),
  async (req, res, next) => {
    try {
      const payable = await req.prisma.ledgerEntry.findFirst({
        where: { id: req.params.ledgerId, type: "PO Payable", status: "Open" },
      });
      if (!payable) return res.status(404).json({ error: "Payable ledger entry not found or already paid." });

      const mode = req.body.mode || "Bank Transfer";
      const amount = Math.round(payable.amount || 0);
      const runDate = new Date().toISOString().split("T")[0];

      const result = await req.prisma.$transaction(async (tx) => {
        const payCount = await tx.payment.count();
        const payId = `PAY/${String(payCount + 1).padStart(3, "0")}`;
        const txnId = `VND-${payId.replace(/\W+/g, "")}`;

        const payment = await tx.payment.create({
          data: {
            id: payId,
            date: runDate,
            type: "Vendor Payment",
            ref: payable.ref,
            party: payable.party,
            mode,
            transactionId: txnId,
            amount,
          },
        });

        await tx.ledgerEntry.update({
          where: { id: payable.id },
          data: { status: "Paid", paidAt: runDate },
        });

        const lgCount = await tx.ledgerEntry.count();
        await tx.ledgerEntry.create({
          data: {
            id: `LG/${String(lgCount + 1).padStart(3, "0")}`,
            date: runDate,
            type: "Vendor Payment",
            ref: payable.ref,
            party: payable.party,
            amount,
            status: "Recorded",
          },
        });

        return payment;
      });

      res.status(201).json(result);
    } catch (err) { next(err); }
  }
);

module.exports = router;
