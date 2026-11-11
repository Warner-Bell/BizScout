# Frontend Architecture - BizScout

## Overview

The BizScout frontend is built with React 18 + TypeScript + Vite, designed for a polished, production-ready interfaces. It renders the multi-tab analysis dossier (profile, insights, competitive, risk, recommendations) plus an **Ask** tab for grounded "chat with the dossier" Q&A, with real-time status updates while an analysis runs.

## Technology Stack

### Core Technologies

- **React 18.2.0**: Modern React with concurrent features and automatic batching
- **TypeScript 5.3.0**: Strict type checking with zero compilation errors
- **Vite 7.1.5**: Lightning-fast build tool with hot module replacement
- **Tailwind CSS 3.4.0**: Utility-first CSS framework for consistent design

### UI/UX Libraries

- **Lucide React 0.400.0**: Modern, customizable icon library (only external UI dependency)
- **AWS Amplify UI React 6.0.0**: Authentication components with custom form fields
- **Custom Components**: Bespoke UI components with a consistent design system

## Architecture Patterns

### Component Structure

```
src/
├── components/
│   ├── ui/                    # Shared UI primitives
│   │   ├── ErrorBoundary.tsx  # Component error isolation
│   │   ├── ErrorRecovery.tsx  # User-friendly error recovery
│   │   ├── GlobalErrorDisplay.tsx # Application-wide error display
│   │   ├── LoadingStates.tsx  # Skeleton screens & progress indicators
│   │   └── Button.tsx / Badge.tsx / Status.tsx / ...
│   ├── AnalysisResults.tsx    # Multi-tab dossier view (6 tabs incl. Ask)
│   ├── ExecutiveSummary.tsx   # Top-of-report key metrics + summary
│   ├── BusinessInsights.tsx   # Structured business analysis
│   ├── CompanyAnalysisForm.tsx # Modal form to start an analysis
│   ├── CustomerProfile.tsx    # Company profile (incl. businessPartners)
│   ├── CompetitiveIntelligence.tsx # Interactive market analysis
│   ├── RiskAssessment.tsx     # Risk visualization
│   ├── StrategicRecommendations.tsx # Prioritized follow-up actions
│   ├── DataQualityPanel.tsx   # Source list + reliability (all 7 source types)
│   └── DossierChat.tsx        # "Ask" tab: grounded chat with citations
├── hooks/
│   ├── useAnalysisDisplay.ts       # Centralized analysis state management
│   ├── useAnalysisSubscription.ts  # Real Amplify Data subscription (Analysis)
│   ├── useDataSources.ts           # Loads a dossier's collected sources
│   ├── useDossierChat.ts           # Chat history + chatWithDossier mutation
│   └── useGlobalErrorHandler.ts    # Global error management
├── pages/
│   └── Dashboard.tsx          # Main application interface
├── types/
│   └── analysis.ts           # TypeScript interfaces for parsed analysis data
├── utils/
│   ├── jsonParser.ts         # JSON parsing with error handling
│   ├── dataValidation.ts     # Data validation helpers
│   └── pdfExport.ts          # Report PDF/share generation
```

### State Management

- **Custom Hooks**: `useAnalysisDisplay` centralizes parsed-analysis state
- **GraphQL Client**: Amplify `generateClient<Schema>()` (typed Data client)
- **Real-time Updates**: `useAnalysisSubscription` uses a **real** Amplify Data
  subscription (`client.models.Analysis.observeQuery` filtered to the analysis
  id) to reflect PROCESSING → COMPLETED/FAILED transitions live. (This replaced
  an earlier mock that faked updates with `setInterval` + `Math.random()`.)
- **Dossier Chat**: `useDossierChat` loads persisted `ChatMessage` history and
  sends questions via the `chatWithDossier` mutation, with optimistic rendering.
- **Global Error Management**: `useGlobalErrorHandler` for app-wide error state

### Type Safety Implementation (Enhanced v1.0.0)

```typescript
// Complete type definitions
import type {
  Analysis,
  CustomerProfileData,
  BusinessInsightsData,
  CompetitiveAnalysisData,
  RiskAssessmentData,
  StrategicRecommendationsData,
} from '../types/analysis';

// Enhanced JSON parsing with comprehensive error handling
export const parseJsonFieldSafe = <T>(field: any): ParseResult<T> => {
  if (!field) {
    return { success: true, data: null, error: null, isEmpty: true };
  }

  if (typeof field === 'object') {
    return { success: true, data: field as T, error: null, isEmpty: false };
  }

  if (typeof field === 'string') {
    try {
      const parsed = JSON.parse(field);
      return { success: true, data: parsed as T, error: null, isEmpty: false };
    } catch (error) {
      return {
        success: false,
        data: null,
        error: `JSON parsing failed: ${error.message}`,
        isEmpty: false,
      };
    }
  }

  return {
    success: false,
    data: null,
    error: `Unexpected field type: ${typeof field}`,
    isEmpty: false,
  };
};
```

## Key Features

### Authentication Integration

- **AWS Amplify Authenticator**: Custom form fields with username support
- **User Attributes**: Direct integration with `fetchUserAttributes()`
- **Personalized Experience**: Welcome messages with user context
- **Two-tier Access**: `Analysts` and `Admins` Cognito groups

### Analysis Workflow

- **Real-time Processing**: GraphQL mutation (`triggerAnalysis`) with live status
- **Status Updates**: `useAnalysisSubscription` (real Amplify Data subscription)
- **Data Visualization**: 6-tab dossier interface
  - **Customer Profile**: company information with InfoField components
  - **Business Insights**: structured insights with interactive sections
  - **Competitive Intelligence**: expandable competitor cards with filtering
  - **Risk Assessment**: severity-based risk categorization and filtering
  - **Recommendations**: prioritized follow-up actions
  - **Ask**: grounded chat with the dossier (`DossierChat`) — citation-backed
    Q&A over the report and its collected public sources, with suggested
    starter questions and persisted history
- **Data Quality Panel**: lists all collected sources (website, news, market
  research, SEC filings, domain records, patents) with reliability indicators
- **Error Recovery**: multi-level error handling with user-friendly recovery
- **Loading States**: skeleton screens and smooth progress indicators

### Professional UI Components

- **Modal Architecture**: Clean, focused user interactions
- **Responsive Design**: Mobile-first with Tailwind breakpoints
- **Accessibility**: WCAG 2.1 AA compliant components
- **Loading States**: Skeleton screens and progress indicators

## Code Quality Standards

### Linting & Formatting

- **ESLint**: Strict TypeScript and React rules (95% compliance)
- **Prettier**: Consistent code formatting
- **Pre-commit Hooks**: Husky + lint-staged validation
- **Multi-language**: TypeScript, GraphQL schema validation

### Performance Optimization

- **Vite Build**: Optimized production builds with tree shaking
- **Code Splitting**: Dynamic imports for large components
- **Bundle Analysis**: Minimal external dependencies
- **Hot Reload**: Fast development iteration

### Security Implementation

- **Content Security Policy**: Comprehensive XSS protection
- **Input Validation**: Client-side validation with server verification
- **Secure Storage**: No sensitive data in localStorage
- **HTTPS Only**: All API calls encrypted in transit

## Deployment Configuration

### Build Process

```json
{
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "lint": "eslint . --ext .ts,.tsx,.js,.jsx,.graphql",
    "type-check": "tsc --noEmit"
  }
}
```

### Amplify Integration

```typescript
// main.tsx - Amplify configuration
import { Amplify } from 'aws-amplify';
import outputs from '../amplify_outputs.json';

Amplify.configure(outputs);
```

### Security Headers (Amplify buildspec)

```yaml
customHeaders:
  - pattern: '**/*'
    headers:
      - key: 'X-Frame-Options'
        value: 'DENY'
      - key: 'X-Content-Type-Options'
        value: 'nosniff'
      - key: 'X-XSS-Protection'
        value: '1; mode=block'
      - key: 'Content-Security-Policy'
        value: 'default-src self; script-src self unsafe-inline unsafe-eval'
```

## Development Workflow

### Local Development

```bash
npm run dev          # Start development server
npm run build        # Production build
npm run lint:all     # Multi-language linting
npm run type-check   # TypeScript validation
```

### Quality Gates

- **Pre-commit**: Linting and formatting validation
- **Build**: Zero TypeScript errors required
- **Deployment**: Automated quality checks in deploy script

## Characteristics

- **Type Safety**: TypeScript throughout; `npm run type-check` passes with zero errors
- **Accessibility**: aims for WCAG 2.1 AA with keyboard navigation
- **Error Handling**: error boundaries + global error handler for graceful degradation
- **Real-time Updates**: live status via a real Amplify Data subscription
- **Bundle Size**: minimal external UI dependencies (Lucide icons only)

The frontend follows modern React best practices with comprehensive type safety and a component-per-concern structure. JSON analysis fields are parsed through a shared `jsonParser` utility that tolerates both objects and strings and fails soft on malformed input.
