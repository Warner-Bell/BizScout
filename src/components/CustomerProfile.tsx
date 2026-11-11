import React from 'react';
import {
  Building,
  MapPin,
  Users,
  DollarSign,
  Target,
  Lightbulb,
  Star,
  Newspaper,
  ExternalLink,
  TrendingUp,
} from 'lucide-react';
import { useAnalysisDisplay } from '../hooks/useAnalysisDisplay';
import { AnalysisErrorBoundary } from './ui/ErrorBoundary';
import ContactsDirectory from './ContactsDirectory';
import type { Analysis } from '../types/analysis';
import { isSafeExternalUrl } from '../utils/urlSafety';

interface CustomerProfileProps {
  analysis: Analysis;
}

interface InfoFieldProps {
  label: string;
  value: string | number | null | undefined;
  icon?: React.ReactNode;
}

/**
 * Reusable InfoField component with null value handling
 */
const InfoField: React.FC<InfoFieldProps> = ({ label, value, icon }) => {
  const displayValue = value || 'Not available';
  const isAvailable = value && value !== 'Unknown' && value !== 'Not available';

  return (
    <div className="flex items-center space-x-2">
      {icon && <div className="text-gray-500">{icon}</div>}
      <div>
        <dt className="text-sm font-medium text-gray-500">{label}</dt>
        <dd
          className={`mt-1 text-sm ${isAvailable ? 'text-gray-900' : 'text-gray-400 italic'}`}
        >
          {displayValue}
        </dd>
      </div>
    </div>
  );
};

const CustomerProfile: React.FC<CustomerProfileProps> = ({ analysis }) => {
  const { state, parsedData, getFieldError, hasFieldData } =
    useAnalysisDisplay(analysis);

  // Handle loading state
  if (state.isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading customer profile...</p>
        </div>
      </div>
    );
  }

  // Handle parsing errors
  const profileError = getFieldError('customerProfile');
  if (profileError) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-6">
        <h3 className="text-red-800 font-semibold mb-2">
          Error loading customer profile
        </h3>
        <p className="text-red-600 text-sm">{profileError.message}</p>
      </div>
    );
  }

  // Handle empty data
  if (!hasFieldData('customerProfile')) {
    return (
      <div className="bg-gray-50 border border-gray-200 rounded-lg p-12 text-center">
        <Building className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-gray-700 font-semibold mb-2">
          No customer profile data available
        </h3>
        <p className="text-gray-500 text-sm">
          Analysis completed but no profile information was generated
        </p>
      </div>
    );
  }

  const profile = parsedData.customerProfile!;

  // Extract data from profile
  const basicInfo = profile.basicInfo || {};
  const financialInfo =
    profile.financialInfo || ({} as { revenue?: string; employees?: string });
  const products = profile.products || [];
  const marketPosition =
    profile.marketPosition || ({} as { segment?: string; position?: string });
  const competitors = profile.competitors || [];
  const strategicFocus = profile.strategicFocus || [];
  const recentActivity = profile.recentActivity || [];

  return (
    <AnalysisErrorBoundary>
      <div className="space-y-6">
        {/* Basic Company Information */}
        <section>
          <div className="flex items-center mb-4">
            <Building className="w-5 h-5 text-blue-600 mr-2" />
            <h3 className="text-lg font-semibold text-gray-900">
              Company Information
            </h3>
          </div>
          <div className="bg-white rounded-lg border p-6">
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-4">
                <InfoField
                  label="Company Name"
                  value={basicInfo.name}
                  icon={<Building className="w-4 h-4" />}
                />
                <InfoField label="Website" value={basicInfo.website} />
                <InfoField
                  label="Industry"
                  value={basicInfo.industry}
                  icon={<Target className="w-4 h-4" />}
                />
                <InfoField
                  label="Headquarters"
                  value={basicInfo.headquarters}
                  icon={<MapPin className="w-4 h-4" />}
                />
              </div>
              <div className="space-y-4">
                <InfoField label="Ownership" value={basicInfo.ownership} />
                {financialInfo.revenue && (
                  <InfoField
                    label="Revenue"
                    value={financialInfo.revenue}
                    icon={<DollarSign className="w-4 h-4" />}
                  />
                )}
                {financialInfo.employees && (
                  <InfoField
                    label="Employees"
                    value={financialInfo.employees}
                    icon={<Users className="w-4 h-4" />}
                  />
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Products & Services */}
        {products.length > 0 && (
          <section>
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Products & Services
            </h3>
            <div className="space-y-3">
              {products.map((product, index: number) => (
                <div key={index} className="bg-white rounded-lg border p-4">
                  <h4 className="font-medium text-gray-900">{product.name}</h4>
                  {product.description && (
                    <p className="text-sm text-gray-600 mt-1">
                      {product.description}
                    </p>
                  )}
                  {product.features && product.features.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {product.features.map((feature, idx: number) => (
                        <li
                          key={idx}
                          className="text-sm text-gray-700 flex items-start"
                        >
                          <span className="text-blue-600 mr-2">•</span>
                          {feature}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Market Position */}
        {(marketPosition.segment || marketPosition.position) && (
          <section>
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Market Position
            </h3>
            <div className="bg-white rounded-lg border p-4">
              {marketPosition.segment && (
                <InfoField
                  label="Market Segment"
                  value={marketPosition.segment}
                />
              )}
              {marketPosition.position && (
                <div className="mt-3">
                  <InfoField label="Position" value={marketPosition.position} />
                </div>
              )}
            </div>
          </section>
        )}

        {/* Competitors */}
        {competitors.length > 0 && (
          <section>
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Key Competitors
            </h3>
            <div className="bg-white rounded-lg border p-4">
              <div className="flex flex-wrap gap-2">
                {competitors.map((competitor, index: number) => (
                  <span
                    key={index}
                    className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm"
                  >
                    {competitor}
                  </span>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Strategic Focus */}
        {strategicFocus.length > 0 && (
          <section>
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Strategic Focus Areas
            </h3>
            <div className="bg-white rounded-lg border p-4">
              <ul className="space-y-2">
                {strategicFocus.map((focus, index: number) => (
                  <li key={index} className="flex items-start text-gray-700">
                    <Target className="w-4 h-4 text-blue-600 mr-2 mt-0.5 flex-shrink-0" />
                    <span>{focus}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* Recent Activity */}
        {recentActivity.length > 0 && (
          <section>
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Recent Activity
            </h3>
            <div className="bg-white rounded-lg border p-4">
              <ul className="space-y-2">
                {recentActivity.map((activity, index: number) => (
                  <li
                    key={index}
                    className="text-sm text-gray-700 flex items-start"
                  >
                    <span className="text-blue-600 mr-2">•</span>
                    {activity}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* Notable Facts - Customer Detail Enhancement */}
        {profile.notableFacts && profile.notableFacts.length > 0 && (
          <section>
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Lightbulb className="w-5 h-5 text-yellow-600 mr-2" />
              Notable Facts
            </h3>
            <div className="bg-gradient-to-br from-yellow-50 to-amber-50 rounded-lg border border-yellow-200 p-4">
              <ul className="space-y-3">
                {profile.notableFacts.map((fact, index: number) => (
                  <li key={index} className="flex items-start text-gray-700">
                    <Star className="w-4 h-4 text-yellow-600 mr-2 mt-0.5 flex-shrink-0" />
                    <span>{fact}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* Latest Press Release - Customer Detail Enhancement */}
        {profile.latestPressRelease && (
          <section>
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Newspaper className="w-5 h-5 text-blue-600 mr-2" />
              Latest Press Release
            </h3>
            <div className="bg-white rounded-lg border p-4 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-2">
                <h4 className="font-medium text-gray-900 flex-1">
                  {profile.latestPressRelease.title}
                </h4>
                <span className="text-sm text-gray-500 ml-4">
                  {new Date(
                    profile.latestPressRelease.date
                  ).toLocaleDateString()}
                </span>
              </div>
              <p className="text-sm text-gray-600 mb-3">
                {profile.latestPressRelease.summary}
              </p>
              {isSafeExternalUrl(profile.latestPressRelease.url) && (
                <a
                  href={profile.latestPressRelease.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-blue-600 hover:text-blue-800 flex items-center"
                >
                  Read full release
                  <ExternalLink className="w-3 h-3 ml-1" />
                </a>
              )}
            </div>
          </section>
        )}

        {/* Focuses On - Customer Detail Enhancement */}
        {profile.focusesOn && (
          <section>
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Target className="w-5 h-5 text-purple-600 mr-2" />
              Company Focus
            </h3>
            <div className="bg-gradient-to-br from-purple-50 to-indigo-50 rounded-lg border border-purple-200 p-4">
              <p className="text-gray-700 leading-relaxed">
                {profile.focusesOn}
              </p>
            </div>
          </section>
        )}

        {/* Strategic Details - Customer Detail Enhancement */}
        {profile.strategicDetails && (
          <section>
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <TrendingUp className="w-5 h-5 text-green-600 mr-2" />
              Strategic Details
            </h3>
            <div className="bg-white rounded-lg border p-4">
              <p className="text-gray-700 leading-relaxed whitespace-pre-line">
                {profile.strategicDetails}
              </p>
            </div>
          </section>
        )}

        {/* Business Partners - Customer Detail Enhancement */}
        {profile.businessPartners && profile.businessPartners.length > 0 && (
          <section>
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <Users className="w-5 h-5 text-orange-600 mr-2" />
              Business Partners
            </h3>
            <div className="bg-white rounded-lg border p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {profile.businessPartners.map((partner, index: number) => (
                  <div
                    key={index}
                    className="flex items-start p-3 bg-orange-50 rounded-lg border border-orange-200"
                  >
                    <Building className="w-4 h-4 text-orange-600 mr-2 mt-0.5 flex-shrink-0" />
                    <div>
                      <div className="font-medium text-gray-900">
                        {partner.name}
                      </div>
                      <div className="text-sm text-gray-600">
                        {partner.relationship}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Contacts Directory - Customer Detail Enhancement */}
        {profile.contacts &&
          (profile.contacts.executives?.length > 0 ||
            Object.keys(profile.contacts.teams || {}).length > 0) && (
            <section>
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
                <Users className="w-5 h-5 text-indigo-600 mr-2" />
                Contacts Directory
              </h3>
              <ContactsDirectory
                contacts={profile.contacts}
                companyName={basicInfo.name || 'Company'}
              />
            </section>
          )}
      </div>
    </AnalysisErrorBoundary>
  );
};

export default CustomerProfile;
