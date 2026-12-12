import QRCode from "qrcode";
import { cachedQuery } from "./cache";

/**
 * QR images are deterministic, so keep them in memory instead of rebuilding
 * them on every render (the dashboard used to generate one per registration).
 */
export const getQrDataUrl = (content: string, width: number) =>
  cachedQuery(
    `qr:${width}:${content}`,
    () =>
      QRCode.toDataURL(content, {
        width,
        margin: 2,
        color: { dark: "#fafaf9", light: "#1c1917" },
      }),
    10 * 60_000
  );
