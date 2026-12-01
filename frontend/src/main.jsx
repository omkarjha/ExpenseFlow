import React from 'react'
import { useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import App from './app/App.jsx'
import { store } from './app/store.js'
import { useAuthDispatch } from './hooks/useAuth.js'
import { restoreSession } from './features/auth/authSlice.js'
import './styles/index.css'

function ApplicationRoot() {
  const dispatch = useAuthDispatch()

  useEffect(() => {
    dispatch(restoreSession())
  }, [dispatch])

  return (
    <BrowserRouter>
      <App />
    </BrowserRouter>
  )
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}>
      <ApplicationRoot />
    </Provider>
  </React.StrictMode>,
)
