import React from 'react';
import ReactDOM from 'react-dom/client';
import { AppRouter } from './router';
import { useFavoriteStore } from './stores/favoriteStore';
import './styles/global.css';
import './styles/theme.css';

declare global {
  interface Window {
    __favoriteStore: typeof useFavoriteStore;
  }
}

window.__favoriteStore = useFavoriteStore;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppRouter />
  </React.StrictMode>,
);
