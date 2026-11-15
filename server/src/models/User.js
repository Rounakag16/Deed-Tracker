const mongoose = require("mongoose");

// An authorised user. There is deliberately NO public sign-up route: accounts
// are created by an administrator (scripts/manage-users.js, or the
// ADMIN_USERNAME/ADMIN_PASSWORD bootstrap in server.js). All signed-in users
// share the same workspaces - this is access control, not per-user data.
const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^[a-z0-9._@-]{3,64}$/, "Username must be 3-64 characters: letters, digits, . _ @ -"],
    },
    passwordHash: { type: String, required: true },
    // Brute-force protection: after too many consecutive failures the
    // account is locked until lockUntil (see routes/auth.js).
    failedLogins: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

userSchema.methods.toPublic = function toPublic() {
  return { _id: this._id, username: this.username };
};

module.exports = mongoose.model("User", userSchema);
