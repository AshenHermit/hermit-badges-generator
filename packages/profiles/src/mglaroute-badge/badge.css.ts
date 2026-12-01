export default `@font-face {
  font-family: "CustomFont";
  src: url("../../fonts/Lipstick-Rage.ttf") format("truetype");
}

body {
  margin: 0;
  color: __textColor__;
  line-height: 1.625;
  font-size: 60px;
}

.github-badge {
  font-family: "CustomFont", sans-serif;
  --panel-face: #808080;
}

.github-badge {
  display: flex;
  width: fit-content;
  box-sizing: border-box;
}

.badge-left-part {
  border-image: var(--frame-data) 66 10 48 53 fill / 66px 10px 48px 53px
    repeat;
  padding: 49px 20px 41px 53px;
}

.badge-right-part {
  border-image: var(--frame-data) 66 53 48 25 fill / 66px 53px 48px 25px
    repeat;
  padding: 49px 68px 41px 35px;
}
`;
