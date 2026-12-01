// tour.js — the tour's two parts: five stops around Earth, then seven beyond.
import { describe, it, expect } from 'vitest';
import { tourProgress, SHORT_TOUR, TOUR_STOPS } from '../src/tour.js';

describe('tourProgress — what the tour card counts', () => {
  it('has twelve stops, the first five being the short tour', () => {
    expect([TOUR_STOPS, SHORT_TOUR]).toEqual([12, 5]);
  });
  it('counts the short tour as 1–5 of 5', () => {
    expect([0, 1, 2, 3, 4].map((i) => { const p = tourProgress(i); return `${p.n}/${p.of}`; })).toEqual(['1/5', '2/5', '3/5', '4/5', '5/5']);
  });
  it('counts the second part as 1–7 of 7', () => {
    expect([5, 6, 11].map((i) => { const p = tourProgress(i); return `${p.n}/${p.of}`; })).toEqual(['1/7', '2/7', '7/7']);
  });
  it('offers to finish at the fifth stop, and only there', () => {
    expect(Array.from({ length: TOUR_STOPS }, (_, i) => tourProgress(i).endOfShort)).toEqual([false, false, false, false, true, false, false, false, false, false, false, false]);
  });
  it('ends at the twelfth stop, and only there', () => {
    expect(Array.from({ length: TOUR_STOPS }, (_, i) => tourProgress(i).last).lastIndexOf(true)).toBe(11);
    expect(Array.from({ length: TOUR_STOPS }, (_, i) => tourProgress(i).last).filter(Boolean).length).toBe(1);
  });
  it('a tour no longer than the short one has no halfway offer', () => {
    expect(tourProgress(4, 5, 5).endOfShort).toBe(false);
    expect(tourProgress(4, 5, 5).last).toBe(true);
  });
});
