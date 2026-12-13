export interface PageRequest {
  page: number;
  limit: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export const skip = ({ page, limit }: PageRequest): number => (page - 1) * limit;
