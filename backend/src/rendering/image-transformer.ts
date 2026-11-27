import { Injectable } from "@nestjs/common";
import sharp from "sharp";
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
    return format === "webp"
      ? resized.webp({ quality: 90 }).toBuffer()
      : resized.png().toBuffer();
  }
}
