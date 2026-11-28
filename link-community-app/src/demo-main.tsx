import React from 'react'
import ReactDOM from 'react-dom/client'
import { LocalQrDemo } from './components/LocalQrDemo'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LocalQrDemo />
  </React.StrictMode>,
)
