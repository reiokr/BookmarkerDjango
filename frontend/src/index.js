import React, { Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import axios from 'axios';
import './i18n';
import './index.css';
import App from './App';
import store from './store';
import { refreshAccessToken } from './actions/authActions';
import { TOKEN_REFRESHED, LOGOUT_SUCCESS } from './actions/types';

// Roadmap step [2.2]: the refresh token is an HttpOnly cookie scoped to
// /api/login/. Every API request must be eligible to carry it, so the
// shared client is configured ONCE here instead of per call site.
// (Same-origin through the CRA dev proxy already sends cookies; this
// also covers cross-origin deployments.)
axios.defaults.withCredentials = true;

// A 401 from an expired access token triggers one cookie refresh and a retry;
// the failed request is never looped.
axios.interceptors.response.use(
    (response) => response,
    async (error) => {
        const original = error.config;
        const status = error.response?.status;
        const isAuthCall =
            original?.url && original.url.includes('/api/login/');
        if (
            status !== 401 ||
            !original ||
            original._retry ||
            isAuthCall
        ) {
            return Promise.reject(error);
        }
        original._retry = true;
        try {
            const access = await refreshAccessToken();
            store.dispatch({ type: TOKEN_REFRESHED, payload: access });
            original.headers = {
                ...(original.headers || {}),
                Authorization: `Bearer ${access}`,
            };
            return axios(original);
        } catch (refreshError) {
            const refreshStatus = refreshError.response?.status;
            if (refreshStatus === 401 || refreshStatus === 400) {
                store.dispatch({ type: LOGOUT_SUCCESS });
            }
            return Promise.reject(error);
        }
    }
);

// PWA: register the app-shell service worker (network-first, offline fallback).
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch((err) => {
            console.warn('Service worker registration failed:', err);
        });
    });
}

const loadingMarkup = (
    <div>
        <p>...</p>
    </div>
);

const container = document.getElementById('root');
const root = ReactDOM.createRoot(container);

root.render(
    <React.StrictMode>
        <Suspense fallback={loadingMarkup}>
            <App />
        </Suspense>
    </React.StrictMode>
);
