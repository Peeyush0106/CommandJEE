import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { HttpsError, onCall } from "firebase-functions/v2/https";

if (getApps().length === 0) initializeApp({ storageBucket: "jee-command-2027.firebasestorage.app" });

export const deleteUserAccount = onCall({ cors: true }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in with an administrator account.");
  if (request.auth.token.admin !== true) throw new HttpsError("permission-denied", "Administrator access is required.");

  const email = typeof request.data?.email === "string" ? request.data.email.trim() : "";
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError("invalid-argument", "Enter a valid account email address.");
  }

  let target;
  try {
    target = await getAuth().getUserByEmail(email);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "auth/user-not-found") {
      throw new HttpsError("not-found", "No account exists for that email address.");
    }
    throw new HttpsError("internal", "Could not look up the account.");
  }

  try {
    const firestore = getFirestore();
    // Firestore (workspace, history and diagnostics), then every retained file in Storage.
    await firestore.recursiveDelete(firestore.doc(`users/${target.uid}`));
    await getStorage().bucket().deleteFiles({ prefix: `users/${target.uid}/` });
    await getAuth().deleteUser(target.uid);
  } catch {
    throw new HttpsError("internal", "The account could not be fully deleted. Check server logs before retrying.");
  }

  return { deletedEmail: target.email ?? email };
});
