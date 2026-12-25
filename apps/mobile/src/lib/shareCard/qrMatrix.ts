import QRCode from "qrcode";

export interface QrMatrix {
  size: number;
  modules: boolean[][];
}

/**
 * Generates an offline-safe QR code boolean matrix synchronously.
 * Zero external HTTP requests and zero Web Canvas CORS issues.
 */
export function generateQrMatrix(value: string): QrMatrix {
  const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  const data = qr.modules.data;
  const modules: boolean[][] = [];

  for (let row = 0; row < size; row += 1) {
    const rowModules: boolean[] = [];
    for (let col = 0; col < size; col += 1) {
      rowModules.push(Boolean(data[row * size + col]));
    }
    modules.push(rowModules);
  }

  return { size, modules };
}
