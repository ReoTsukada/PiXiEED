const promotions = {
  posts: { href: '/tools/start/draw/', label: '自分のドット絵をつくる', icon: 'draw' },
  events: { href: '/books/', label: 'ドット絵の本と道具を見る', icon: 'shop' },
};

// Keep recommendations in the scrollable list, after the actual results.
export function createMapPanelPromo(doc, content) {
  const { href, label, icon } = promotions[content];
  const card = doc.createElement('aside');
  card.className = 'map-panel-promo';
  card.setAttribute('aria-label', 'PiXiEEDの案内');
  const link = doc.createElement('a');
  link.href = href;
  link.target = '_top';
  const image = doc.createElement('img');
  image.src = `/assets/icons/pixieed/${icon}.svg`;
  image.alt = '';
  const copy = doc.createElement('span');
  const badge = doc.createElement('small');
  badge.textContent = 'PiXiEEDの案内';
  copy.append(badge, doc.createTextNode(label));
  link.append(image, copy);
  card.append(link);
  return card;
}
