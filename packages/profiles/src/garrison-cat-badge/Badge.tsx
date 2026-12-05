import * as React from 'react';
import { BadgeFrame, BadgePart } from '../client/BadgeFrame.js';
import { loadBrowserLibs } from '../client/browser-libs.js';
import { cropToPngDataUrl, recolorJimp } from '../client/recolor-image.js';
import { setCssFrameVar } from '../client/svg-frame.js';
import { markBadgeDone, markBadgeFailed, useBadgeRuntime } from '../client/use-badge-runtime.js';
import { useBadgeAssets } from '../client/use-badge-assets.js';
import type { Values } from '../define-profile.js';
import { PostProcessContainer } from '../effects/PostProcessContainer.js';
import {
  defaultUniforms,
  jitterFragment,
  jitterUniformGroupName,
  jitterVertex,
} from '../effects/shaders/jitter-shaders.js';
import { DEFAULT_COLOR, FRAME_RECTS, TEXTURES_DIVISION } from './data.js';
import { manifest } from './manifest.js';

export type BadgeProps = Values<typeof manifest>;

type LegacyJitterWindow = Window & {
  __jitterReady?: boolean;
  __jitterFailed?: boolean;
};

/** Load, recolor and crop the PNG assets used by the badge frame. */
async function loadBadgeAssets(color: string): Promise<string> {
  const { Jimp, Color } = await loadBrowserLibs();

  document.documentElement.style.setProperty('--tex-div', String(TEXTURES_DIVISION));

  const frame = await Jimp.read('./garrison-cat-badge-frame.png');
  const ears = await Jimp.read('./garrison-cat-badge-ears.png');

  recolorJimp(frame, DEFAULT_COLOR, color, Color);
  recolorJimp(ears, DEFAULT_COLOR, color, Color);

  setCssFrameVar(
    '--left-frame-data',
    await cropToPngDataUrl(frame, FRAME_RECTS.left),
  );
  setCssFrameVar(
    '--right-frame-data',
    await cropToPngDataUrl(frame, FRAME_RECTS.right),
  );

  return ears.getBase64('image/png');
}

export default function Badge(props: BadgeProps) {
  useBadgeRuntime();
  const assets = useBadgeAssets(() => loadBadgeAssets(props.color));

  return (
    <>
      <span className="font-probe">x</span>
      {assets.status === 'ready' && assets.data !== null && (
        <PostProcessContainer
          vertexShaderText={jitterVertex}
          fragmentShaderText={jitterFragment}
          uniforms={{ ...defaultUniforms }}
          uniformGroupName={jitterUniformGroupName}
          onStarted={markBadgeDone}
          onReady={() => {
            (window as LegacyJitterWindow).__jitterReady = true;
          }}
          onError={(error) => {
            (window as LegacyJitterWindow).__jitterFailed = true;
            markBadgeFailed(error);
          }}
        >
          <BadgeFrame>
            <img
              className={`ears ears-pos-${props.earsPosition}`}
              src={assets.data}
              alt=""
            />
            <BadgePart side="left" frameVar="--left-frame-data">
              <span>{props.left}</span>
            </BadgePart>
            <BadgePart side="right" frameVar="--right-frame-data">
              <span>{props.right}</span>
            </BadgePart>
          </BadgeFrame>
        </PostProcessContainer>
      )}
    </>
  );
}
