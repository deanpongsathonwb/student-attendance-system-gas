export function getAppLogoSrc(): string {
  if (typeof document !== 'undefined') {
    const tpl = document.getElementById('app-logo-template');
    const svgSource = tpl?.innerHTML?.trim() ?? '';
    if (svgSource.startsWith('<svg')) {
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgSource)}`;
    }
  }
  return '/favicon.svg';
}
