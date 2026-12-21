import { Controller, Get, Header, Res } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { RawQuery } from '../templates/raw-query.decorator';
import { GenerationService } from './generation.service';

// Nest 11's ExpressAdapter serializes objects returned from handlers with
// res.json(), which turns a Buffer into {"type":"Buffer","data":[...]}.
// Send the image bytes directly so the response body is the image itself.
type ImageResponse = { setHeader(name: string, value: string): unknown; send(body: Buffer): unknown };

@Controller('v1/generate')
export class GenerationController {
  constructor(private readonly generationService: GenerationService) {}

  @Get('html')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=3600')
  @ApiOperation({
    summary:
      'Get the prepared badge HTML page for iframe embedding. Template-specific query parameters are listed by GET /api/v1/templates/:id',
  })
  @ApiProduces('text/html')
  @ApiResponse({
    status: 200,
    content: { 'text/html': { schema: { type: 'string' } } },
  })
  @ApiResponse({ status: 400, description: 'Invalid query parameters' })
  @ApiQuery({
    name: 'template',
    required: true,
    description: 'Template id (see GET /api/v1/templates)',
    schema: { type: 'string', example: 'mglaroute-badge' },
  })
  @ApiQuery({
    name: 'animation',
    required: false,
    description: 'Animation profile slug (see GET /api/v1/templates/:id)',
    schema: { type: 'string' },
  })
  async html(@RawQuery() query: Record<string, unknown>): Promise<string> {
    return this.generationService.generateHtml(query);
  }

  @Get()
  // Generated images can change when a template/client is fixed. A long
  // browser cache would keep serving the old (possibly broken) bytes for the
  // same URL; `no-cache` keeps ETag revalidation without storing stale output.
  @Header('Cache-Control', 'no-cache')
  @ApiOperation({
    summary:
      'Generate a badge image. Template-specific query parameters are listed by GET /api/v1/templates/:id',
  })
  @ApiProduces('image/png', 'image/webp', 'image/gif')
  @ApiResponse({
    status: 200,
    content: {
      'image/png': { schema: { type: 'string', format: 'binary' } },
      'image/webp': { schema: { type: 'string', format: 'binary' } },
      'image/gif': { schema: { type: 'string', format: 'binary' } },
    },
  })
  @ApiQuery({
    name: 'template',
    required: true,
    description: 'Template id (see GET /api/v1/templates)',
    schema: { type: 'string', example: 'mglaroute-badge' },
  })
  @ApiQuery({ name: 'format', required: false, description: 'Image format', enum: ['png', 'webp', 'gif'] })
  @ApiQuery({
    name: 'animation',
    required: false,
    description: 'Animation profile slug (see GET /api/v1/templates/:id); affects format=gif and format=webp',
    schema: { type: 'string' },
  })
  @ApiQuery({
    name: 'height',
    required: false,
    description: 'Output height in pixels (1-1000)',
    schema: { type: 'integer', default: 60 },
  })
  async generate(
    @RawQuery() query: Record<string, unknown>,
    @Res() res: ImageResponse,
  ): Promise<Buffer> {
    const { image, format } = await this.generationService.generate(query);
    res.setHeader(
      'Content-Type',
      format === 'webp'
        ? 'image/webp'
        : format === 'gif'
          ? 'image/gif'
          : 'image/png',
    );
    res.send(image);
    return image;
  }
}
