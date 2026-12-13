"use client";
import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { deleteObject, ref, uploadBytes } from "firebase/storage";
import { doc, setDoc } from "firebase/firestore";
import { db, storage } from "../lib/firebase";
import { friendlyFirebaseError } from "../lib/firebaseErrors";
import { ConfirmDialog, Modal } from "./ui";
import { initials } from "./pages/Profile";

type Props = {
  uid: string;
  name: string;
  photoDataUrl: string;
  photoStoragePath: string;
  size?: "lg" | "xl";
  showHint?: boolean;
  stackActions?: boolean;
  retainPreviousPhoto?: boolean;
  onSave: (photoDataUrl: string, storagePath: string) => void;
};
type Offset = { x: number; y: number };
const VIEW_SIZE = 220;
const OUTPUT_SIZE = 512;
const MAX_PREVIEW_LENGTH = 180_000;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_ZOOM = 3;

function readImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("This file could not be opened as an image."));
    image.src = url;
  });
}

function cropImage(image: HTMLImageElement, zoom: number, offset: Offset): string {
  let size = OUTPUT_SIZE;
  let quality = 0.78;
  for (let attempt = 0; attempt < 24; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image editing isn't available in this browser.");
    const scale = Math.max(size / image.naturalWidth, size / image.naturalHeight) * zoom;
    const outputOffset = size / VIEW_SIZE;
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    context.drawImage(
      image,
      (size - width) / 2 + offset.x * outputOffset,
      (size - height) / 2 + offset.y * outputOffset,
      width,
      height,
    );
    const preview = canvas.toDataURL("image/jpeg", quality);
    if (preview.length <= MAX_PREVIEW_LENGTH) return preview;
    if (quality > 0.43) quality = Math.max(0.42, quality - 0.12);
    else if (size > 160) {
      size = Math.max(160, Math.round(size * 0.75));
      quality = 0.72;
    } else break;
  }
  throw new Error("This image is too detailed to save as a profile picture. Try a smaller picture.");
}

export default function ProfilePhotoEditor({ uid, name, photoDataUrl, photoStoragePath, size = "lg", showHint = true, stackActions = false, retainPreviousPhoto = false, onSave }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragStart = useRef<{ pointerX: number; pointerY: number; offset: Offset } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const baseScale = image ? Math.max(VIEW_SIZE / image.naturalWidth, VIEW_SIZE / image.naturalHeight) : 1;
  const displayedWidth = image ? image.naturalWidth * baseScale * zoom : VIEW_SIZE;
  const displayedHeight = image ? image.naturalHeight * baseScale * zoom : VIEW_SIZE;

  const clearEditor = () => {
    if (sourceUrl.startsWith("blob:")) URL.revokeObjectURL(sourceUrl);
    setFile(null);
    setImage(null);
    setSourceUrl("");
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setConfirmReplace(false);
  };

  const openFile = async (selected: File) => {
    setError("");
    if (!selected.type.startsWith("image/")) {
      setError("Choose an image file.");
      return;
    }
    if (selected.size > MAX_FILE_SIZE) {
      setError("Choose an image smaller than 10 MB.");
      return;
    }
    const url = URL.createObjectURL(selected);
    try {
      const loaded = await readImage(url);
      if (sourceUrl.startsWith("blob:")) URL.revokeObjectURL(sourceUrl);
      setFile(selected);
      setImage(loaded);
      setSourceUrl(url);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    } catch (reason) {
      URL.revokeObjectURL(url);
      setError(reason instanceof Error ? reason.message : "The selected image could not be opened.");
    }
  };

  const save = async () => {
    if (!storage || !file || !image) {
      setError("Choose an image before saving.");
      return;
    }
    setSaving(true);
    setError("");
    let uploadedPath = "";
    try {
      const photoDataUrl = cropImage(image, zoom, offset);
      uploadedPath = `users/${uid}/profile/${crypto.randomUUID()}`;
      await uploadBytes(ref(storage, uploadedPath), file, { contentType: file.type });
      if (retainPreviousPhoto && (photoDataUrl || photoStoragePath)) {
        if (!db) throw new Error("Firestore is unavailable to save profile photo history.");
        await setDoc(doc(db, "users", uid, "profilePhotoHistory", crypto.randomUUID()), {
          storagePath: photoStoragePath,
          photoDataUrl,
          replacedAt: Date.now(),
        });
      } else if (photoStoragePath) {
        try {
          await deleteObject(ref(storage, photoStoragePath));
        } catch {
          onSave(photoDataUrl, uploadedPath);
          setError("Your picture was updated, but the previous original couldn't be removed.");
          clearEditor();
          return;
        }
      }
      onSave(photoDataUrl, uploadedPath);
      clearEditor();
    } catch (reason) {
      if (uploadedPath) {
        try { await deleteObject(ref(storage, uploadedPath)); }
        catch {
          setError("The picture couldn't be saved, and an unused upload may remain in storage. Contact support if this repeats.");
          return;
        }
      }
      setError(friendlyFirebaseError(reason, "We couldn't save the profile picture. Check Firebase Storage setup and try again."));
    } finally { setSaving(false); }
  };

  const saveWithConfirmation = () => {
    if (photoDataUrl || photoStoragePath) setConfirmReplace(true);
    else void save();
  };

  const remove = async () => {
    if (storage && photoStoragePath) {
      try { await deleteObject(ref(storage, photoStoragePath)); }
      catch (reason) {
        setError(friendlyFirebaseError(reason, "We couldn't remove the saved original image. Try again."));
        return;
      }
    }
    onSave("", "");
  };

  const clampOffset = (next: Offset, nextZoom = zoom) => {
    if (!image) return next;
    const scale = baseScale * nextZoom;
    const maxX = Math.max(0, (image.naturalWidth * scale - VIEW_SIZE) / 2);
    const maxY = Math.max(0, (image.naturalHeight * scale - VIEW_SIZE) / 2);
    return { x: Math.max(-maxX, Math.min(maxX, next.x)), y: Math.max(-maxY, Math.min(maxY, next.y)) };
  };

  return (
    <div className={`profile-photo-editor${stackActions ? " stacked-actions" : ""}`}>
      <div className={`avatar ${size}`} aria-hidden>{photoDataUrl ? <img src={photoDataUrl} alt="" /> : initials(name)}</div>
      <div className="profile-photo-actions">
        <input ref={inputRef} className="photo-file-input" type="file" accept="image/*" aria-label="Choose profile picture" onChange={(event) => {
          const selected = event.target.files?.[0];
          if (selected) void openFile(selected);
          event.target.value = "";
        }} />
        <button className="btn sm" type="button" onClick={() => inputRef.current?.click()}><ImagePlus size={14} />{photoDataUrl ? "Change picture" : "Choose picture"}</button>
        {photoDataUrl && <button className="btn sm danger" type="button" onClick={() => setConfirmRemove(true)}><Trash2 size={14} />Remove</button>}
      </div>
      {showHint && <p className="muted small">Choose and crop a picture. The original is stored privately with your account.</p>}
      {error && <p className="auth-message error" role="alert">{error}</p>}

      {image && <Modal title="Crop profile picture" size="sm" onClose={clearEditor} footer={<>
        <button className="btn" disabled={saving} onClick={clearEditor}>Cancel</button>
        <button className="btn primary" disabled={saving} onClick={saveWithConfirmation}>{saving ? "Saving…" : "Save picture"}</button>
      </>}>
        <div
          className="photo-crop-window"
          onPointerDown={(event) => { if (saving) return; dragStart.current = { pointerX: event.clientX, pointerY: event.clientY, offset }; event.currentTarget.setPointerCapture(event.pointerId); }}
          onPointerMove={(event) => {
            if (saving || !dragStart.current) return;
            setOffset(clampOffset({
              x: dragStart.current.offset.x + event.clientX - dragStart.current.pointerX,
              y: dragStart.current.offset.y + event.clientY - dragStart.current.pointerY,
            }));
          }}
          onPointerUp={() => { dragStart.current = null; }}
          onPointerCancel={() => { dragStart.current = null; }}
        >
          <img src={sourceUrl} alt="Crop preview" draggable={false} style={{ width: displayedWidth, height: displayedHeight, transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))` }} />
          <span className="photo-crop-hint">Drag to reposition</span>
        </div>
        <label className="label photo-zoom" htmlFor="photo-zoom">Zoom</label>
        <input id="photo-zoom" type="range" min={1} max={MAX_ZOOM} step={0.01} value={zoom} disabled={saving} onChange={(event) => {
          const nextZoom = Number(event.target.value);
          setZoom(nextZoom);
          setOffset((current) => clampOffset(current, nextZoom));
        }} />
      </Modal>}
      {confirmReplace && <ConfirmDialog title="Replace profile picture?" message="Save this new crop and replace the current original image?" confirmLabel="Replace picture" danger onClose={() => setConfirmReplace(false)} onConfirm={() => void save()} />}
      {confirmRemove && <ConfirmDialog title="Remove profile picture?" message="Remove the current picture and its saved original from your account?" confirmLabel="Remove picture" danger onClose={() => setConfirmRemove(false)} onConfirm={() => void remove()} />}
    </div>
  );
}
