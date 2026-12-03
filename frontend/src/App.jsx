import { BrowserRouter, Route, Routes } from 'react-router'
import InitializationPage from './pages/InitializationPage.jsx'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<InitializationPage />} />
      </Routes>
    </BrowserRouter>
  )
}
