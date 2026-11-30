# bite-sequence

An ordered choice of Bites: the chosen Bites in order, each with move up, move
down and remove, and a search below whose results are added one at a time.

Shared by the admin app's city landing pages and the Bite Creator app's
BiteTrails, which pick Bites and order them the same way (issue #2330). The
host owns the list, the search and the order; the component only shows them and
emits `addBite`, `removeBite`, `moveBite`, and either `searchSubmit` (default)
or `termChange` (with `live`).

Its labels are the `bite-sequence-*` keys, which every app that uses it carries
in its catalogue.
