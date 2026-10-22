export type WrappedCardFormat = 'story' | 'square';

export interface WrappedCardLayout {
  height: number;
  kickerY: number;
  coverTop: number;
  coverSize: number;
  headingTop: number;
  headingLineHeight: number;
  headingFontSize: number;
  detailTop: number;
  detailFontSize: number;
  detailLineHeight: number;
  maxDetailLines: number;
  footerTop: number;
}

/** Stable, testable geometry for exported cards; typography remains the app's existing font. */
export function getWrappedCardLayout(format: WrappedCardFormat, headingLineCount: number): WrappedCardLayout {
  const isStory = format === 'story';
  const height = isStory ? 1920 : 1080;
  const coverTop = isStory ? 310 : 210;
  const coverSize = isStory ? 740 : 410;
  const headingTop = coverTop + coverSize + (isStory ? 115 : 30);
  const headingLineHeight = isStory ? 84 : 62;
  const detailTop = headingTop + Math.max(1, headingLineCount) * headingLineHeight + (isStory ? 30 : 18);
  const detailLineHeight = isStory ? 52 : 38;
  const footerTop = height - 110;
  const maxDetailBaseline = height - 235;
  const maxDetailLines = Math.max(1, Math.min(isStory ? 4 : 3, Math.floor((maxDetailBaseline - detailTop) / detailLineHeight) + 1));
  return {
    height,
    kickerY: isStory ? 240 : 190,
    coverTop,
    coverSize,
    headingTop,
    headingLineHeight,
    headingFontSize: isStory ? 74 : 56,
    detailTop,
    detailFontSize: isStory ? 39 : 29,
    detailLineHeight,
    maxDetailLines,
    footerTop,
  };
}
