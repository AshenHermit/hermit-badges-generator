export default `@font-face {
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
  color: __textColor__;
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
  border-image: var(--frame-data) calc(192/var(--tex-div)) calc(16/var(--tex-div)) calc(192/var(--tex-div)) calc(239/var(--tex-div)) fill / calc(192px/var(--tex-div)) calc(16px/var(--tex-div)) calc(192px/var(--tex-div)) calc(239px/var(--tex-div)) repeat;
  padding: calc(43px/var(--tex-div)) calc(34px/var(--tex-div)) calc(46px/var(--tex-div)) calc(83px/var(--tex-div));
}

.badge-right-part {
  border-image: var(--frame-data) calc(192/var(--tex-div)) calc(235/var(--tex-div)) calc(192/var(--tex-div)) calc(30/var(--tex-div)) fill / calc(192px/var(--tex-div)) calc(235px/var(--tex-div)) calc(192px/var(--tex-div)) calc(30px/var(--tex-div)) repeat;
  padding: calc(43px/var(--tex-div)) calc(83px/var(--tex-div)) calc(46px/var(--tex-div)) calc(34px/var(--tex-div));
}

.ears {
  position: absolute;
  z-index: -1;
  height: calc(120px/var(--tex-div));
  left: calc(31px/var(--tex-div));
  top: 0px;
}
`;
