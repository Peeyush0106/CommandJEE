const MAX_DATA_URL_LENGTH = 180_000;

export function readProfilePhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) return Promise.reject(new Error("Choose an image file."));
  if (file.size > 10 * 1024 * 1024) return Promise.reject(new Error("Choose an image smaller than 10 MB."));

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the selected image."));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("The selected file is not a supported image."));
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 256;
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("Image processing is unavailable in this browser."));
          return;
        }

        const scale = Math.max(256 / image.width, 256 / image.height);
        const width = image.width * scale;
        const height = image.height * scale;
        context.drawImage(image, (256 - width) / 2, (256 - height) / 2, width, height);
        const photo = canvas.toDataURL("image/jpeg", 0.72);
        if (photo.length > MAX_DATA_URL_LENGTH) {
          reject(new Error("This image is too detailed to save. Choose a smaller image."));
          return;
        }
        resolve(photo);
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
