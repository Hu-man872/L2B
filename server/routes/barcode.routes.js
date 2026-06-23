// ── Barcode Routes ──────────────────────────────────────────
const router = require("express").Router();
const authenticate = require("../middleware/auth");

router.use(authenticate);

router.get("/", async (req, res, next) => {
  try {
    const barcodes = await req.prisma.barcode.findMany({ orderBy: { dbCreatedAt: "desc" } });
    res.json(barcodes);
  } catch (err) { next(err); }
});

module.exports = router;
