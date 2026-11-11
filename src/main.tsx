import React from 'react';
import ReactDOM from 'react-dom/client';
import { Amplify } from 'aws-amplify';
import outputs from '../amplify_outputs.json';
import App from './App';
import './index.css';

/**
 * BizScout Frontend
 */

// Configure Amplify before any components load
Amplify.configure(outputs);

// Verify configuration
console.log('Amplify configured with:', {
  auth: !!outputs.auth,
  data: !!outputs.data,
  storage: !!outputs.storage,
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
