import { filterBitesBySearchTerm } from '../filter-bites-by-search-term';

const bites = [
  { id: '1', name: 'Pizza margherita', place: 'Da Michele' },
  { id: '2', name: 'Rösti', place: 'Café Fédéral' },
  { id: '3', name: 'Ramen', place: 'Ichiran' },
];

const ids = (term: string): string[] =>
  filterBitesBySearchTerm(bites, term).map((bite) => bite.id);

describe('filterBitesBySearchTerm', () => {
  it('keeps every Bite for an empty term', () => {
    expect(ids('')).toEqual(['1', '2', '3']);
  });

  it('matches the dish name, ignoring case', () => {
    expect(ids('PIZZA')).toEqual(['1']);
  });

  it('matches the restaurant name', () => {
    expect(ids('ichiran')).toEqual(['3']);
  });

  it('ignores accents on both sides', () => {
    expect(ids('rosti')).toEqual(['2']);
    expect(ids('féderal')).toEqual(['2']);
  });

  it('finds a one-letter typo by fuzzy match', () => {
    expect(ids('ichran')).toEqual(['3']);
  });

  it('finds nothing for a term that matches no Bite', () => {
    expect(ids('burrito')).toEqual([]);
  });

  it('returns a new array rather than the input', () => {
    expect(filterBitesBySearchTerm(bites, '')).not.toBe(bites);
  });
});
