// ── Vendor Routes ───────────────────────────────────────────
const router = require("express").Router();
const { body } = require("express-validator");
const authenticate = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");

router.use(authenticate);

router.get("/", async (req, res, next) => {
  try {
    const vendors = await req.prisma.vendor.findMany({
      include: { skuRates: true },
      orderBy: { createdAt: "asc" },
    });
    const transformed = vendors.map((v) => ({
      ...v,
      skuIds: v.skuRates.map((r) => r.skuId),
      rates: Object.fromEntries(v.skuRates.map((r) => [r.skuId, r.rate])),
      skuRates: undefined,
    }));
    res.json(transformed);
  } catch (err) { next(err); }
});

router.post(
  "/",
  authorize("ADMIN"),
  [
    body("name").trim().notEmpty().withMessage("Vendor name required."),
    body("phone").trim().notEmpty().withMessage("Phone required."),
    body("leadTimeDays").isInt({ min: 1 }).withMessage("Lead time must be at least 1 day."),
    body("skuIds").isArray({ min: 1 }).withMessage("At least one SKU required."),
  ],
  validate,
  async (req, res, next) => {
    try {
      const d = req.body;
      const count = await req.prisma.vendor.count();
      const id = `VND-${String(count + 1).padStart(3, "0")}`;

      const stageTypes = d.stageTypes || ["WIP"];
      const rates = d.rates || {};

      const vendor = await req.prisma.$transaction(async (tx) => {
        const v = await tx.vendor.create({
          data: {
            id,
            name: d.name,
            phone: d.phone,
            leadTimeDays: d.leadTimeDays,
            gst: (d.gst || "").toUpperCase(),
            pan: (d.pan || "").toUpperCase(),
            tdsRate: d.tdsRate || 0,
            stageTypes,
          },
        });

        for (const skuId of d.skuIds) {
          await tx.vendorSkuRate.create({
            data: { vendorId: id, skuId, rate: rates[skuId] || 0 },
          });
        }

        return v;
      });

      res.status(201).json(vendor);
    } catch (err) { next(err); }
  }
);

module.exports = router;
