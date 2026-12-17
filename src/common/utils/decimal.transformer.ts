import { ColumnOptions, ValueTransformer } from 'typeorm';

/**
 * Postgres returns `decimal` columns as strings; this keeps them as numbers
 * in the app and in API responses.
 */
export const decimalTransformer: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) =>
    value === null || value === undefined ? value : Number(value),
};

/** Column options for money / measurement values with 2 decimal places. */
export const decimalColumn = (
  options: Omit<ColumnOptions, 'type' | 'transformer'> = {},
): ColumnOptions => ({
  type: 'decimal',
  precision: 10,
  scale: 2,
  transformer: decimalTransformer,
  ...options,
});
