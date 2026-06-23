// ── Buffer Match Routes ─────────────────────────────────────
const router = require("express").Router();
const authenticate = require("../middleware/auth");
const authorize = require("../middleware/authorize");

router.use(authenticate);

// ── POST /api/buffer-match ──────────────────────────────────
// Applies a buffer match: transfers stock from confirmed JW POs
// of other SOs to cover a "Vendor Pending" JW PO.
router.post(
  "/",
  authorize("ADMIN", "OPERATIONS"),
  async (req, res, next) => {
    try {
      const { targetPoId, matches } = req.body;
      if (!targetPoId || !Array.isArray(matches) || matches.length === 0) {
        return res.status(400).json({ error: "targetPoId and matches[] are required." });
      }

      const targetPo = await req.prisma.purchaseOrder.findUnique({ where: { id: targetPoId } });
      if (!targetPo || targetPo.status !== "Vendor Pending" || targetPo.stage !== "JW") {
        return res.status(400).json({ error: "Target PO must be a JW PO in Vendor Pending status." });
      }

      const targetSo = await req.prisma.salesOrder.findUnique({ where: { id: targetPo.soId } });
      if (!targetSo) return res.status(404).json({ error: "Target SO not found." });

      const runDate = new Date().toISOString().split("T")[0];

      const result = await req.prisma.$transaction(async (tx) => {
        const transfers = [];
        let remainingTargetQty = targetPo.quantity;

        for (const match of matches) {
          if (remainingTargetQty <= 0) break;

          const sourcePo = await tx.purchaseOrder.findUnique({ where: { id: match.sourcePoId } });
          if (!sourcePo || sourcePo.quantity <= 0) continue;

          const sourceSo = await tx.salesOrder.findUnique({ where: { id: sourcePo.soId } });
          if (!sourceSo) continue;

          const useQty = Math.min(sourcePo.quantity, remainingTargetQty);

          // Generate IDs
          const btCount = await tx.bufferTransfer.count();
          const transferId = `BT/${String(btCount + 1).padStart(3, "0")}`;
          const poCount = await tx.purchaseOrder.count();
          const replacementPoId = `JWOUT/${String(poCount + 1).padStart(3, "0")}`;

          let targetConfirmedPoId = sourcePo.id;

          if (sourcePo.quantity > useQty) {
            // Split: reduce source PO qty, create a new confirmed PO for target
            await tx.purchaseOrder.update({
              where: { id: sourcePo.id },
              data: { quantity: sourcePo.quantity - useQty },
            });

            const newPoCount = await tx.purchaseOrder.count();
            targetConfirmedPoId = `JWOUT/${String(newPoCount + 1).padStart(3, "0")}`;
            await tx.purchaseOrder.create({
              data: {
                id: targetConfirmedPoId,
                stage: "JW",
                soId: targetSo.id,
                skuId: targetPo.skuId,
                quantity: useQty,
                vendorId: sourcePo.vendorId,
                poDate: sourcePo.poDate,
                expectedReadyDate: sourcePo.expectedReadyDate || "",
                status: "Confirmed",
                autoCreated: true,
                whatsappMessageId: sourcePo.whatsappMessageId || "",
                bufferedFromSoId: sourceSo.id,
                splitFromPoId: sourcePo.id,
                bufferTransferId: transferId,
              },
            });
          } else {
            // Full transfer: reassign source PO to target SO
            await tx.purchaseOrder.update({
              where: { id: sourcePo.id },
              data: {
                soId: targetSo.id,
                bufferedFromSoId: sourceSo.id,
                bufferTransferId: transferId,
              },
            });
          }

          // Create replacement PO for the source SO
          await tx.purchaseOrder.create({
            data: {
              id: replacementPoId,
              stage: "JW",
              soId: sourceSo.id,
              skuId: sourcePo.skuId,
              quantity: useQty,
              vendorId: null,
              poDate: runDate,
              expectedReadyDate: "",
              status: "Vendor Pending",
              autoCreated: true,
              bufferReplacementFor: transferId,
              replacesPoId: sourcePo.id,
            },
          });

          // Record the buffer transfer
          await tx.bufferTransfer.create({
            data: {
              id: transferId,
              date: runDate,
              targetSoId: targetSo.id,
              sourceSoId: sourceSo.id,
              sourcePoId: sourcePo.id,
              targetPoId: targetConfirmedPoId,
              replacementPoId,
              skuId: targetPo.skuId,
              quantity: useQty,
            },
          });

          // Ledger entry
          const lgCount = await tx.ledgerEntry.count();
          await tx.ledgerEntry.create({
            data: {
              id: `LG/${String(lgCount + 1).padStart(3, "0")}`,
              date: runDate,
              type: "Buffer Match",
              ref: transferId,
              party: `${sourceSo.id} to ${targetSo.id}`,
              amount: 0,
              status: "Recorded",
            },
          });

          transfers.push({ transferId, sourcePoId: sourcePo.id, useQty });
          remainingTargetQty -= useQty;
        }

        // Update target PO status
        if (remainingTargetQty <= 0) {
          await tx.purchaseOrder.update({
            where: { id: targetPoId },
            data: {
              status: "Covered by Buffer",
              quantity: targetPo.quantity - remainingTargetQty,
              bufferCoveredAt: runDate,
            },
          });
          await tx.salesOrder.update({
            where: { id: targetSo.id },
            data: { status: "JW PO Confirmed" },
          });
        } else {
          await tx.purchaseOrder.update({
            where: { id: targetPoId },
            data: { quantity: remainingTargetQty },
          });
          await tx.salesOrder.update({
            where: { id: targetSo.id },
            data: { status: "Partially Buffer Matched" },
          });
        }

        return { transfers, remainingTargetQty };
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
