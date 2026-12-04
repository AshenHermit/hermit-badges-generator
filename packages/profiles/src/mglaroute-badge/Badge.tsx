import type { CSSProperties } from 'react';
import { scriptJson, type Values } from '../define-profile.js';
import { manifest } from './manifest.js';
import clientScript from './client-script.ts';
import { EffectPageSetup, EffectStyle } from '../effects/index.js';
import badgeCss from './badge.css';

export type BadgeProps = Values<typeof manifest>;

export default function Badge(props: BadgeProps) {
  const config = scriptJson(
    JSON.stringify({
      borderColor: props.borderColor,
      leftBgColor: props.leftBgColor,
      rightBgColor: props.rightBgColor,
      textColor: props.textColor,
      hueShift: Number(props.hueShift ?? 0) || 0,
    }),
  );

  return (
    <html lang="en" style={{ width: 'fit-content', height: 'fit-content' }}>
      <head>
        <meta charSet="utf-8" />
        <title>MGLARoute frame badge</title>
        <EffectStyle css={badgeCss} />
      </head>
      <body style={{ color: props.textColor }}>
        <script id="badge-config" type="application/json">
          {config}
        </script>
        <EffectPageSetup script={clientScript} />
        <div className="github-badge">
          <div
            className="badge-left-part"
            style={{
              '--frame-data': 'var(--left-frame-data)',
            } as CSSProperties}
          >
            {props.left}
          </div>
          <div
            className="badge-right-part"
            style={{
              '--frame-data': 'var(--right-frame-data)',
            } as CSSProperties}
          >
            {props.right}
          </div>
        </div>
      </body>
    </html>
  );
}
