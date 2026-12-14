import { describe, expect, it } from 'vitest';
import { isPagePath } from './spa';

describe('Хуудас ба файлын хаяг (production)', () => {
  it('хуудасны хаягт index.html өгнө', () => {
    for (const path of ['/', '/dentists', '/book', '/app', '/app/treatment', '/doctor', '/staff', '/nope']) {
      expect(isPagePath(path), path).toBe(true);
    }
  });

  it('байхгүй файл (зураг, JS, видео) болон API-д index.html өгөхгүй: 404 харагдана', () => {
    for (const path of ['/media/site/none.jpg', '/assets/index-x.js', '/favicon.ico', '/api/nope', '/api']) {
      expect(isPagePath(path), path).toBe(false);
    }
  });
});
