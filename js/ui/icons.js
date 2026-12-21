export function icon(name, size = 17) {
  return `<svg class="icon" width="${size}" height="${size}" aria-hidden="true"><use href="./assets/icons.svg#i-${name}"/></svg>`;
}
export function mountIcons(root = document) {
  for (const node of root.querySelectorAll('[data-icon]')) {
    node.insertAdjacentHTML('afterbegin', icon(node.dataset.icon, Number(node.dataset.size) || 17));
    delete node.dataset.icon;
  }
}
