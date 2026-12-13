import { collection, deleteDoc, getDocs } from "firebase/firestore";
import { deleteObject, ref } from "firebase/storage";
import { db, storage } from "./firebase";

export async function clearProfilePhotoHistory(uid: string) {
  if (!db) throw new Error("Firestore is unavailable.");
  const photos = await getDocs(collection(db, "users", uid, "profilePhotoHistory"));
  for (const photo of photos.docs) {
    const storagePath = photo.data().storagePath;
    if (typeof storagePath === "string" && storagePath) {
      if (!storage) throw new Error("Storage is unavailable to delete saved profile pictures.");
      try {
        await deleteObject(ref(storage, storagePath));
      } catch (error) {
        const code = error && typeof error === "object" && "code" in error ? error.code : "";
        if (code !== "storage/object-not-found") throw error;
      }
    }
    await deleteDoc(photo.ref);
  }
}

export async function clearAboutYouHistory(uid: string) {
  if (!db) throw new Error("Firestore is unavailable.");
  const history = await getDocs(collection(db, "users", uid, "profileHistory"));
  await Promise.all(history.docs.map((entry) => deleteDoc(entry.ref)));
}
