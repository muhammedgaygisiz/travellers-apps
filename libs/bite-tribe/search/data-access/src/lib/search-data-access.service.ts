import {
  computed,
  inject,
  Injectable,
  resource,
  ResourceLoader,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BiteTribeStoreService, DietaryFilterService } from 'bite-tribe/store';
import { FirebaseFunctions } from '@capacitor-firebase/functions';
import {
  filterByDiet,
  type DietaryFilterSource,
  type PublicUser,
  type SearchBite,
  type SearchCategory,
  type SearchResult,
} from 'model';

const MIN_SEARCH_TEXT_LENGTH = 2;

interface SearchParams {
  searchText: string;
  category: SearchCategory;
  countryCode: string;
}

/** Payload of the callables that search on a free-text term. */
interface SearchTextRequest {
  searchText: string;
}

/** Payload of the country callable, which matches on a picked code instead. */
interface SearchCountryRequest {
  countryCode: string;
}

/** The account behind a result. An anonymised Bite has none. */
const authorOf = (result: SearchResult): string | undefined =>
  result.value.userId;

@Injectable({ providedIn: 'root' })
export class SearchDataAccessService {
  private readonly storeService = inject(BiteTribeStoreService);
  private readonly dietaryFilter = inject(DietaryFilterService);

  readonly dietaryLabels = this.dietaryFilter.labels;
  readonly dietarySettings = this.dietaryFilter.settings;

  private readonly blockedUserIds = toSignal(
    this.storeService.blockedUserIds$,
    { initialValue: [] as string[] },
  );

  readonly searchText = signal('');
  readonly searchCategory = signal<SearchCategory>('user');
  /**
   * Country search is picked, not typed, so it carries its own ISO 3166-1
   * alpha-2 code instead of reusing the free-text term.
   */
  readonly searchCountryCode = signal('');

  // Every call is caught below, so this resource never enters an error state
  // and `results.value()` is safe to read straight from the template — unlike
  // the resources audited in GitHub issue #1232.
  resultsLoader: ResourceLoader<SearchResult[], SearchParams> = async ({
    params,
  }) => {
    if (params.category === 'country') {
      if (!params.countryCode) {
        return [];
      }

      try {
        const result = await FirebaseFunctions.callByName<
          SearchCountryRequest,
          SearchBite[]
        >({
          name: 'searchBitesByCountry',
          data: { countryCode: params.countryCode },
        });
        return result.data.map((value) => ({ category: 'country', value }));
      } catch {
        return [];
      }
    }

    if (params.searchText.length < MIN_SEARCH_TEXT_LENGTH) {
      return [];
    }

    try {
      if (params.category === 'user') {
        const result = await FirebaseFunctions.callByName<
          SearchTextRequest,
          PublicUser[]
        >({
          name: 'searchUsers',
          data: { searchText: params.searchText },
        });
        return result.data.map((value) => ({ category: 'user', value }));
      }

      const result = await FirebaseFunctions.callByName<
        SearchTextRequest,
        SearchBite[]
      >({
        name: 'searchBites',
        data: { searchText: params.searchText },
      });
      return result.data.map((value) => ({ category: 'bite', value }));
    } catch {
      return [];
    }
  };

  readonly results = resource({
    params: () => ({
      searchText: this.searchText().trim(),
      category: this.searchCategory(),
      countryCode: this.searchCountryCode(),
    }),
    loader: this.resultsLoader.bind(this),
    defaultValue: [],
  });

  /**
   * The results without accounts the user blocked, or their Bites (GitHub
   * issue #1609). The callables already leave them out of a new search; this
   * covers a block placed while the results were on screen, which the search
   * box's debounce would otherwise keep showing until the term changes.
   */
  private readonly unblockedResults = computed((): SearchResult[] => {
    const blocked = new Set(this.blockedUserIds());
    const results = this.results.value();

    if (!blocked.size) {
      return results;
    }

    return results.filter((result) => {
      const author = authorOf(result);

      return !author || !blocked.has(author);
    });
  });

  /** The Bites among the results, which the dietary filter judges. */
  private readonly resultBites = computed((): SearchBite[] =>
    this.unblockedResults().flatMap((result) =>
      result.category === 'user' ? [] : [result.value],
    ),
  );

  /**
   * The results as the member's dietary filter shows them (GitHub issue
   * #2200): Bites that do not fit go, people stay - a person is not a dish.
   */
  readonly visibleResults = computed((): SearchResult[] => {
    const results = this.unblockedResults();
    const filter = this.dietaryFilter.active();

    if (!filter) {
      return results;
    }

    const fitting = new Set(
      filterByDiet(
        this.resultBites(),
        filter,
        this.dietaryFilter.restaurants(),
      ),
    );

    return results.filter(
      (result) => result.category === 'user' || fitting.has(result.value),
    );
  });

  constructor() {
    this.dietaryFilter.watch(this.resultBites);
  }

  setDietaryFilterEnabled(enabled: boolean): void {
    this.dietaryFilter.setEnabled(enabled);
  }

  setDietaryFilterSource(source: DietaryFilterSource): void {
    this.dietaryFilter.setSource(source);
  }
}
