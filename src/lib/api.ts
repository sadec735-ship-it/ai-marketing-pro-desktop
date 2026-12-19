import type { DesktopApi } from '../../shared/types';

declare global {
  interface Window {
    desktopApi?: DesktopApi;
  }
}

export function getDesktopApi(): DesktopApi {
  if (!window.desktopApi) {
    throw new Error('Ứng dụng cần chạy trong môi trường Electron Desktop để sử dụng Desktop API.');
  }
  return window.desktopApi;
}
