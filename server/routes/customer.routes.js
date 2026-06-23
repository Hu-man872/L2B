// ── Customer Routes ─────────────────────────────────────────
const router = require("express").Router();
const { body } = require("express-validator");
const authenticate = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");

router.use(authenticate);

router.get("/", async (req, res, next) => {
  try {
    const customers = await req.prisma.customer.findMany({ orderBy: { createdAt: "asc" } });
    res.json(customers);
  } catch (err) { next(err); }
});

router.post(
  "/",
  authorize("ADMIN", "OPERATIONS"),
  [
    body("name").trim().notEmpty().withMessage("Name required."),
    body("phone").trim().notEmpty().withMessage("Phone required."),
  ],
  validate,
  async (req, res, next) => {
    try {
      const count = await req.prisma.customer.count();
      const id = `CUST-${String(count + 1).padStart(4, "0")}`;
      const d = req.body;
      const customer = await req.prisma.customer.create({
        data: {
          id,
          number: id,
          type: d.type || "B2C",
          name: d.name,
          phone: d.phone,
          email: d.email || "",
          gst: (d.gst || "").toUpperCase(),
          address: d.address || "",
          city: d.city || "",
          pincode: d.pincode || "",
          state: d.state || "",
        },
      });
      res.status(201).json(customer);
    } catch (err) { next(err); }
  }
);

router.patch("/:id/remove", authorize("ADMIN"), async (req, res, next) => {
  try {
    const customer = await req.prisma.customer.update({
      where: { id: req.params.id },
      data: { status: "Removed", removedAt: new Date() },
    });
    res.json(customer);
  } catch (err) { next(err); }
});

router.patch("/:id/restore", authorize("ADMIN"), async (req, res, next) => {
  try {
    const customer = await req.prisma.customer.update({
      where: { id: req.params.id },
      data: { status: "Active", removedAt: null },
    });
    res.json(customer);
  } catch (err) { next(err); }
});

module.exports = router;
