import { describe, expect, it } from 'vitest';
import { branchAt, distanceM } from './geofence';

const point = { branchId: 'b1', latitude: 47.9, longitude: 106.9, radiusM: 100 };

describe('Ирцийн байршлын зай', () => {
  it('өргөргийн 0.001 градус ойролцоогоор 111 метр', () => {
    expect(Math.round(distanceM(point, { latitude: 47.901, longitude: 106.9 }))).toBe(111);
    expect(distanceM(point, point)).toBe(0);
  });

  it('радиус дотор бол салбарыг, гадна бол null буцаана', () => {
    expect(branchAt({ latitude: 47.9008, longitude: 106.9, accuracy: 20 }, [point])).toBe('b1');
    expect(branchAt({ latitude: 47.9012, longitude: 106.9, accuracy: 20 }, [point])).toBeNull();
    expect(branchAt({ latitude: 47.9, longitude: 106.9, accuracy: 5 }, [])).toBeNull();
  });

  it('хоёр салбарын радиус давхцвал ойрыг нь сонгоно', () => {
    const near = { ...point, branchId: 'b2', latitude: 47.9004 };
    expect(branchAt({ latitude: 47.9005, longitude: 106.9, accuracy: 5 }, [point, near])).toBe('b2');
  });
});
