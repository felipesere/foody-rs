import { useRef, useState } from "react";
import { toast } from "sonner";
import { useCreateRecipeFromPhotos } from "../../api/v1/recipes.ts";
import { Button } from "../button.tsx";

// As RecipePhotoReader::MAX_WIDTH and MAX_OCR_PIXELS: width rather than the
// longest edge, so a long scrolling screenshot keeps its text size. The pixel
// limit also keeps within iOS Safari's canvas size.
const MAX_WIDTH = 2400;
const MAX_PIXELS = 16_000_000;

/**
 * "From photo": pick or take one or more pictures of a recipe (several pages
 * of one recipe are fine). The server reads the text and creates the recipe,
 * which then opens for checking over.
 */
export function RecipeFromPhoto(props: { onCreated: (id: number) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const create = useCreateRecipeFromPhotos(props.onCreated);
  // Covers shrinking the photos as well as the upload, so a second pick
  // can't start while the first is still being prepared.
  const [busy, setBusy] = useState(false);

  async function upload(files: File[]) {
    if (files.length === 0) return;
    setBusy(true);
    const reading = toast.loading(
      files.length === 1 ? "Reading the photo..." : "Reading the photos...",
    );
    try {
      // One at a time: each decoded phone photo can take ~50MB of memory.
      const photos: Blob[] = [];
      for (const file of files) {
        photos.push(await shrinkPhoto(file));
      }
      const recipe = await create.mutateAsync(photos);
      toast.success(
        `Added "${recipe.name}". Check it over, fix anything, then press Save.`,
        {
          id: reading,
        },
      );
    } catch (error) {
      // The mutation always rejects with a readable Error.
      toast.error((error as Error).message, { id: reading });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        label={busy ? "Reading photo..." : "From Photo"}
        disabled={busy}
        onClick={() => input.current?.click()}
      />
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          // Reset so picking the same photo again still fires a change.
          event.target.value = "";
          void upload(files);
        }}
      />
    </>
  );
}

/**
 * Scales a photo down to MAX_WIDTH and MAX_PIXELS as a JPEG, applying its EXIF rotation so
 * the text is upright. Falls back to the original file when the browser
 * can't decode it (e.g. HEIC outside Safari); the server copes with those.
 */
async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    const ratio = Math.min(
      1,
      MAX_WIDTH / bitmap.width,
      Math.sqrt(MAX_PIXELS / (bitmap.width * bitmap.height)),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * ratio);
    canvas.height = Math.round(bitmap.height * ratio);
    canvas
      .getContext("2d")
      ?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9),
    );
    return blob ?? file;
  } catch {
    return file;
  }
}
