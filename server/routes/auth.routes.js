// ── Auth Routes ─────────────────────────────────────────────
const router = require("express").Router();
const { body } = require("express-validator");
const validate = require("../middleware/validate");
const {
  hashPassword,
  verifyPassword,
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  isAccountLocked,
  getLockoutExpiry,
  MAX_FAILED_LOGINS,
} = require("../services/auth.service");

// ── POST /api/auth/login ────────────────────────────────────
router.post(
  "/login",
  [
    body("email").isEmail().normalizeEmail().withMessage("Valid email required."),
    body("password").isLength({ min: 6 }).withMessage("Password must be at least 6 characters."),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { email, password } = req.body;
      const user = await req.prisma.user.findUnique({ where: { email } });

      if (!user) {
        return res.status(401).json({ error: "Invalid email or password." });
      }

      // Check account lockout
      if (isAccountLocked(user)) {
        const minutesLeft = Math.ceil((new Date(user.lockedUntil) - new Date()) / 60000);
        return res.status(423).json({
          error: `Account locked. Try again in ${minutesLeft} minute(s).`,
        });
      }

      // Verify password
      const valid = await verifyPassword(password, user.passwordHash);
      if (!valid) {
        const failedLogins = user.failedLogins + 1;
        const update = { failedLogins };
        if (failedLogins >= MAX_FAILED_LOGINS) {
          update.lockedUntil = getLockoutExpiry();
          update.failedLogins = 0;
        }
        await req.prisma.user.update({ where: { id: user.id }, data: update });
        return res.status(401).json({ error: "Invalid email or password." });
      }

      // Success — reset failed logins, generate tokens
      const accessToken = generateAccessToken(user);
      const refreshToken = generateRefreshToken(user);

      await req.prisma.user.update({
        where: { id: user.id },
        data: { failedLogins: 0, lockedUntil: null, refreshToken },
      });

      // Set refresh token as HttpOnly cookie
      res.cookie("refreshToken", refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        path: "/api/auth",
      });

      res.json({
        accessToken,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// ── POST /api/auth/refresh ──────────────────────────────────
router.post("/refresh", async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken;
    if (!token) {
      return res.status(401).json({ error: "No refresh token." });
    }

    let payload;
    try {
      payload = verifyRefreshToken(token);
    } catch {
      return res.status(401).json({ error: "Invalid refresh token." });
    }

    const user = await req.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.refreshToken !== token) {
      return res.status(401).json({ error: "Token revoked." });
    }

    // Rotate refresh token
    const accessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);

    await req.prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: newRefreshToken },
    });

    res.cookie("refreshToken", newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: "/api/auth",
    });

    res.json({ accessToken });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/auth/logout ───────────────────────────────────
router.post("/logout", async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken;
    if (token) {
      // Invalidate refresh token in DB
      try {
        const payload = verifyRefreshToken(token);
        await req.prisma.user.update({
          where: { id: payload.sub },
          data: { refreshToken: null },
        });
      } catch {
        // Token already invalid, that's fine
      }
    }

    res.clearCookie("refreshToken", { path: "/api/auth" });
    res.json({ message: "Logged out." });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
