// Foto de uma pessoa: recortada em quadrado e reduzida no navegador, para caber no cadastro.

/** Lado da foto guardada, em pixels (os avatares mostram no máximo 88 px, com folga para telas de alta densidade). */
export const PHOTO_SIZE = 256;

/** Recorta o centro da imagem em quadrado, reduz para `size` px e devolve um JPEG em data URL. */
export async function squarePhoto(file: File, size = PHOTO_SIZE): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Não foi possível ler essa imagem. Tente um JPG ou PNG.");
  }
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível preparar a foto");
  // fundo branco: PNG com transparência não vira preto no JPEG
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}
