import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@radix-ui/themes/styles.css'
import './index.css'
import App from './App.jsx'
import { isSignedIn } from './utils/db'
import { startHaptics } from './utils/haptics'
import { showCard } from './utils/printCard'

const openApp = () => {
  startHaptics()
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

// A tune's open page (seo/build.js) stays as it is for anyone not signed in
const signInButton = document.querySelector('[data-open-app]')
if (window.location.pathname === '/card') showCard()
else if (signInButton && !isSignedIn()) signInButton.addEventListener('click', openApp, { once: true })
else openApp()

// Keeping a copy of the app for offline is only any use to somebody signed in,
// and it would answer for the open pages too
if (import.meta.env.PROD && isSignedIn() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js', { scope: '/' }))
}
