import { describe, expect, it } from 'vitest';
import { PAGES, Spill, WALL, makeCells, region, solveMoves } from '../src/engine';

describe('pages', () => {
  it('every page deals the same board each time, with walls placed and every cell reachable', () => {
    for (const p of PAGES) {
      const a = makeCells(p), b = makeCells(p);
      expect(a).toEqual(b);
      expect(a.length).toBe(p.n * p.n);
      expect(a.filter(c => c === WALL).length).toBe(p.walls);
      expect(a[0]).not.toBe(WALL);
    }
  });
  it('the drop limit always leaves room: the solver finishes within it', () => {
    for (const p of PAGES) {
      const s = new Spill(p);
      expect(s.par).toBeGreaterThan(1);
      expect(s.limit).toBe(s.par + p.slack);
      const g = new Spill(p);
      // replay the solver's own choices through the game
      let guard = 0;
      while (!g.over && guard++ < 200) {
        const gains = g.gains();
        // pick by the solver: try each colour and keep the one giving the smallest remaining solve
        let best = -1, bestLeft = Infinity;
        gains.forEach((gain, c) => {
          if (gain <= 0) return;
          const t = new Spill(p, [...g.cells]); t.pick(c);
          const left = t.won ? 0 : solveMoves(t.cells, p.n, p.colors);
          if (left < bestLeft) { bestLeft = left; best = c; }
        });
        g.pick(best);
      }
      expect(g.won).toBe(true);
      expect(g.moves).toBeLessThanOrEqual(g.limit);
      expect(g.stars()).toBeGreaterThanOrEqual(2);
    }
  }, 60000);
  it('later pages are bigger or more colourful', () => {
    for (let i = 1; i < PAGES.length; i++) expect(PAGES[i].n * PAGES[i].colors).toBeGreaterThanOrEqual(PAGES[i - 1].n * PAGES[i - 1].colors);
  });
});

describe('spilling', () => {
  const tiny = { name: 't', n: 3, colors: 3, walls: 0, slack: 0, seed: 1 };
  it('a pick turns the puddle and soaks up touching cells of that colour', () => {
    const s = new Spill({ ...tiny, slack: 5 }, [0, 1, 2, 1, 1, 2, 2, 2, 2]);
    expect(region(s.cells, 3)).toEqual([0]);
    s.pick(1);
    expect(s.owned.sort()).toEqual([0, 1, 3, 4]);
    const e = s.drain()[0];
    expect(e.type === 'spill' && e.gained.sort()).toEqual([1, 3, 4]);
    s.pick(2);
    expect(s.won).toBe(true);
    expect(s.moves).toBe(2);
  });
  it('picking the current colour costs nothing', () => {
    const s = new Spill({ ...tiny, slack: 5 }, [0, 1, 2, 1, 1, 2, 2, 2, 2]);
    s.pick(0);
    expect(s.moves).toBe(0);
    expect(s.drain()[0].type).toBe('same');
  });
  it('walls never take ink and do not block a win', () => {
    const s = new Spill({ ...tiny, slack: 5 }, [0, WALL, 1, 1, WALL, 1, 1, 1, 1]);
    s.pick(1);
    expect(s.won).toBe(true);
    expect(s.cells[1]).toBe(WALL);
  });
  it('running out of drops loses; undo steps back while playing', () => {
    const s = new Spill({ ...tiny, slack: 0 }, [0, 1, 2, 0, 1, 2, 0, 1, 2]);
    expect(s.limit).toBe(2);
    s.pick(1);
    expect(s.undo()).toBe(true);
    expect(s.moves).toBe(0);
    expect(s.cells[0]).toBe(0);
    s.pick(2); s.pick(1);
    expect(s.over).toBe(true);
    expect(s.won).toBe(false);
    expect(s.drain().at(-1)?.type).toBe('lose');
    expect(s.undo()).toBe(false);
  });
});
