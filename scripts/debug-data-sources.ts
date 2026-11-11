/**
 * Debug script to check DataSource records in DynamoDB
 * Run with: npx tsx scripts/debug-data-sources.ts <analysisId>
 */

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand } from '@aws-sdk/lib-dynamodb';

const client = new DynamoDBClient({ region: 'us-east-1' });
const docClient = DynamoDBDocumentClient.from(client);

async function debugDataSources(analysisId?: string) {
  const tableName = process.env.DATASOURCE_TABLE_NAME || 'DataSource';

  console.log('=== DataSource Debug Tool ===');
  console.log(`Table: ${tableName}`);
  console.log(`Analysis ID: ${analysisId || 'ALL'}`);
  console.log('');

  try {
    if (analysisId) {
      // Query specific analysis
      console.log(`Querying for analysisId: ${analysisId}`);
      const result = await docClient.send(
        new ScanCommand({
          TableName: tableName,
          FilterExpression: 'analysisId = :aid',
          ExpressionAttributeValues: {
            ':aid': analysisId,
          },
        })
      );

      console.log(`Found ${result.Items?.length || 0} records`);

      if (result.Items && result.Items.length > 0) {
        result.Items.forEach((item, idx) => {
          console.log(`\n--- Record ${idx + 1} ---`);
          console.log(`ID: ${item.id}`);
          console.log(`Analysis ID: ${item.analysisId}`);
          console.log(`Company ID: ${item.companyId}`);
          console.log(`Source Type: ${item.sourceType}`);
          console.log(`URL: ${item.url}`);
          console.log(`Reliability: ${item.reliability}`);
          console.log(`Content Type: ${typeof item.content}`);
          console.log(`Content Length: ${item.content?.length || 0} chars`);
          console.log(`Last Scraped: ${item.lastScraped}`);
        });
      } else {
        console.log('\n❌ No records found for this analysisId');
        console.log('Possible issues:');
        console.log('  1. Data collection failed');
        console.log('  2. Wrong analysisId');
        console.log('  3. Records not created yet (timing issue)');
      }
    } else {
      // Scan all records
      console.log('Scanning all DataSource records...');
      const result = await docClient.send(
        new ScanCommand({
          TableName: tableName,
          Limit: 10,
        })
      );

      console.log(`Total records (sample): ${result.Items?.length || 0}`);

      if (result.Items && result.Items.length > 0) {
        // Group by analysisId
        const byAnalysis = result.Items.reduce(
          (acc, item) => {
            const aid = item.analysisId || 'unknown';
            if (!acc[aid]) acc[aid] = [];
            acc[aid].push(item);
            return acc;
          },
          {} as Record<string, unknown[]>
        );

        console.log('\nRecords by Analysis ID:');
        Object.entries(byAnalysis).forEach(([aid, items]) => {
          console.log(`  ${aid}: ${items.length} sources`);
        });
      } else {
        console.log('\n❌ No DataSource records found in table');
        console.log('This means data collection is not working at all');
      }
    }
  } catch (error) {
    console.error('Error:', error);
    console.log('\nTroubleshooting:');
    console.log('  1. Check AWS credentials are configured');
    console.log('  2. Verify table name is correct');
    console.log('  3. Check IAM permissions for DynamoDB access');
  }
}

// Get analysisId from command line
const analysisId = process.argv[2];
debugDataSources(analysisId);
