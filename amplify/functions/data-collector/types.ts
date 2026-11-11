/**
 * Shared types for the data-collector and its source connectors.
 */

export type SourceType =
  | 'WEBSITE'
  | 'FINANCIAL'
  | 'NEWS'
  | 'MARKET_RESEARCH'
  | 'REGULATORY_FILING'
  | 'DOMAIN_RECORD'
  | 'PATENT';

/**
 * A single collected data source, as produced by any connector and stored
 * (after JSON-serializing `content`) in the DataSource table.
 */
export interface CollectedDataSource {
  sourceType: SourceType;
  content: Record<string, unknown>;
  reliability: number;
  url: string;
  timestamp: string;
}
