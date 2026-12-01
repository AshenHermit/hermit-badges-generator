import type { CSSProperties } from 'react';
import { scriptJson } from '../define-profile.js';
import type { Values } from '../define-profile.js';
import { manifest } from './manifest.js';

export type BadgeProps = Values<typeof manifest>;

export default function Badge(props: BadgeProps) {
  const style = `      @font-face {
        font-family: "CustomFont";
        src: url("../../fonts/Qilka-Bold.otf") format("opentype");
      }

      @font-face {
        font-family: "Lipstick Rage";
        src: url("../../fonts/Qilka-Bold.otf") format("opentype");
      }

      .font-probe {
        font-family: "Lipstick Rage";
        font-size: 1px;
        position: absolute;
        left: -9999px;
        opacity: 0;
      }

      body {
        margin: 0;
        color: ${props.textColor};
        line-height: 1.625;
        font-size: calc(60px/var(--tex-div));
      }

      .github-badge {
        font-family: "CustomFont", sans-serif;
        --panel-face: #808080;

        padding-top: calc(82px/var(--tex-div));
        position: relative;
      }

      .github-badge {
        display: flex;
        width: fit-content;
        box-sizing: border-box;
      }

      .badge-left-part {
        border-image: var(--frame-data) calc(192/var(--tex-div)) calc(16/var(--tex-div)) calc(192/var(--tex-div)) calc(239/var(--tex-div)) fill / calc(192px/var(--tex-div)) calc(16px/var(--tex-div)) calc(192px/var(--tex-div))
          calc(239px/var(--tex-div)) repeat;
        padding: calc(43px/var(--tex-div)) calc(34px/var(--tex-div)) calc(46px/var(--tex-div)) calc(83px/var(--tex-div));
      }

      .badge-right-part {
        border-image: var(--frame-data) calc(192/var(--tex-div)) calc(235/var(--tex-div)) calc(192/var(--tex-div)) calc(30/var(--tex-div)) fill / calc(192px/var(--tex-div)) calc(235px/var(--tex-div)) calc(192px/var(--tex-div))
          calc(30px/var(--tex-div)) repeat;
        padding: calc(43px/var(--tex-div)) calc(83px/var(--tex-div)) calc(46px/var(--tex-div)) calc(34px/var(--tex-div));
      }

      .ears {
        position: absolute;
        z-index: -1;
        height: calc(120px/var(--tex-div));
        left: calc(31px/var(--tex-div));
        top: 0px;
      }`;
  const setupScript = `      window.__jitterReady = false;
      window.__jitterPending = null;
      window.__jitterWaiters = [];
      window.__jitterArmed = false;
      window.__jitterFailed = false;
      window.__jitterInit = null;
      window.__liveBadgeReadyResolve = null;
      window.__liveBadgeReadySettled = false;
      window.__liveBadgeModuleStarted = false;
      window.__liveBadgeReadyPromise = new Promise(function (resolve) {
        window.__liveBadgeReadyResolve = resolve;
      });
      window.__settleLiveBadgeReady = function () {
        if (window.__liveBadgeReadySettled) return;
        window.__liveBadgeReadySettled = true;
        window.__liveBadgeReadyResolve();
      };
      setTimeout(function () {
        if (!window.__liveBadgeModuleStarted) window.__settleLiveBadgeReady();
      }, 3000);
      window.setBadgeTime = function (t, slug, sourceDataUrl) {
        if (slug !== 'jitter') {
          if (window.__jitterReady) window.__jitterApply(t, slug);
          return Promise.resolve();
        }
        if (window.__badgeLivePreview === true) {
          return window.__liveBadgeReadyPromise.then(function () {
            if (typeof window.__liveBadgeRender === "function") {
              window.__liveBadgeRender(t);
            }
          });
        }
        if (sourceDataUrl) window.__jitterSource = sourceDataUrl;
        if (window.__jitterFailed) {
          return Promise.reject(new Error("jitter initialization failed"));
        }
        if (!window.__jitterArmed) {
          window.__jitterArmed = true;
          window.__jitterPending = { t: t, slug: slug };
          if (typeof window.__jitterInit === 'function') window.__jitterInit();
        } else if (window.__jitterReady) {
          window.__jitterApply(t, slug);
          return Promise.resolve();
        } else if (!window.__jitterPending) {
          window.__jitterPending = { t: t, slug: slug };
        }
        return new Promise(function (resolve, reject) {
          window.__jitterWaiters.push({ resolve: resolve, reject: reject });
        });
      };`;
  const jitterScript = `      import { Jimp } from "https://esm.sh/jimp@1.6.0";
      window.__liveBadgeModuleStarted = true;
      const DEFAULT_COLOR = "#7EC17E";

      const TEXTURES_DIVISION = 4;
      document.documentElement.style.setProperty(
        "--tex-div",
        TEXTURES_DIVISION,
      );

      function change_color(image, currentColor, newColor) {
        const current = new Color(currentColor).to("hsl").coords;
        const target = new Color(newColor).to("hsl").coords;

        // Hue difference
        let hue = target[0] - current[0];

        // Кратчайший путь по цветовому кругу
        if (hue > 180) hue -= 360;
        if (hue < -180) hue += 360;

        // Saturation и Lightness difference
        const saturation = target[1] - current[1];
        const lightness = target[2] - current[2];

        // Применяем изменения к изображению
        const operations = [{ apply: "hue", params: [hue] }];

        if (saturation > 0) {
          operations.push({
            apply: "saturate",
            params: [saturation],
          });
        } else if (saturation < 0) {
          operations.push({
            apply: "desaturate",
            params: [-saturation],
          });
        }

        if (lightness > 0) {
          operations.push({
            apply: "lighten",
            params: [lightness],
          });
        } else if (lightness < 0) {
          operations.push({
            apply: "darken",
            params: [-lightness],
          });
        }

        image.color(operations);

        return image;
      }

      const image = await Jimp.read("./garrison-cat-badge-frame.png");
      const ears_image = await Jimp.read("./garrison-cat-badge-ears.png");
      window.ears_image = ears_image;

      change_color(image, DEFAULT_COLOR, ${scriptJson(props.color)});
      change_color(ears_image, DEFAULT_COLOR, ${scriptJson(props.color)});

      async function generate_frame_part_data(var_id, rect) {
        const part = image.clone().crop({
          x: rect.x,
          y: rect.y,
          w: rect.width,
          h: rect.height,
        });

        let frame_data = await part.getBase64("image/png");
        document.documentElement.style.setProperty(
          var_id,
          \`url("\${frame_data}")\`,
        );
      }

      await generate_frame_part_data(\`--left-frame-data\`, {
        x: 0,
        y: 0,
        width: 629 / TEXTURES_DIVISION,
        height: 422 / TEXTURES_DIVISION,
      });
      await generate_frame_part_data(\`--right-frame-data\`, {
        x: 629 / TEXTURES_DIVISION,
        y: 0,
        width: 651 / TEXTURES_DIVISION,
        height: 422 / TEXTURES_DIVISION,
      });

      const ears_data = await ears_image.getBase64("image/png");

      const ears = document.querySelector(".ears");
      ears.src = ears_data;

      let livePreviewPromise;
      let disposeLiveSource = function () {};
      let liveSourceUpdated = null;
      let livePreviewWarned = false;
      function warnLivePreview(error) {
        if (livePreviewWarned) return;
        livePreviewWarned = true;
        console.warn("live badge preview unavailable; showing plain DOM", error);
      }

      async function startLivePreview() {
        if (livePreviewPromise) return livePreviewPromise;
        livePreviewPromise = startLivePreviewOnce();
        return livePreviewPromise;
      }

      async function startLivePreviewOnce() {
        if (
          window.__badgeLivePreview !== true ||
          typeof CanvasRenderingContext2D.prototype.drawElementImage !== 'function'
        ) {
          return;
        }
        const badge = document.querySelector(".github-badge");
        if (!badge) return;

        await document.fonts.ready;
        if (ears.naturalWidth === 0 && typeof ears.decode === "function") {
          await ears.decode();
        }

        const rect = badge.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        const dpr = window.devicePixelRatio || 1;

        const canvas = document.createElement("canvas");
        canvas.setAttribute("content", "drawable");
        canvas.setAttribute("layoutsubtree", "");
        canvas.setAttribute("data-badge-live-source", "");
        canvas.style.display = "block";
        canvas.style.width = \`\${rect.width}px\`;
        canvas.style.height = \`\${rect.height}px\`;
        canvas.width = Math.ceil(rect.width * dpr);
        canvas.height = Math.ceil(rect.height * dpr);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          warnLivePreview(new Error("2D canvas context is unavailable"));
          return;
        }

        let resizeObserver = null;
        let paintFrame = 0;
        let lastPaintTime = -Infinity;
        let lastFrameTime = 0;
        let activeFrames = 0;
        let firstPaintFailures = 0;
        let resolveFirstPaint = null;
        let rejectFirstPaint = null;
        const firstPaint = new Promise(function (resolve, reject) {
          resolveFirstPaint = resolve;
          rejectFirstPaint = reject;
        });

        disposeLiveSource = function () {
          if (paintFrame) {
            cancelAnimationFrame(paintFrame);
            paintFrame = 0;
          }
          if (resizeObserver) {
            resizeObserver.disconnect();
            resizeObserver = null;
          }
          canvas.onpaint = null;
          if (badge.parentNode === canvas && canvas.parentNode) {
            canvas.parentNode.insertBefore(badge, canvas);
          }
          canvas.remove();
          badge.removeAttribute("drawable");
          if (window.__liveBadgeSource === canvas) {
            delete window.__liveBadgeSource;
          }
        };

        badge.parentNode.insertBefore(canvas, badge);
        canvas.appendChild(badge);
        badge.setAttribute("drawable", "");

        canvas.onpaint = () => {
          try {
            ctx.reset();
            ctx.scale(dpr, dpr);
            ctx.drawElementImage(
              badge,
              0,
              0,
              badge.offsetWidth,
              badge.offsetHeight,
            );
            if (resolveFirstPaint) {
              const resolve = resolveFirstPaint;
              resolveFirstPaint = null;
              rejectFirstPaint = null;
              firstPaintFailures = 0;
              resolve();
            }
            if (typeof liveSourceUpdated === "function") liveSourceUpdated();
          } catch (error) {
            if (rejectFirstPaint) {
              // A hidden or inert iframe has no cached paint record. That is
              // transient: keep the source canvas and retry when it is shown.
              const noPaintRecord =
                error &&
                error.name === 'InvalidStateError' &&
                /No cached paint record/.test(error.message || '');
              if (!noPaintRecord) {
                firstPaintFailures += 1;
                if (activeFrames >= 3 && firstPaintFailures >= 6) {
                  const reject = rejectFirstPaint;
                  resolveFirstPaint = null;
                  rejectFirstPaint = null;
                  reject(error);
                }
              }
              return;
            }
            // Keep the last good frame and retry on the next scheduled repaint.
          }
        };

        const resize = (entries) => {
          const entry = entries[0];
          if (!entry) return;
          const ratio = window.devicePixelRatio || 1;
          // contentRect excludes the badge's padding-top. Size the canvas to
          // the full border box so drawElementImage never clips the frame.
          const borderBox = entry.borderBoxSize?.[0];
          const badgeRect = badge.getBoundingClientRect();
          const cssWidth = borderBox ? borderBox.inlineSize : badgeRect.width;
          const cssHeight = borderBox ? borderBox.blockSize : badgeRect.height;
          const width = Math.ceil(cssWidth * ratio);
          const height = Math.ceil(cssHeight * ratio);
          canvas.style.width = \`\${cssWidth}px\`;
          canvas.style.height = \`\${cssHeight}px\`;
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }
        };
        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(badge);

        const schedulePaint = function (now) {
          // An inactive iframe gets a stray frame or none at all and has no
          // cached paint record. Only paint while frames arrive continuously.
          activeFrames =
            lastFrameTime > 0 && now - lastFrameTime < 100 ? activeFrames + 1 : 1;
          lastFrameTime = now;
          if (activeFrames >= 3 && now - lastPaintTime >= 500) {
            lastPaintTime = now;
            canvas.requestPaint();
          }
          paintFrame = requestAnimationFrame(schedulePaint);
        };
        window.__liveBadgeSource = canvas;
        paintFrame = requestAnimationFrame(schedulePaint);
        await firstPaint;
      }

      async function createJitterApp(width, height) {
        const app = new PIXI.Application();
        await app.init({
          width: width,
          height: height,
          backgroundAlpha: 0,
          antialias: true,
          preference: "webgl",
        });
        return app;
      }

      const jitterVertex = \`
        in vec2 aPosition;
        out vec2 vTextureCoord;

        uniform vec4 uInputSize;
        uniform vec4 uOutputFrame;
        uniform vec4 uOutputTexture;

        vec4 filterVertexPosition(void)
        {
            vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
            position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
            position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
            return vec4(position, 0.0, 1.0);
        }

        vec2 filterTextureCoord(void)
        {
            return aPosition * (uOutputFrame.zw * uInputSize.zw);
        }

        void main(void)
        {
            gl_Position = filterVertexPosition();
            vTextureCoord = filterTextureCoord();
        }
      \`;
      const jitterFragment = \`
        precision highp float;
        in vec2 vTextureCoord;
        out vec4 finalColor;

        uniform sampler2D uTexture;
        uniform vec4 uInputSize;
        uniform float uTime;
        uniform float uAmplitude;
        uniform float uNoiseScale;
        uniform float uNoiseSpeed;

        float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
                mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
                u.y
            );
        }

        void main(void) {
            vec2 uv = vTextureCoord;
            vec4 orig = texture(uTexture, uv);
            if (orig.a <= 0.0) discard;

            float t = uTime;
            float nx = noise(uv * uNoiseScale + vec2(t * uNoiseSpeed, 0.0));
            float ny = noise(uv * uNoiseScale + vec2(0.0, t * uNoiseSpeed));
            vec2 randDir = vec2(nx * 2.0 - 1.0, ny * 2.0 - 1.0);
            float len = length(randDir);
            randDir = len > 0.00001 ? randDir / len : vec2(0.0);
            float n = noise(uv * uNoiseScale + vec2(t * uNoiseSpeed));
            float offsetAmount = (n * 2.0 - 1.0) * uAmplitude;
            vec2 uv2 = uv + randDir * offsetAmount * uInputSize.zw;
            finalColor = texture(uTexture, uv2);
        }
      \`;

      function createJitterFilter() {
        return PIXI.Filter.from({
          gl: { vertex: jitterVertex, fragment: jitterFragment },
          resources: {
            jitterUniforms: {
              uTime: { value: 0, type: "f32" },
              uAmplitude: { value: 1.0, type: "f32" },
              uNoiseScale: { value: 20.0, type: "f32" },
              uNoiseSpeed: { value: 20.0, type: "f32" },
            },
          },
        });
      }

      // The badge is rasterized from its own DOM only when the animated profile
      // is requested. Static renders keep the original element and byte output.
      async function initJitter() {
        const badge = document.querySelector(".github-badge");
        const source = new Image();
        await new Promise((resolve, reject) => {
          source.onload = resolve;
          source.onerror = () => reject(new Error("badge source image failed to load"));
          source.src = window.__jitterSource;
        });
        const width = source.naturalWidth;
        const height = source.naturalHeight;
        if (width === 0 || height === 0) {
          throw new Error("badge source image is empty");
        }

        const canvas = document.createElement("canvas");
        canvas.width = width * 2;
        canvas.height = height * 2;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        ctx.getImageData(0, 0, 1, 1);

        const app = await createJitterApp(width, height);
        app.canvas.style.position = "absolute";
        app.canvas.style.left = "0";
        app.canvas.style.top = "0";
        app.canvas.style.width = "100%";
        app.canvas.style.height = "100%";
        app.canvas.style.display = "none";
        badge.appendChild(app.canvas);

        const texture = PIXI.Texture.from(canvas);
        const sprite = new PIXI.Sprite(texture);
        sprite.width = width;
        sprite.height = height;
        app.stage.addChild(sprite);

        const filter = createJitterFilter();
        sprite.filters = [filter];
        const uniforms = filter.resources.jitterUniforms.uniforms;

        window.__jitterApply = function (t, slug) {
          if (slug === "jitter") {
            uniforms.uTime = t / 1000;
            app.render();
            app.canvas.style.display = "block";
            Array.from(badge.children).forEach(function (child) {
              if (child !== app.canvas) child.style.visibility = "hidden";
            });
          } else {
            app.canvas.style.display = "none";
            Array.from(badge.children).forEach(function (child) {
              if (child !== app.canvas) child.style.visibility = "";
            });
          }
        };

        window.__jitterReady = true;
        const pending = window.__jitterPending;
        if (pending) {
          window.__jitterApply(pending.t, pending.slug);
          window.__jitterPending = null;
        }
        window.__jitterWaiters.splice(0).forEach(function (waiter) {
          waiter.resolve();
        });
      }

      async function initLiveJitter() {
        await startLivePreview();
        const source = window.__liveBadgeSource;
        if (!source || !source.parentNode) {
          throw new Error("live badge source canvas is unavailable");
        }

        const rect = source.getBoundingClientRect();
        const width = Math.max(1, Math.round(rect.width));
        const height = Math.max(1, Math.round(rect.height));
        const app = await createJitterApp(width, height);
        app.canvas.setAttribute("data-badge-live-shader", "");
        app.canvas.style.position = "absolute";
        app.canvas.style.left = \`\${rect.left + window.scrollX}px\`;
        app.canvas.style.top = \`\${rect.top + window.scrollY}px\`;
        app.canvas.style.width = \`\${rect.width}px\`;
        app.canvas.style.height = \`\${rect.height}px\`;
        app.canvas.style.display = "block";
        source.parentNode.insertBefore(app.canvas, source.nextSibling);

        const texture = PIXI.Texture.from(source);
        const sprite = new PIXI.Sprite(texture);
        sprite.width = width;
        sprite.height = height;
        app.stage.addChild(sprite);

        const filter = createJitterFilter();
        sprite.filters = [filter];
        const uniforms = filter.resources.jitterUniforms.uniforms;

        const updateTexture = function () {
          if (texture.source && typeof texture.source.update === "function") {
            texture.source.update();
          }
        };
        let lastTime = 0;
        const render = function (t) {
          lastTime = t;
          uniforms.uTime = t / 1000;
          app.render();
        };
        window.__liveBadgeRender = render;
        liveSourceUpdated = function () {
          updateTexture();
          render(lastTime);
        };
        source.style.opacity = "0";
        render(0);

        new ResizeObserver(function (entries) {
          const entry = entries[0];
          if (!entry) return;
          const nextWidth = Math.max(1, Math.round(entry.contentRect.width));
          const nextHeight = Math.max(1, Math.round(entry.contentRect.height));
          app.renderer.resize(nextWidth, nextHeight);
          sprite.width = nextWidth;
          sprite.height = nextHeight;
          app.canvas.style.width = \`\${entry.contentRect.width}px\`;
          app.canvas.style.height = \`\${entry.contentRect.height}px\`;
          render(lastTime);
        }).observe(source);

        window.__jitterReady = true;
      }

      window.__jitterInit = function () {
        initJitter().catch(function (error) {
          console.error("jitter init failed", error);
          window.__jitterPending = null;
          window.__jitterFailed = true;
          window.__jitterWaiters.splice(0).forEach(function (waiter) {
            waiter.reject(new Error("jitter initialization failed"));
          });
        });
      };
      if (window.__jitterArmed) window.__jitterInit();
      if (window.__badgeLivePreview === true) {
        initLiveJitter()
          .then(function () {
            window.__settleLiveBadgeReady();
          })
          .catch(function (error) {
            const shader = document.querySelector("canvas[data-badge-live-shader]");
            if (shader) shader.remove();
            liveSourceUpdated = null;
            disposeLiveSource();
            warnLivePreview(error);
            window.__settleLiveBadgeReady();
          });
      } else {
        startLivePreview().catch(warnLivePreview);
      }`;

  return (
    <html lang="en" style={{ width: 'fit-content', height: 'fit-content' }}>
      <head>
        <meta charSet="utf-8" />
        <title>Hermit frame badge</title>
        <style dangerouslySetInnerHTML={{ __html: style }} />
        <script src="../../lib/color.global.js" />
      </head>
      <body>
        <script dangerouslySetInnerHTML={{ __html: setupScript }} />
        <script src="../../lib/pixi.min.js" />
        <span className="font-probe">x</span>
        <script type="module" dangerouslySetInnerHTML={{ __html: jitterScript }} />
        <div className="github-badge">
          <img className={`ears ears-pos-${props.earsPosition}`} />
          <div
            className="badge-left-part"
            style={{ '--frame-data': 'var(--left-frame-data)' } as CSSProperties}
          >
            <span>{props.left}</span>
          </div>
          <div
            className="badge-right-part"
            style={{ '--frame-data': 'var(--right-frame-data)' } as CSSProperties}
          >
            <span>{props.right}</span>
          </div>
        </div>
      </body>
    </html>
  );
}
