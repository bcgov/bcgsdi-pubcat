export interface Series {
  series_guid: string;
  title: string;
  series_category: SeriesCategory | null;
}

export interface SeriesCategory {
  series_category_guid: string;
  title: string;
}
