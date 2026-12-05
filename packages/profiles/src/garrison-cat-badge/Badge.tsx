import type { CSSProperties } from 'react';
import { scriptJson, type Values } from '../define-profile.js';
import { manifest } from './manifest.js';
import clientScript from './client-script.ts';
import { EffectPageSetup, EffectStyle, PostProcessContainer } from '../effects/index.js';
import { jitterVertex, jitterFragment, jitterUniformGroupName, defaultUniforms } from '../effects/shaders/jitter-shaders.ts';
import badgeCss from './badge.css';

export type BadgeProps = Values<typeof manifest>;

export default function Badge(props: BadgeProps) {
  const config = scriptJson(
    JSON.stringify({
      color: props.color,
      textColor: props.textColor,
      earsPosition: props.earsPosition,
    }),
  );

  return (
    <html lang="en" style={{ width: 'fit-content', height: 'fit-content' }}>
      <head>
        <meta charSet="utf-8" />
        <title>Hermit frame badge</title>
        <EffectStyle css={badgeCss} />
      </head>
      <body style={{ color: props.textColor }}>
        <span className="font-probe">x</span>
        <script id="badge-config" type="application/json">
          {config}
        </script>
        <EffectPageSetup script={clientScript} />
        <PostProcessContainer
          vertexShaderText={jitterVertex}
          fragmentShaderText={jitterFragment}
          uniforms={{ ...defaultUniforms }}
          uniformGroupName={jitterUniformGroupName}
        >
          <div className="github-badge">
            <img className="ears" />
            <div
              className="badge-left-part"
              style={{
                '--frame-data': 'var(--left-frame-data)',
              } as CSSProperties}
            >
              <span>{props.left}</span>
            </div>
            <div
              className="badge-right-part"
              style={{
                '--frame-data': 'var(--right-frame-data)',
              } as CSSProperties}
            >
              <span>{props.right}</span>
            </div>
          </div>
        </PostProcessContainer>
      </body>
    </html>
  );
}
