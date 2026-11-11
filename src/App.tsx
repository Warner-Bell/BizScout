import { Authenticator } from '@aws-amplify/ui-react';
import Dashboard from './pages/Dashboard';
import { GlobalErrorProvider } from './hooks/useGlobalErrorHandler';
import { GlobalErrorDisplay } from './components/ui/GlobalErrorDisplay';
import '@aws-amplify/ui-react/styles.css';

/**
 * Main Application Component
 * Real functionality - complete company recon & analysis workflow
 */

const formFields = {
  signUp: {
    preferred_username: {
      label: 'Username',
      placeholder: 'Enter your username',
      isRequired: true,
      order: 1,
    },
    email: {
      label: 'Email',
      placeholder: 'Enter your email',
      isRequired: true,
      order: 2,
    },
    password: {
      label: 'Password',
      placeholder: 'Enter your password',
      isRequired: true,
      order: 3,
    },
    confirm_password: {
      label: 'Confirm Password',
      placeholder: 'Confirm your password',
      isRequired: true,
      order: 4,
    },
  },
};

function App() {
  return (
    <GlobalErrorProvider>
      <Authenticator formFields={formFields}>
        {({ signOut, user }) => (
          <div className="min-h-screen bg-gray-50">
            {user && <Dashboard user={user} signOut={signOut || (() => {})} />}
            <GlobalErrorDisplay />
          </div>
        )}
      </Authenticator>
    </GlobalErrorProvider>
  );
}

export default App;
