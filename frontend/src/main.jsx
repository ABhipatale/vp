import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AuthProvider } from '@/context/AuthContext'
import { BrandingProvider } from '@/context/BrandingContext'
import { ThemeProvider, useTheme } from '@/context/ThemeContext'
import { TooltipProvider } from '@/components/ui/misc'
import '@/i18n'
import App from './App'
import './index.css'

function ThemedToaster() {
  const { theme } = useTheme()
  const mobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches
  return <Toaster theme={theme} position={mobile ? 'top-center' : 'top-right'} offset={mobile ? 12 : 24} richColors closeButton toastOptions={{ className: 'font-sans' }} />
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <BrowserRouter>
        <BrandingProvider>
          <AuthProvider>
            <TooltipProvider>
              <App />
              <ThemedToaster />
            </TooltipProvider>
          </AuthProvider>
        </BrandingProvider>
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
)
