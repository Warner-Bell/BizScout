/**
 * Enhanced PDF Export Utility
 * Multi-source data integration with competitive intelligence and risk assessment
 */

interface AnalysisData {
  companyName: string;
  insights: Record<string, unknown>;
  competitiveAnalysis?: Record<string, unknown>;
  riskAssessment?: Record<string, unknown>;
  confidenceScore?: number;
  analysisType?: string;
  sector?: string;
  generatedAt?: string;
  dataSources?: Array<{ type: string; reliability: number; url: string }>;
}

/**
 * Escape a value for safe interpolation into the HTML document built below.
 * Every field this touches ultimately traces back to third-party scraped
 * content or Bedrock output over that content (company name, competitor
 * names, risk/insight text, source URLs) — none of it is sanitized on
 * ingestion, so it must be escaped here at the point it's placed into HTML
 * to prevent injected markup/script from executing when the report is
 * rendered/printed.
 */
function escapeHtml(value: unknown): string {
  if (value == null) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const exportAnalysisToPDF = (analysis: AnalysisData) => {
  const insights = (analysis.insights as Record<string, unknown>) || {};
  const competitive =
    (analysis.competitiveAnalysis as Record<string, unknown>) || {};
  const risk = (analysis.riskAssessment as Record<string, unknown>) || {};
  const dataSources = analysis.dataSources || [];

  // Create HTML content for comprehensive PDF
  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Strategic Analysis Report - ${escapeHtml(analysis.companyName)}</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 40px; line-height: 1.6; }
        .header { border-bottom: 2px solid #2563eb; padding-bottom: 20px; margin-bottom: 30px; }
        .company-name { font-size: 28px; font-weight: bold; color: #1f2937; }
        .subtitle { color: #6b7280; font-size: 16px; }
        .confidence { background: #10b981; color: white; padding: 8px 16px; border-radius: 8px; display: inline-block; }
        .data-sources { background: #f3f4f6; padding: 12px; border-radius: 8px; margin: 15px 0; }
        .section { margin: 30px 0; }
        .section-title { font-size: 20px; font-weight: bold; color: #1f2937; margin-bottom: 15px; }
        .insight-list { list-style: none; padding: 0; }
        .insight-item { background: #f9fafb; padding: 12px; margin: 8px 0; border-left: 4px solid #2563eb; }
        .competitive-section { background: #fef3c7; padding: 15px; border-radius: 8px; margin: 15px 0; }
        .risk-section { background: #fee2e2; padding: 15px; border-radius: 8px; margin: 15px 0; }
        .risk-score { font-size: 24px; font-weight: bold; color: #dc2626; }
        .footer { margin-top: 50px; padding-top: 20px; border-top: 1px solid #e5e7eb; color: #6b7280; }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="company-name">${escapeHtml(analysis.companyName)}</div>
        <div class="subtitle">Strategic Intelligence Report</div>
        <div style="margin-top: 15px;">
          <span class="confidence">Confidence Score: ${escapeHtml(analysis.confidenceScore || 0)}%</span>
        </div>
        ${
          dataSources.length > 0
            ? `
          <div class="data-sources">
            <strong>Data Sources:</strong> 
            ${dataSources.map((ds) => `${escapeHtml(ds.type)} (${Math.round(ds.reliability * 100)}% reliability)`).join(', ')}
          </div>
        `
            : ''
        }
      </div>

      <div class="section">
        <div class="section-title">Business Overview</div>
        <ul class="insight-list">
          ${(
            (insights.businessOverview as string[]) || [
              'Analysis in progress...',
            ]
          )
            .map(
              (item: string) =>
                `<li class="insight-item">${escapeHtml(item)}</li>`
            )
            .join('')}
        </ul>
      </div>

      <div class="section">
        <div class="section-title">Key Strengths</div>
        <ul class="insight-list">
          ${((insights.keyStrengths as string[]) || ['Analysis in progress...'])
            .map(
              (item: string) =>
                `<li class="insight-item">${escapeHtml(item)}</li>`
            )
            .join('')}
        </ul>
      </div>

      <div class="section">
        <div class="section-title">Strategic Recommendations</div>
        <ul class="insight-list">
          ${(
            (insights.recommendations as string[]) || [
              'Recommendations being generated...',
            ]
          )
            .map(
              (item: string) =>
                `<li class="insight-item">${escapeHtml(item)}</li>`
            )
            .join('')}
        </ul>
      </div>

      ${
        Object.keys(competitive).length > 0
          ? `
        <div class="section">
          <div class="section-title">Competitive Intelligence</div>
          <div class="competitive-section">
            <h4>Market Position</h4>
            <p>${escapeHtml(competitive.marketPosition || 'Analysis in progress...')}</p>
            
            <h4>Key Competitors</h4>
            <ul>
              ${((competitive.competitors as string[]) || []).map((comp: string) => `<li>${escapeHtml(comp)}</li>`).join('')}
            </ul>
            
            <h4>Competitive Advantages</h4>
            <ul>
              ${((competitive.differentiators as string[]) || []).map((diff: string) => `<li>${escapeHtml(diff)}</li>`).join('')}
            </ul>
          </div>
        </div>
      `
          : ''
      }

      ${
        Object.keys(risk).length > 0
          ? `
        <div class="section">
          <div class="section-title">Risk Assessment</div>
          <div class="risk-section">
            <div style="text-align: center; margin-bottom: 20px;">
              <div class="risk-score">Risk Score: ${escapeHtml(risk.overallRiskScore || 5)}/10</div>
            </div>
            
            <h4>Technical Risks</h4>
            <ul>
              ${((risk.technicalRisks as string[]) || []).map((riskItem: string) => `<li>${escapeHtml(riskItem)}</li>`).join('')}
            </ul>
            
            <h4>Business Risks</h4>
            <ul>
              ${((risk.businessRisks as string[]) || []).map((riskItem: string) => `<li>${escapeHtml(riskItem)}</li>`).join('')}
            </ul>
            
            <h4>Critical Risks</h4>
            <ul>
              ${((risk.criticalRisks as string[]) || []).map((riskItem: string) => `<li style="color: #dc2626; font-weight: bold;">${escapeHtml(riskItem)}</li>`).join('')}
            </ul>
          </div>
        </div>
      `
          : ''
      }

      <div class="footer">
        <p>Generated on ${escapeHtml(new Date().toLocaleDateString())} | Analysis Type: ${escapeHtml(analysis.analysisType || 'FULL')} | Sector: ${escapeHtml(analysis.sector || 'GENERAL')}</p>
        <p>BizScout - Public-Source Company Intelligence</p>
        ${dataSources.length > 0 ? `<p>Based on ${dataSources.length} data source(s) with average reliability of ${Math.round((dataSources.reduce((sum, ds) => sum + ds.reliability, 0) / dataSources.length) * 100)}%</p>` : ''}
      </div>
    </body>
    </html>
  `;

  // Create and download PDF using browser's print functionality.
  //
  // The escapeHtml() calls above are the actual fix: every dynamic value
  // placed into htmlContent (company name, competitor/risk/insight text,
  // source types) traces back to third-party scraped content or Bedrock
  // output over that content, none of it sanitized on ingestion. A
  // `blob:`/`data:` URL would still inherit this app's origin just like
  // `about:blank` does, so switching the target isn't itself a security
  // boundary — escaping what's written into the document is what prevents
  // injected markup/script from running with access to this origin (e.g.
  // localStorage/session tokens).
  const printWindow = window.open('', '_blank');
  if (printWindow) {
    printWindow.document.write(htmlContent);
    printWindow.document.close();

    // Wait for content to load, then print
    printWindow.onload = () => {
      printWindow.print();
      printWindow.close();
    };
  }
};

export const shareAnalysis = (analysis: AnalysisData) => {
  const dataSources = analysis.dataSources || [];
  const shareData = {
    title: `Strategic Analysis - ${analysis.companyName}`,
    text: `Strategic intelligence report for ${analysis.companyName} with ${analysis.confidenceScore}% confidence score. Based on ${dataSources.length} data sources including competitive intelligence and risk assessment.`,
    url: window.location.href,
  };

  if (navigator.share) {
    navigator.share(shareData);
  } else {
    // Fallback: copy to clipboard
    const shareText = `${shareData.title}\n${shareData.text}\n${shareData.url}`;
    navigator.clipboard.writeText(shareText).then(() => {
      alert('Analysis details copied to clipboard!');
    });
  }
};
