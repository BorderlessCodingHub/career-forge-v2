/** A file under `public/` (respects Next `basePath`). */
export function publicAssetPath(path: string): string {
  const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");
  return `${base}/${path}`;
}

/** Public brand kit under `public/brand/`. */
export function brandAssetPath(filename: string): string {
  return publicAssetPath(`brand/${filename.replace(/^\//, "")}`);
}

export const BRAND_LOGO_SVG = "borderless-logo.svg";
export const BRAND_FAVICON = "favicon.ico";
