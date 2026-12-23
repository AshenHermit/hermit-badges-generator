import * as React from 'react';
import { BadgeContentInsert, BadgeFrame, BadgePart } from '../../client/BadgeFrame.js';
import { loadBrowserLibs } from '../../client/browser-libs.js';
import { cropToPngDataUrl, recolorJimp } from '../../client/recolor-image.js';
import { setCssFrameVar } from '../../client/svg-frame.js';
import { markBadgeDone, markBadgeFailed, useBadgeRuntime } from '../../client/use-badge-runtime.js';
import { useBadgeAssets } from '../../client/use-badge-assets.js';
import type { Values } from '../../define-profile.js';
import { PostProcessContainer } from '../../effects/PostProcessContainer.js';
import {
  defaultUniforms,
  jitterFragment,
  jitterUniformGroupName,
  jitterVertex,
} from '../../effects/shaders/jitter-shaders.js';
import { DEFAULT_COLOR, TEXTURES_DIVISION } from './data.js';
import { manifest } from './manifest.js';

export type BadgeProps = Values<typeof manifest>;

export default function Badge(props: BadgeProps) {
  useBadgeRuntime();

  return (
    <>
      <span className="font-probe">x</span>
      {(
        <PostProcessContainer
          vertexShaderText={jitterVertex}
          fragmentShaderText={jitterFragment}
          uniforms={{ ...defaultUniforms }}
          uniformGroupName={jitterUniformGroupName}
          onStarted={markBadgeDone}
          onError={(error) => {
            markBadgeFailed(error);
          }}
        >
          <BadgeFrame>
            <div className='character'>
              <BadgeContentInsert className='text'>{props.text}</BadgeContentInsert>
            </div>
          </BadgeFrame>
        </PostProcessContainer>
      )}
    </>
  );
}
