export interface Product {
  id: number | string;
  title: string;
  description: string;
  price: string | number;
  image?: string;
}


export type ProductFilterPayload = {
  page?: number;
  pageSize?: number;
  categoryIds?: number[]; // multiple categories allowed
  brandId?: number[]; // single brand
  // Values chosen in the filter panel, as query parameters
  selected?: [name: string, value: string][];
  sortBy?: string; // "priceLowToHigh" etc.
};
