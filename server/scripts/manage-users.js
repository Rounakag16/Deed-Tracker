#!/usr/bin/env node
// Manage authorised DeedTracker users. There is no public sign-up page -
// this script (or the ADMIN_USERNAME/ADMIN_PASSWORD bootstrap) is the only
// way to create accounts. Uses MONGODB_URI from server/.env.
//
//   npm run users -- list
//   npm run users -- add <username>        (prompts for the password)
//   npm run users -- passwd <username>     (prompts; signs that user out everywhere)
//   npm run users -- remove <username>     (deletes the user and their sessions)
//   npm run users -- unlock <username>     (clears a failed-login lockout)
//
// To point it at a hosted database (e.g. Atlas used by Render), run it
// locally with MONGODB_URI set to that connection string.
require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const readline = require("readline");
const mongoose = require("mongoose");
const { connectDB } = require("../src/utils/db");
const User = require("../src/models/User");
const Session = require("../src/models/Session");
const { hashPassword, passwordProblem } = require("../src/utils/password");

function promptHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    // Mask typed characters.
    rl._writeToOutput = (s) => {
      if (s.includes(question)) rl.output.write(s);
      else rl.output.write("*".repeat(s.replace(/[\r\n]/g, "").length ? 1 : 0));
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function askNewPassword() {
  // Non-interactive use (CI, piping): DT_PASSWORD env var.
  if (process.env.DT_PASSWORD) return process.env.DT_PASSWORD;
  const a = await promptHidden("New password: ");
  const b = await promptHidden("Repeat password: ");
  if (a !== b) throw new Error("Passwords do not match");
  return a;
}

async function main() {
  const [cmd, rawName] = process.argv.slice(2);
  const username = (rawName || "").trim().toLowerCase();
  if (!cmd || (cmd !== "list" && !username)) {
    console.log("Usage: npm run users -- <list|add|passwd|remove|unlock> [username]");
    process.exitCode = 1;
    return;
  }
  await connectDB();

  switch (cmd) {
    case "list": {
      const users = await User.find().sort({ username: 1 });
      if (!users.length) console.log("(no users)");
      users.forEach((u) =>
        console.log(
          `${u.username}\tlast sign-in: ${u.lastLoginAt ? u.lastLoginAt.toISOString() : "never"}` +
            (u.lockUntil && u.lockUntil > new Date() ? "\tLOCKED" : "")
        )
      );
      break;
    }
    case "add": {
      if (await User.exists({ username })) throw new Error(`User '${username}' already exists`);
      const password = await askNewPassword();
      const problem = passwordProblem(password);
      if (problem) throw new Error(problem);
      await User.create({ username, passwordHash: await hashPassword(password) });
      console.log(`Created user '${username}'.`);
      break;
    }
    case "passwd": {
      const user = await User.findOne({ username });
      if (!user) throw new Error(`No user '${username}'`);
      const password = await askNewPassword();
      const problem = passwordProblem(password);
      if (problem) throw new Error(problem);
      user.passwordHash = await hashPassword(password);
      user.failedLogins = 0;
      user.lockUntil = null;
      await user.save();
      const { deletedCount } = await Session.deleteMany({ userId: user._id });
      console.log(`Password changed for '${username}'. Signed out ${deletedCount} session(s).`);
      break;
    }
    case "remove": {
      const user = await User.findOneAndDelete({ username });
      if (!user) throw new Error(`No user '${username}'`);
      await Session.deleteMany({ userId: user._id });
      console.log(`Removed user '${username}' and their sessions.`);
      break;
    }
    case "unlock": {
      const res = await User.updateOne({ username }, { $set: { failedLogins: 0, lockUntil: null } });
      if (!res.matchedCount) throw new Error(`No user '${username}'`);
      console.log(`Unlocked '${username}'.`);
      break;
    }
    default:
      throw new Error(`Unknown command '${cmd}'`);
  }
}

main()
  .catch((err) => {
    console.error("Error:", err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
