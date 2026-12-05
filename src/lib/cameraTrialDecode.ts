/** The new camera's frame decoder (F17 step 1), kept apart from
 * cameraTrial.ts so @zxing/library still loads only when the camera opens. */

import { BinaryBitmap, HybridBinarizer, RGBLuminanceSource, type Result } from '@zxing/library';
import { centreCrop } from './cameraTrial';

/** A reader that decodes one bitmap: zxing's BrowserMultiFormatReader with
 * the shipped ticket hints, in the app and in the tests. */
export interface BitmapReader {
  decodeBitmap(bitmap: BinaryBitmap): Result;
}

/** One frame through the new camera's decoder: crop by the digital factor,
 * then the same zxing reader and hints the shipped camera uses. Throws
 * zxing's NotFoundException when the frame holds no readable barcode. */
export function decodeLuma(reader: BitmapReader, luma: Uint8ClampedArray, width: number, height: number, factor: number): string {
  const crop = centreCrop(luma, width, height, factor);
  return reader.decodeBitmap(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(crop.data, crop.width, crop.height)))).getText();
}
