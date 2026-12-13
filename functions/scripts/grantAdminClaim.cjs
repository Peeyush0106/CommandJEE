const { applicationDefault, initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

const projectId = "jee-command-2027";
const email = process.argv[2]?.trim();
if (!email) {
  console.error("Usage: node functions/scripts/grantAdminClaim.cjs admin@example.com");
  process.exitCode = 1;
} else {
  initializeApp({ credential: applicationDefault(), projectId });
  getAuth().getUserByEmail(email)
    .then(async (user) => {
      if (!user.emailVerified) throw new Error("Verify this administrator account's email first.");
      await getAuth().setCustomUserClaims(user.uid, { ...user.customClaims, admin: true });
      console.log(`Administrator access granted to ${user.email}. Sign out and back in to refresh the ID token.`);
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : "Could not grant administrator access.");
      process.exitCode = 1;
    });
}
