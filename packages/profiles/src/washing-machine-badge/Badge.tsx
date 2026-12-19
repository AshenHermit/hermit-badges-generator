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
import { DEFAULT_COLOR, DEFAULT_INDICATOR_COLOR  } from './data.js';
import { manifest } from './manifest.js';
import { useCssEffect } from '../client/use-css-effect.ts';

export type BadgeProps = Values<typeof manifest>;

/** Load, recolor and crop the PNG assets used by the badge frame. */
async function loadBadgeAssets(frameColor: string, indicatorColor: string): Promise<string> {
  const { Jimp, Color } = await loadBrowserLibs();

  const frame = await Jimp.read('./washing-machine-badge.png');
  const indicatorOverlay = await Jimp.read('./washing-machine-badge-indicator-overlay.png');

  recolorJimp(frame, DEFAULT_COLOR, frameColor, Color);
  recolorJimp(indicatorOverlay, DEFAULT_INDICATOR_COLOR, indicatorColor, Color);

  setCssFrameVar(
    '--frame-main-data',
    await frame.getBase64('image/png'),
  );
  setCssFrameVar(
    '--indicator-overlay-main-data',
    await indicatorOverlay.getBase64('image/png'),
  );

  return frame.getBase64('image/png');
}

export default function Badge(props: BadgeProps) {
  useBadgeRuntime();
  const assets = useBadgeAssets(() => loadBadgeAssets(props.frameColor, props.indicatorColor));
  const wheelRef = React.useRef<HTMLImageElement>(null);
  const [shaderState, setShaderState] = React.useState(props.jitter == "no" ? true : false)

  if (props.animation == "wheel-spin") {
    useCssEffect({
      targetRef: wheelRef,
      applyInitial: () => { },
      onFrame(timeSeconds, target) {
        target.style = `transform: rotate(${(timeSeconds / 1) * 360}deg);`;
      },
      activeWhile: () => assets.status === 'ready'
    }, [assets]);
  }

  React.useEffect(() => {
    if (assets.status === 'ready' && shaderState) {
      markBadgeDone();
    }
  }, [assets, shaderState]);

  const badgeElement = (
    <BadgeFrame>
      <BadgePart side="main" frameVar='--frame-main-data'>
        <span>{props.text}</span>
      </BadgePart>
      <div className='wheel-container'>
        <img src='./wheel.png' className='wheel' ref={wheelRef}/>
      </div>
      <div className='indicator-part'>
        <BadgePart side="main" frameVar='--indicator-overlay-main-data'>
          <span>{props.text}</span>
        </BadgePart>
      </div>
    </BadgeFrame>
  );

  let element = (<></>);

  if (props.jitter == "no") {
    element = <><span className="font-probe">x</span>{badgeElement}</>
  }
  else if (props.jitter == "yes") {
    element = <>
      <span className="font-probe">x</span>
        <PostProcessContainer
              vertexShaderText={jitterVertex}
              fragmentShaderText={jitterFragment}
              uniforms={{ ...defaultUniforms }}
              uniformGroupName={jitterUniformGroupName}
              onStarted={() => { setShaderState(true) }}
              onError={(error) => {
                markBadgeFailed(error);
              }}
      >
        {badgeElement}
      </PostProcessContainer>
    </>
  }

  return (
    <>
      <span className="font-probe">x</span>
      <PostProcessContainer
            vertexShaderText={jitterVertex}
            fragmentShaderText={jitterFragment}
            uniforms={{ ...defaultUniforms }}
            uniformGroupName={jitterUniformGroupName}
            onStarted={() => { setShaderState(true) }}
            onError={(error) => {
              markBadgeFailed(error);
            }}
    >
      {badgeElement}
    </PostProcessContainer>
    </>
  );
}
