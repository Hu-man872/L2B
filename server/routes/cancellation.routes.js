// ── Cancellation Routes ─────────────────────────────────────
const router = require("express").Router();
const { body } = require("express-validator");
const authenticate = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");

router.use(authenticate);

router.get("/", async (req, res, next) => {
  try {
    const requests = await req.prisma.cancellationRequest.findMany({
      orderBy: { createdAt: "desc" },
    });
    res.json(requests);
  } catch (err) { next(err); }
});

router.post(
  "/",
  authorize("ADMIN", "OPERATIONS"),
  [
    body("soId").trim().notEmpty().withMessage("SO ID required."),
    body("type").trim().notEmpty().withMessage("Request type required."),
    body("decision").trim().notEmpty().withMessage("Decision required."),
    body("reason").trim().notEmpty().withMessage("Reason required."),
  ],
  validate,
  async (req, res, next) => {
    try {
      const d = req.body;
      const count = await req.prisma.cancellationRequest.count();
      const id = `CR/${String(count + 1).padStart(3, "0")}`;
      const runDate = new Date().toISOString().split("T")[0];

      const result = await req.prisma.$transaction(async (tx) => {
        const request = await tx.cancellationRequest.create({
          data: {
            id,
            soId: d.soId,
            date: runDate,
            type: d.type,
            decision: d.decision,
            reason: d.reason,
            remark: d.remark || "",
            status: "Approval Pending",
            approver: "Ayushi",
          },
        });

        await tx.salesOrder.update({
          where: { id: d.soId },
          data: { status: "Approval Pending" },
        });

        return request;
      });

      res.status(201).json(result);
    } catch (err) { next(err); }
  }
);

router.patch(
  "/:id/approve",
  authorize("ADMIN"),
  async (req, res, next) => {
    try {
      const request = await req.prisma.cancellationRequest.findUnique({
        where: { id: req.params.id },
      });
      if (!request) return res.status(404).json({ error: "Request not found." });
      if (request.status !== "Approval Pending") {
        return res.status(400).json({ error: "Request is not pending approval." });
      }

      const runDate = new Date().toISOString().split("T")[0];

      const result = await req.prisma.$transaction(async (tx) => {
        await tx.cancellationRequest.update({
          where: { id: request.id },
          data: {
            status: "Approved",
            approvedBy: req.user.name,
            approvedAt: runDate,
          },
        });

        if (request.decision === "Cancelled") {
          const newStatus = request.type === "Request for Return" ? "Returned" : "Cancelled";
          await tx.salesOrder.update({
            where: { id: request.soId },
            data: { status: newStatus, deliveryStatus: newStatus },
          });

          // Cancel pending POs
          await tx.purchaseOrder.updateMany({
            where: { soId: request.soId, status: "Vendor Pending" },
            data: { status: "Cancelled" },
          });

          // Credit note ledger
          const so = await tx.salesOrder.findUnique({ where: { id: request.soId } });
          const lgCount = await tx.ledgerEntry.count();
          const cnCount = await tx.ledgerEntry.count({ where: { type: "Credit Note" } });
          await tx.ledgerEntry.create({
            data: {
              id: `LG/${String(lgCount + 1).padStart(3, "0")}`,
              date: runDate,
              type: "Credit Note",
              ref: `CN/${String(cnCount + 1).padStart(3, "0")}`,
              party: so?.customerName || "Customer",
              amount: so?.advanceAmount || 0,
              status: "Issued",
            },
          });
        }

        if (request.decision === "Okay for Dispatch") {
          await tx.salesOrder.update({
            where: { id: request.soId },
            data: { status: "PO Confirmed" },
          });
        }

        return { id: request.id, status: "Approved" };
      });

      res.json(result);
    } catch (err) { next(err); }
  }
);

module.exports = router;
