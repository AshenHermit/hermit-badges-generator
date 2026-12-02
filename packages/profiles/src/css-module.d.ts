declare module "*.css" {
  const content: string;
  export default content;
}

declare module "*.css?raw-text" {
  const content: string;
  export default content;
}

declare module "*.mjs" {
  const content: any;
  export const Jimp: any;
  export const Color: any;
  export const PIXI: any;
  export default content;
}
