import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  // Try to remove StrictMode if it runs sockets twice in dev, but it's safe to keep.
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
