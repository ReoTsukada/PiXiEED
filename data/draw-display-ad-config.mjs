/** One compact ordinary display unit inside the existing desktop Draw lane. */
export const drawDisplayAdConfig = Object.freeze({
  enabled: false,
  productionOrigins: Object.freeze(['https://pixieed.jp', 'https://www.pixieed.jp']),
  unit: Object.freeze({
    client: 'ca-pub-9801602250480253',
    slot: '8825932060',
    format: 'display',
    placement: 'fixed',
    verifiedActive: true,
  }),
});

/** One shared top-row unit for the direct Draw, Music and Camera workspace. */
export const toolTopDisplayAdConfig = Object.freeze({
  ...drawDisplayAdConfig,
  enabled: true,
  unit: Object.freeze({ ...drawDisplayAdConfig.unit, placement: 'in-flow-top' }),
});

/** The mobile Draw anchor can be enabled independently of the desktop display lane. */
export const drawMobileAnchorConfig = Object.freeze({
  ...drawDisplayAdConfig,
  enabled: false,
});
