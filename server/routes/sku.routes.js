// ── SKU Routes ──────────────────────────────────────────────
const router = require("express").Router();
const { body } = require("express-validator");
const authenticate = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");

router.use(authenticate);

router.get("/", async (req, res, next) => {
  try {
    const skus = await req.prisma.sku.findMany({ orderBy: { id: "asc" } });
    res.json(skus);
  } catch (err) { next(err); }
});

router.post(
  "/",
  authorize("ADMIN", "OPERATIONS"),
  [
    body("id").trim().notEmpty().withMessage("SKU code required."),
    body("designName").trim().notEmpty().withMessage("Design name required."),
    body("salePrice").isInt({ min: 0 }).withMessage("Sale price must be non-negative."),
  ],
  validate,
  async (req, res, next) => {
    try {
      const d = req.body;
      const id = d.id.toUpperCase();
      const existing = await req.prisma.sku.findUnique({ where: { id } });
      if (existing) return res.status(409).json({ error: "SKU already exists." });

      const sku = await req.prisma.sku.create({
        data: {
          id,
          designName: d.designName,
          shape: d.shape || "Custom",
          color: d.color || "Custom",
          mrp: d.mrp || d.salePrice,
          salePrice: d.salePrice,
          gstRate: d.gstRate || 12,
          stock: d.stock || 0,
        },
      });
      res.status(201).json(sku);
    } catch (err) { next(err); }
  }
);

module.exports = router;
