/// <reference types="expo/types" />

// Allow Metro to resolve bundled .mp3 assets.
declare module '*.mp3' {
  const asset: number;
  export default asset;
}