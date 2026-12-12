import { assetUrl, importAsset } from "$lib/assets/library";

// Shared across previews, so switching modes or picks does not re-import images already shown.
const images = new Map<string, Promise<HTMLImageElement>>();

export function loadPreviewImage(path: string) {
  let image = images.get(path);
  if (!image) {
    image = importAsset(path).then(
      (key) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = assetUrl(key);
        }),
    );
    images.set(path, image);
  }
  return image;
}
