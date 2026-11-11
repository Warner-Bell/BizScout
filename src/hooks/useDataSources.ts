import { useState, useEffect } from 'react';
import { generateClient } from 'aws-amplify/api';

const client = generateClient();

export interface DataSource {
  id: string;
  sourceType:
    | 'WEBSITE'
    | 'FINANCIAL'
    | 'NEWS'
    | 'MARKET_RESEARCH'
    | 'REGULATORY_FILING'
    | 'DOMAIN_RECORD'
    | 'PATENT';
  url: string;
  reliability: number;
  lastScraped?: string;
  content?: Record<string, unknown>;
}

/**
 * Hook to fetch data sources for a specific analysis using raw GraphQL
 */
export function useDataSources(analysisId: string | undefined) {
  const [dataSources, setDataSources] = useState<DataSource[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!analysisId) {
      console.log('[useDataSources] No analysisId provided');
      setDataSources([]);
      return;
    }

    const fetchDataSources = async () => {
      try {
        setLoading(true);
        setError(null);

        console.log(
          '[useDataSources] Fetching data sources for analysisId:',
          analysisId
        );

        // Try the GSI query first
        const gsiQuery = /* GraphQL */ `
          query ListDataSourceByAnalysisId($analysisId: ID!) {
            listDataSourceByAnalysisId(analysisId: $analysisId) {
              items {
                id
                analysisId
                companyId
                sourceType
                url
                reliability
                content
                lastScraped
                createdAt
                updatedAt
              }
              nextToken
            }
          }
        `;

        let result = await client.graphql({
          query: gsiQuery,
          variables: { analysisId },
        });

        console.log('[useDataSources] GSI query result:', {
          dataLength:
            ('data' in result &&
              result.data?.listDataSourceByAnalysisId?.items?.length) ||
            0,
          hasNextToken:
            'data' in result &&
            !!result.data?.listDataSourceByAnalysisId?.nextToken,
          errors: 'errors' in result ? result.errors : undefined,
        });

        let items =
          'data' in result
            ? result.data?.listDataSourceByAnalysisId?.items || []
            : [];

        // If GSI query returns nothing, try the standard list with filter
        if (items.length === 0) {
          console.log(
            '[useDataSources] GSI returned 0, trying listDataSources with filter...'
          );

          const listQuery = /* GraphQL */ `
            query ListDataSources($filter: ModelDataSourceFilterInput) {
              listDataSources(filter: $filter, limit: 1000) {
                items {
                  id
                  analysisId
                  companyId
                  sourceType
                  url
                  reliability
                  content
                  lastScraped
                  createdAt
                  updatedAt
                }
                nextToken
              }
            }
          `;

          result = await client.graphql({
            query: listQuery,
            variables: {
              filter: {
                analysisId: {
                  eq: analysisId,
                },
              },
            },
          });

          console.log('[useDataSources] List query result:', {
            dataLength:
              ('data' in result &&
                result.data?.listDataSources?.items?.length) ||
              0,
            errors: 'errors' in result ? result.errors : undefined,
          });

          items =
            'data' in result ? result.data?.listDataSources?.items || [] : [];
        }

        if (items.length > 0) {
          const sources: DataSource[] = items.map(
            (item: Record<string, unknown>) => ({
              id: (item.id as string) || '',
              sourceType: item.sourceType as DataSource['sourceType'],
              url: (item.url as string) || '',
              reliability: (item.reliability as number) || 0,
              lastScraped: (item.lastScraped as string) || undefined,
              content:
                typeof item.content === 'string'
                  ? JSON.parse(item.content)
                  : (item.content as Record<string, unknown>) || undefined,
            })
          );

          console.log(
            '[useDataSources] Successfully mapped',
            sources.length,
            'sources'
          );
          setDataSources(sources);
        } else {
          console.log(
            '[useDataSources] No data sources found for this analysis'
          );
          setDataSources([]);
        }
      } catch (err) {
        console.error('[useDataSources] Failed to fetch data sources:', err);
        setError('Failed to load data sources');
        setDataSources([]);
      } finally {
        setLoading(false);
      }
    };

    fetchDataSources();
  }, [analysisId]);

  return { dataSources, loading, error };
}
