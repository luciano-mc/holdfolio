import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { PortfolioProvider } from './context/PortfolioContext.jsx';
import { ToastProvider } from './components/Toast/ToastContext.jsx';
import App from './App.jsx'
import './styles/globals.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ToastProvider>
      <PortfolioProvider>
        <App />
      </PortfolioProvider>
    </ToastProvider>
  </StrictMode>,
)
