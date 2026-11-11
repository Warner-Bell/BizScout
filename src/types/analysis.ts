/**
 * Type definitions for BizScout analysis data
 */

export interface Analysis {
  id: string;
  companyId: string;
  status: 'PROCESSING' | 'COMPLETED' | 'FAILED';
  analysisType: 'QUICK' | 'FULL';

  // JSON string fields from DynamoDB
  insights: string | null;
  customerProfile: string | null;
  competitiveAnalysis: string | null;
  riskAssessment: string | null;
  strategicRecommendations: string | null;

  // Metadata
  confidenceScore: number;
  generatedAt: string;
  processingTime: number;
  dataSourcesUsed?: number; // Number of data sources collected
  modelUsed?: string; // Model used for analysis
  ownerId: string;
  createdAt?: string;
  updatedAt?: string;

  // Enhanced fields from Dashboard (joined with Company data)
  companyName?: string;
  website?: string;
}

// Parsed data interfaces
export interface CustomerProfileData {
  basicInfo: {
    name: string;
    website: string;
    industry: string;
    ownership: string;
    headquarters?: string;
    founded?: string;
    employeeCount?: string;
    revenue?: string;
    tickerSymbol?: string;
    // Customer Detail Enhancement - New Fields
    customers?: string; // Customer base description
    sizeDescription?: string; // Detailed size description
  };
  financialInfo?: {
    revenue: string;
    employees: string;
  };
  products?: Array<{
    name: string;
    description: string;
    features: string[];
    targetMarket?: string; // NEW: Who uses this product
  }>;
  marketPosition?: {
    segment: string;
    position: string;
  };
  competitors?: string[];
  strategicFocus?: string[];
  recentActivity?: string[];
  // Customer Detail Enhancement - New Fields
  notableFacts?: string[];
  latestPressRelease?: {
    date: string;
    title: string;
    summary: string;
    url?: string;
  };
  focusesOn?: string;
  strategicDetails?: string;
  businessPartners?: Array<{
    name: string;
    relationship: string;
  }>;
  contacts?: ContactsData;
}

// Customer Detail Enhancement - New Interface
export interface ContactsData {
  executives: Array<{
    name: string;
    email: string;
    title: string;
    role: string;
    department?: string;
  }>;
  teams: {
    [teamName: string]: Array<{
      name: string;
      email: string;
      title: string;
      role: string;
    }>;
  };
}

export interface BusinessInsightsData {
  businessOverview: string[];
  keyStrengths: string[];
  challenges: string[];
  opportunities: string[];
  recommendations: string[];
}

export interface CompetitiveAnalysisData {
  marketPosition: string;
  competitors: Array<{
    name: string;
    relationship: string;
  }>;
  differentiators: string[];
  threats?: string[];
  opportunities?: string[];
}

export interface RiskAssessmentData {
  technicalRisks: Array<{
    risk: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH';
    mitigation: string;
  }>;
  businessRisks: Array<{
    risk: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH';
    mitigation: string;
  }>;
  complianceRisks?: string[];
  overallRiskScore?: number;
  criticalRisks?: string[];
}

export interface StrategicRecommendationsData {
  recommendations: string[];
  priorities?: Array<{
    recommendation: string;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    complexity: 'SIMPLE' | 'MODERATE' | 'COMPLEX';
  }>;
  suggestedActions?: string[];
  timeline?: string;
}
