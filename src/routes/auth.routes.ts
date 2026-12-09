
// Protected user profile
router.get(
  "/me",
  authenticateToken,
  async (_req, res) => {
    try {
      const userId = res.locals.user.sub;

      const result = await database.query(
        `SELECT id, full_name, email, role,
                account_status, email_verified, created_at
         FROM users
         WHERE id = $1`,
        [userId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "User account not found"
        });
      }

      return res.status(200).json({
        success: true,
        user: result.rows[0]
      });
    } catch {
      return res.status(500).json({
        success: false,
        message: "Unable to retrieve user profile"
      });
    }
  }
);
