#!/usr/bin/env tsx
/**
 * Test DynamoDB Query for DataSource
 * Verifies that data stored in DynamoDB can be queried directly
 */

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  ScanCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';

// Set these to your deployment's values (see amplify_outputs.json / the DynamoDB console).
const TABLE_NAME =
  process.env.DATASOURCE_TABLE_NAME ?? 'DataSource-<your-api-id>-NONE';
const REGION = process.env.AWS_REGION ?? 'us-east-1';

// Create DynamoDB client
const client = new DynamoDBClient({ region: REGION });
const docClient = DynamoDBDocumentClient.from(client);

async function testDataSourceQuery() {
  console.log('🔍 Testing DataSource DynamoDB Query...\n');

  try {
    // Scan all DataSources
    const scanCommand = new ScanCommand({
      TableName: TABLE_NAME,
      Limit: 10,
    });

    const response = await docClient.send(scanCommand);
    const dataSources = response.Items || [];

    console.log(`✅ Found ${dataSources.length} data sources\n`);

    // Display each data source
    dataSources.forEach((source, index) => {
      console.log(`📊 Data Source ${index + 1}:`);
      console.log(`   ID: ${source.id}`);
      console.log(`   Company ID: ${source.companyId}`);
      console.log(`   Type: ${source.sourceType}`);
      console.log(`   URL: ${source.url}`);
      console.log(`   Reliability: ${source.reliability}`);
      console.log(`   Last Scraped: ${source.lastScraped}`);
      console.log(`   Created: ${source.createdAt}`);

      // Show content summary
      if (source.content) {
        console.log(
          `   Content Keys: ${Object.keys(source.content).join(', ')}`
        );
      }
      console.log('');
    });

    // Test filtering by sourceType using GSI
    console.log('🔍 Testing query by companyId using GSI...\n');

    const companyId = dataSources[0]?.companyId;
    if (companyId) {
      const queryCommand = new QueryCommand({
        TableName: TABLE_NAME,
        IndexName: 'gsi1',
        KeyConditionExpression: 'gsi1pk = :pk',
        ExpressionAttributeValues: {
          ':pk': `COMPANY#${companyId}`,
        },
      });

      const queryResponse = await docClient.send(queryCommand);
      console.log(
        `✅ Found ${queryResponse.Items?.length || 0} data sources for company ${companyId}\n`
      );

      queryResponse.Items?.forEach((source) => {
        console.log(`   - ${source.sourceType}: ${source.url}`);
      });
    }
  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the test
testDataSourceQuery();
