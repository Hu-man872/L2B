// ── Ledger Routes ───────────────────────────────────────────
const router = require("express").Router();
const authenticate = require("../middleware/auth");

router.use(authenticate);

router.get("/", async (req, res, next) => {
  try {
    const entries = await req.prisma.ledgerEntry.findMany({ orderBy: { createdAt: "desc" } });
    res.json(entries);
  } catch (err) { next(err); }
});

module.exports = router;
