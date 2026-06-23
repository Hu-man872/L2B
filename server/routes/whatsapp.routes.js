// ── WhatsApp Outbox Routes ──────────────────────────────────
const router = require("express").Router();
const authenticate = require("../middleware/auth");

router.use(authenticate);

router.get("/", async (req, res, next) => {
  try {
    const messages = await req.prisma.whatsappMessage.findMany({
      orderBy: { createdAt: "desc" },
    });
    res.json(messages);
  } catch (err) { next(err); }
});

module.exports = router;
