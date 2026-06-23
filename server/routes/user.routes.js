// ── User Management Routes (Admin only) ─────────────────────
const router = require("express").Router();
const { body } = require("express-validator");
const authenticate = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const { hashPassword } = require("../services/auth.service");

// All routes require ADMIN
router.use(authenticate, authorize("ADMIN"));

// ── GET /api/users — List all users ─────────────────────────
router.get("/", async (req, res, next) => {
  try {
    const users = await req.prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
        createdBy: true,
        lockedUntil: true,
      },
      orderBy: { createdAt: "asc" },
    });
    res.json(users);
  } catch (err) {
    next(err);
  }
});

// ── POST /api/users — Create a new user ─────────────────────
router.post(
  "/",
  [
    body("email").isEmail().normalizeEmail().withMessage("Valid email required."),
    body("name").trim().isLength({ min: 1 }).withMessage("Name is required."),
    body("password").isLength({ min: 8 }).withMessage("Password must be at least 8 characters."),
    body("role").isIn(["ADMIN", "OPERATIONS", "FINANCE", "VIEWER"]).withMessage("Invalid role."),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { email, name, password, role } = req.body;

      const existing = await req.prisma.user.findUnique({ where: { email } });
      if (existing) {
        return res.status(409).json({ error: "A user with this email already exists." });
      }

      const passwordHash = await hashPassword(password);
      const user = await req.prisma.user.create({
        data: {
          email,
          name,
          passwordHash,
          role,
          createdBy: req.user.id,
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          createdAt: true,
        },
      });

      res.status(201).json(user);
    } catch (err) {
      next(err);
    }
  }
);

// ── PATCH /api/users/:id — Update user role ─────────────────
router.patch(
  "/:id",
  [body("role").isIn(["ADMIN", "OPERATIONS", "FINANCE", "VIEWER"]).withMessage("Invalid role.")],
  validate,
  async (req, res, next) => {
    try {
      const user = await req.prisma.user.update({
        where: { id: req.params.id },
        data: { role: req.body.role },
        select: { id: true, email: true, name: true, role: true },
      });
      res.json(user);
    } catch (err) {
      next(err);
    }
  }
);

// ── PATCH /api/users/:id/unlock — Unlock locked account ─────
router.patch("/:id/unlock", async (req, res, next) => {
  try {
    const user = await req.prisma.user.update({
      where: { id: req.params.id },
      data: { lockedUntil: null, failedLogins: 0 },
      select: { id: true, email: true, name: true, role: true },
    });
    res.json(user);
  } catch (err) {
    next(err);
  }
});

// ── PATCH /api/users/:id/reset-password ─────────────────────
router.patch(
  "/:id/reset-password",
  [body("password").isLength({ min: 8 }).withMessage("Password must be at least 8 characters.")],
  validate,
  async (req, res, next) => {
    try {
      const passwordHash = await hashPassword(req.body.password);
      await req.prisma.user.update({
        where: { id: req.params.id },
        data: { passwordHash, refreshToken: null },
      });
      res.json({ message: "Password reset successfully." });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
