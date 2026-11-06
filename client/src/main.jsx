import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';
import './design/fonts.js';
import './design/tokens.css';
import './design/global.css';
import App from './app/App.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
