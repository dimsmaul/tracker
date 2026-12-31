import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import Layout from '@/components/Layout'
import { Failure, Loading } from '@/components/shared'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { getSession } from '@/lib/api'
import { client } from '@/lib/queries'
import Accounts from '@/pages/Accounts'
import Audit from '@/pages/Audit'
import ByAccount from '@/pages/ByAccount'
import Login from '@/pages/Login'
import Dashboard from '@/pages/Dashboard'
import People from '@/pages/People'
import { Daily, Sessions } from '@/pages/Reports'
import SessionDetail from '@/pages/SessionDetail'
import './index.css'

function App() {
  const session = useQuery({ queryKey: ['session'], queryFn: getSession })
  if (!session.data) {
    return (
      <main className="mx-auto max-w-md p-6">
        {session.error ? <Failure error={session.error} retry={() => void session.refetch()} /> : <Loading />}
      </main>
    )
  }
  return (
    <Routes>
      <Route path="/login" element={<Login session={session.data} />} />
      <Route element={<Layout admin={session.data.admin} />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/reports/accounts" element={<ByAccount />} />
        <Route path="/reports/daily" element={<Daily />} />
        <Route path="/sessions" element={<Sessions />} />
        <Route path="/sessions/detail" element={<SessionDetail />} />
        <Route path="/accounts" element={<Accounts />} />
        <Route path="/people" element={<People />} />
        <Route path="/audit" element={<Audit />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <TooltipProvider>
          <App />
          <Toaster />
        </TooltipProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
