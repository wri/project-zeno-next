/**
 * A column of years: "year", "tree_cover_loss_year", but not a rate per year.
 * Its values are ordinals, so they print with no separators or units.
 */
export const isYearColumn = (key = ""): boolean =>
  /(^|_)year$/i.test(key) && !/per_year$/i.test(key);
