/** One choice of a filter: the value it keeps and the text it shows. */
export interface Option<T extends string = string> {
  value: T;
  label: string;
}
