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

/**
 * Standard dark-on-light QR for printing and scanning from another phone.
 * Used for hackathon team voting posters.
 */
export const getVotingQrDataUrl = (content: string, width = 360) =>
  cachedQuery(
    `voting-qr:${width}:${content}`,
    () =>
      QRCode.toDataURL(content, {
        width,
        margin: 2,
        errorCorrectionLevel: "M",
        color: { dark: "#0c0a09", light: "#ffffff" },
      }),
    10 * 60_000
  );
