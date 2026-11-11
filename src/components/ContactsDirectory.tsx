import React, { useState } from 'react';
import {
  Users,
  Mail,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Building,
} from 'lucide-react';
import type { ContactsData } from '../types/analysis';

/**
 * ContactsDirectory Component
 * Displays executive and team contacts in an organized, collapsible structure
 */

interface ContactsDirectoryProps {
  contacts: ContactsData;
  companyName: string;
}

const ContactsDirectory: React.FC<ContactsDirectoryProps> = ({ contacts }) => {
  const [expandedTeams, setExpandedTeams] = useState<Set<string>>(new Set());

  const toggleTeam = (teamName: string) => {
    setExpandedTeams((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(teamName)) {
        newSet.delete(teamName);
      } else {
        newSet.add(teamName);
      }
      return newSet;
    });
  };

  return (
    <div className="space-y-6">
      {/* Executives Section */}
      {contacts.executives && contacts.executives.length > 0 && (
        <div className="bg-gradient-to-br from-indigo-50 to-blue-50 rounded-lg border border-indigo-200 p-5">
          <h4 className="text-md font-semibold text-gray-900 mb-4 flex items-center">
            <Briefcase className="w-5 h-5 text-indigo-600 mr-2" />
            Executive Leadership
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {contacts.executives.map((exec, index) => (
              <div
                key={index}
                className="bg-white rounded-lg p-4 border border-indigo-100 hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <h5 className="font-semibold text-gray-900">{exec.name}</h5>
                    <p className="text-sm text-indigo-600 font-medium">
                      {exec.title}
                    </p>
                    {exec.department && (
                      <p className="text-xs text-gray-500 mt-1">
                        <Building className="w-3 h-3 inline mr-1" />
                        {exec.department}
                      </p>
                    )}
                  </div>
                </div>
                <p className="text-sm text-gray-600 mb-3">{exec.role}</p>
                <a
                  href={`mailto:${exec.email}`}
                  className="text-sm text-blue-600 hover:text-blue-800 flex items-center"
                >
                  <Mail className="w-4 h-4 mr-1" />
                  {exec.email}
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Teams Section */}
      {contacts.teams && Object.keys(contacts.teams).length > 0 && (
        <div className="space-y-3">
          <h4 className="text-md font-semibold text-gray-900 flex items-center">
            <Users className="w-5 h-5 text-blue-600 mr-2" />
            Team Contacts
          </h4>
          {Object.entries(contacts.teams).map(([teamName, teamMembers]) => (
            <div
              key={teamName}
              className="bg-white rounded-lg border border-gray-200 overflow-hidden"
            >
              {/* Team Header - Collapsible */}
              <button
                onClick={() => toggleTeam(teamName)}
                className="w-full px-4 py-3 flex items-center justify-between bg-gray-50 hover:bg-gray-100 transition-colors"
              >
                <div className="flex items-center">
                  <Users className="w-4 h-4 text-blue-600 mr-2" />
                  <span className="font-medium text-gray-900">{teamName}</span>
                  <span className="ml-2 text-sm text-gray-500">
                    ({teamMembers.length}{' '}
                    {teamMembers.length === 1 ? 'member' : 'members'})
                  </span>
                </div>
                {expandedTeams.has(teamName) ? (
                  <ChevronUp className="w-5 h-5 text-gray-400" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-gray-400" />
                )}
              </button>

              {/* Team Members - Expandable */}
              {expandedTeams.has(teamName) && (
                <div className="p-4 space-y-3">
                  {teamMembers.map((member, index) => (
                    <div
                      key={index}
                      className="flex items-start p-3 bg-gray-50 rounded-lg border border-gray-200"
                    >
                      <div className="flex-1">
                        <div className="flex items-center justify-between mb-1">
                          <h6 className="font-medium text-gray-900">
                            {member.name}
                          </h6>
                          <span className="text-xs text-gray-500">
                            {member.title}
                          </span>
                        </div>
                        <p className="text-sm text-gray-600 mb-2">
                          {member.role}
                        </p>
                        <a
                          href={`mailto:${member.email}`}
                          className="text-sm text-blue-600 hover:text-blue-800 flex items-center"
                        >
                          <Mail className="w-3 h-3 mr-1" />
                          {member.email}
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {(!contacts.executives || contacts.executives.length === 0) &&
        (!contacts.teams || Object.keys(contacts.teams).length === 0) && (
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-8 text-center">
            <Users className="w-12 h-12 text-gray-400 mx-auto mb-3" />
            <p className="text-gray-600">No contact information available</p>
            <p className="text-sm text-gray-500 mt-1">
              Contact information will be displayed here when available from
              public sources
            </p>
          </div>
        )}
    </div>
  );
};

export default ContactsDirectory;
