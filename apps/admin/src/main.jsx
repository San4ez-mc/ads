try { if (localStorage.getItem('ads-theme') === 'light') document.documentElement.classList.add('light'); } catch (e) { /* тема за замовчуванням темна */ }
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
