import { Injectable } from "@nestjs/common";
import sharp from "sharp";
import { getWebpEncodingOptions } from "../config/env";
import { ResizeKernel } from "../templates/template-definition";

export type ImageFormat = "png" | "webp" | "gif";

@Injectable()
export class ImageTransformer {
  async transform(
    png: Buffer,
    format: ImageFormat,
    height: number,
    kernel?: ResizeKernel,
  ): Promise<Buffer> {
    const resized = sharp(png).resize({ height, ...(kernel ? { kernel } : {}) });
    if (format !== "webp") return resized.png().toBuffer();
    const { quality, lossless, compressionLevel } = getWebpEncodingOptions(false);
    return resized
      .webp({ quality, lossless, effort: compressionLevel })
      .toBuffer();
  }
}
