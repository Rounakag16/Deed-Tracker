const User = require("../models/User");
const { hashPassword, passwordProblem } = require("./password");

// First-run account creation for hosts without a shell (e.g. Render's free
// tier): if ADMIN_USERNAME and ADMIN_PASSWORD are set and that user doesn't
// exist yet, create it. An existing user is never modified - change
// passwords with scripts/manage-users.js. Remove ADMIN_PASSWORD from the
// environment once the account exists.
async function bootstrapAdmin() {
  const username = (process.env.ADMIN_USERNAME || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";
  if (!username || !password) {
    const count = await User.estimatedDocumentCount();
    if (count === 0) {
      console.warn(
        "No users exist yet - nobody can sign in. Set ADMIN_USERNAME/ADMIN_PASSWORD " +
          "or run: npm run users -- add <username>"
      );
    }
    return;
  }
  if (await User.exists({ username })) return;
  const problem = passwordProblem(password);
  if (problem) {
    console.error(`ADMIN_PASSWORD rejected: ${problem}. Admin user not created.`);
    return;
  }
  await User.create({ username, passwordHash: await hashPassword(password) });
  console.log(`Created user '${username}' from ADMIN_USERNAME/ADMIN_PASSWORD. You can now remove ADMIN_PASSWORD.`);
}

module.exports = { bootstrapAdmin };
