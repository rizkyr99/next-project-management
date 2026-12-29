import { describe, expect, it } from 'vitest';
import { buildPortfolio, portfolioExtent, type PortfolioProject } from '@/features/timeline/portfolio';

const project = (id: string, name: string, deadline: string | null = null): PortfolioProject => ({
  id,
  name,
  key: id.toUpperCase(),
  deadline,
  status: null,
});

/** Due dates as the app stores date-only ones: noon UTC. */
const due = (day: string) => new Date(`${day}T12:00:00.000Z`);

describe('buildPortfolio', () => {
  it('groups scheduled tasks under their projects, earliest first', () => {
    const groups = buildPortfolio(
      [project('np', 'NeatPost'), project('gc', 'GymCore')],
      [
        { id: 't2', projectId: 'np', done: false, startDate: '2027-01-08', dueDate: due('2027-01-14') },
        { id: 't1', projectId: 'np', done: false, startDate: '2027-01-01', dueDate: due('2027-01-07') },
        { id: 't3', projectId: 'gc', done: false, startDate: '2027-01-15', dueDate: due('2027-01-21') },
      ],
    );
    expect(groups.map((g) => g.project.id)).toEqual(['np', 'gc']);
    expect(groups[0].tasks.map((t) => t.id)).toEqual(['t1', 't2']);
    expect(groups[0].span).toEqual({ start: '2027-01-01', end: '2027-01-14' });
  });

  it('stretches a project to its deadline and orders projects by start', () => {
    const groups = buildPortfolio(
      [project('a', 'Alpha', '2027-03-01'), project('b', 'Beta')],
      [
        { id: 'x', projectId: 'a', done: false, startDate: '2027-02-01', dueDate: null },
        { id: 'y', projectId: 'b', done: true, startDate: null, dueDate: due('2027-01-10') },
      ],
    );
    expect(groups.map((g) => g.project.id)).toEqual(['b', 'a']);
    expect(groups[1].span).toEqual({ start: '2027-02-01', end: '2027-03-01' });
  });

  it('keeps a project with only a deadline, and drops one with nothing to draw', () => {
    const groups = buildPortfolio(
      [project('a', 'Alpha', '2027-02-11'), project('b', 'Beta')],
      [{ id: 'u', projectId: 'b', done: false, startDate: null, dueDate: null }],
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ tasks: [], span: { start: '2027-02-11', end: '2027-02-11' } });
  });

  it('breaks ties by name, and ignores tasks of unknown projects', () => {
    const groups = buildPortfolio(
      [project('z', 'zeta', '2027-01-05'), project('a', 'Alpha', '2027-01-05')],
      [{ id: 'o', projectId: 'other', done: false, startDate: '2027-01-01', dueDate: null }],
    );
    expect(groups.map((g) => g.project.name)).toEqual(['Alpha', 'zeta']);
  });
});

describe('portfolioExtent', () => {
  it('covers tasks and deadlines', () => {
    const groups = buildPortfolio(
      [project('a', 'Alpha', '2027-02-11')],
      [{ id: 't', projectId: 'a', done: false, startDate: '2027-01-01', dueDate: null }],
    );
    expect(portfolioExtent(groups).map((s) => s.id)).toEqual(['t', 'deadline:a']);
  });
});
