import React, { useState } from 'react';
import { generateClient } from 'aws-amplify/data';
import { getCurrentUser } from 'aws-amplify/auth';
import type { Schema } from '../../amplify/data/resource';
import { X, Building, Globe, Zap } from 'lucide-react';
import Button from './ui/Button';

/**
 * Company Analysis Form
 * Real functionality - creates actual analysis requests
 */

const client = generateClient<Schema>();

interface CompanyAnalysisFormProps {
  onClose: () => void;
  onComplete: () => void;
  initialValues?: {
    companyName?: string;
    website?: string;
  };
}

const CompanyAnalysisForm: React.FC<CompanyAnalysisFormProps> = ({
  onClose,
  onComplete,
  initialValues,
}) => {
  const [formData, setFormData] = useState({
    name: initialValues?.companyName || '',
    website: initialValues?.website || '',
    industry: '',
    sector: 'SOFTWARE' as
      | 'GOVTECH'
      | 'PUBLIC_SECTOR'
      | 'EDUCATION'
      | 'SOFTWARE'
      | 'HEALTHCARE'
      | 'FINANCIAL'
      | 'MANUFACTURING'
      | 'RETAIL'
      | 'OTHER',
    analysisType: 'FULL' as 'QUICK' | 'FULL',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      // Get current authenticated user
      const user = await getCurrentUser();
      const ownerId = user.userId || user.username;

      // Real functionality - create company and trigger analysis
      const companyResult = await client.models.Company.create({
        name: formData.name,
        website: formData.website,
        industry: formData.industry,
        sector: formData.sector,
        ownerId,
      });

      if (companyResult.data?.id) {
        // Trigger real analysis
        const analysisResult = await client.models.Analysis.create({
          companyId: companyResult.data.id,
          status: 'PROCESSING',
          analysisType: formData.analysisType,
          ownerId,
          generatedAt: new Date().toISOString(),
        });

        if (analysisResult.data?.id) {
          // Trigger analysis via GraphQL mutation
          await client.mutations.triggerAnalysis({
            analysisId: analysisResult.data.id,
            companyId: companyResult.data.id,
            companyName: formData.name,
            website: formData.website,
          });
          onComplete();
        }
      }
    } catch (err) {
      console.error('Analysis creation failed:', err);
      setError('Failed to create analysis. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div className="flex items-center">
            <Zap className="w-6 h-6 text-blue-600 mr-3" />
            <h2 className="text-xl font-semibold text-gray-900">
              New Company Analysis
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Building className="w-4 h-4 inline mr-2" />
              Company Name
            </label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="Enter company name"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Globe className="w-4 h-4 inline mr-2" />
              Website URL
            </label>
            <input
              type="url"
              required
              value={formData.website}
              onChange={(e) =>
                setFormData({ ...formData, website: e.target.value })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="https://company.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Industry
            </label>
            <input
              type="text"
              value={formData.industry}
              onChange={(e) =>
                setFormData({ ...formData, industry: e.target.value })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="e.g., Technology, Healthcare, Finance"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Sector
            </label>
            <select
              value={formData.sector}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  sector: e.target.value as typeof formData.sector,
                })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="SOFTWARE">Software</option>
              <option value="GOVTECH">GovTech</option>
              <option value="PUBLIC_SECTOR">Public Sector</option>
              <option value="EDUCATION">Education</option>
              <option value="HEALTHCARE">Healthcare</option>
              <option value="FINANCIAL">Financial Services</option>
              <option value="MANUFACTURING">Manufacturing</option>
              <option value="RETAIL">Retail</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Analysis Type
            </label>
            <select
              value={formData.analysisType}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  analysisType: e.target.value as typeof formData.analysisType,
                })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="QUICK">Quick Analysis (30-60 sec)</option>
              <option value="FULL">Full Analysis (1-2 min)</option>
            </select>
          </div>

          {/* Actions */}
          <div className="flex space-x-3 pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="flex-1">
              {loading ? 'Creating...' : 'Start Analysis'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CompanyAnalysisForm;
