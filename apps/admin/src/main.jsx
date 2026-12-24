try { if (localStorage.getItem('ads-theme') !== 'dark') document.documentElement.classList.add('light'); } catch (e) { document.documentElement.classList.add('light'); } /* тема за замовчуванням світла */
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
