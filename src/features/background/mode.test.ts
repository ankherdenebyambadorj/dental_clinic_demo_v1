import { describe, expect, it } from 'vitest';
import { BG_POSTER, BG_VIDEO, BG_VIDEO_SMALL, backgroundMode } from './mode';

describe('Хөдөлгөөнт дэвсгэр', () => {
  it('өргөн дэлгэц дээр бүтэн видеог тоглуулна', () => {
    expect(backgroundMode({ moving: true, reducedMotion: false, narrow: false })).toEqual({
      kind: 'video',
      src: BG_VIDEO,
      poster: BG_POSTER,
    });
  });

  it('768px-ээс нарийн дэлгэц дээр жижиг видео авна', () => {
    expect(backgroundMode({ moving: true, reducedMotion: false, narrow: true })).toEqual({
      kind: 'video',
      src: BG_VIDEO_SMALL,
      poster: BG_POSTER,
    });
  });

  it('хөдөлгөөн багасгах тохиргоотой үед зөвхөн зураг харуулна', () => {
    expect(backgroundMode({ moving: true, reducedMotion: true, narrow: false })).toEqual({
      kind: 'poster',
      poster: BG_POSTER,
    });
  });

  it('"Хөдөлгөөнтэй дэвсгэр" унтраастай үед зөвхөн зураг харуулна', () => {
    expect(backgroundMode({ moving: false, reducedMotion: false, narrow: true })).toEqual({
      kind: 'poster',
      poster: BG_POSTER,
    });
  });

  it('файлууд харьцангуй замаар, одоогийн домэйноос уншигдана', () => {
    for (const src of [BG_VIDEO, BG_VIDEO_SMALL, BG_POSTER]) expect(src.startsWith('/media/')).toBe(true);
  });

  it('хямд утсан дээр видео тоглуулахгүй, зөвхөн зураг', () => {
    expect(backgroundMode({ moving: true, reducedMotion: false, narrow: true, lowEnd: true })).toEqual({
      kind: 'poster',
      poster: BG_POSTER,
    });
  });
});
