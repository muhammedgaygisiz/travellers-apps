# bite-tribe/dietary-filter

The dietary filter's chip (GitHub issue #2200), shared by the home feed, search,
the restaurant page and the menu. It owns:

- `DietaryFilterComponent` (`bt-dietary-filter`) - a chip naming the member's
  dietary choices while the filter is on, or saying it is off, and a sheet to
  switch it and to choose whether it reaches what diners report or only what
  restaurants declare.

It holds no data: the choices, the settings and what each restaurant declares
come from `DietaryFilterService` in `bite-tribe/store`, through the page's data
access.

## Running unit tests

Run `nx test bite-tribe/dietary-filter` to execute the unit tests via Jest.
